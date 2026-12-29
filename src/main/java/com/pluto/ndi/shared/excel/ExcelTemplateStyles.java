package com.pluto.ndi.shared.excel;

import com.pluto.ndi.shared.imports.ImportTemplateConfig;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.VerticalAlignment;
import org.apache.poi.xssf.usermodel.XSSFCellStyle;
import org.apache.poi.xssf.usermodel.XSSFColor;
import org.apache.poi.xssf.usermodel.XSSFFont;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/** 导入模板三色表头、第 2 行自定义备注说明行及色标图例统一渲染与识别工具。 */
public final class ExcelTemplateStyles {
    public static final String NOTE_PREFIX = "【填写说明】";
    private static final String LEGACY_NOTE_PREFIX = "填写说明：";

    private static final byte[] REQUIRED_BG = new byte[] {(byte) 0xFF, (byte) 0xF1, (byte) 0xF0};
    private static final byte[] REQUIRED_FG = new byte[] {(byte) 0xCF, (byte) 0x13, (byte) 0x22};
    private static final byte[] CONDITIONAL_BG = new byte[] {(byte) 0xFF, (byte) 0xF7, (byte) 0xE6};
    private static final byte[] CONDITIONAL_FG = new byte[] {(byte) 0xD4, (byte) 0x6B, (byte) 0x08};
    private static final byte[] OPTIONAL_BG = new byte[] {(byte) 0xF0, (byte) 0xF5, (byte) 0xFF};
    private static final byte[] OPTIONAL_FG = new byte[] {(byte) 0x2F, (byte) 0x54, (byte) 0xEB};
    private static final byte[] NOTE_BG = new byte[] {(byte) 0xF5, (byte) 0xF6, (byte) 0xF8};
    private static final byte[] NOTE_FG = new byte[] {(byte) 0x59, (byte) 0x59, (byte) 0x59};
    private static final byte[] BORDER_RGB = new byte[] {(byte) 0xEA, (byte) 0xEC, (byte) 0xEF};

    private ExcelTemplateStyles() {}

    public record ColumnSpec(
            String fieldKey,
            String header,
            ImportTemplateFieldRequirement requirement,
            String note) {}

    public static List<ColumnSpec> resolveColumns(
            List<String> allowedFields,
            ImportTemplateConfig config,
            Function<String, String> headerForField) {
        if (config != null) {
            var allowed = Set.copyOf(allowedFields);
            var resolved = config.enabledFields().stream()
                    .filter(field -> allowed.contains(field.fieldKey()))
                    .map(field -> new ColumnSpec(
                            field.fieldKey(),
                            headerForField.apply(field.fieldKey()),
                            field.requirement(),
                            field.customNote() == null ? "" : field.customNote()))
                    .toList();
            if (!resolved.isEmpty()) {
                return resolved;
            }
        }
        return allowedFields.stream()
                .map(field -> {
                    var header = headerForField.apply(field);
                    return new ColumnSpec(field, header, inferRequirement(header), "");
                })
                .toList();
    }

    public static List<ColumnSpec> fromHeaders(List<String> headers) {
        return headers.stream()
                .map(header -> new ColumnSpec(
                        ExcelHeader.title(header), header, inferRequirement(header), ""))
                .toList();
    }

    public static ImportTemplateFieldRequirement inferRequirement(String header) {
        if (header == null) return ImportTemplateFieldRequirement.OPTIONAL;
        if (header.contains("（条件必填")) return ImportTemplateFieldRequirement.CONDITIONAL;
        if (header.contains("（必填")) return ImportTemplateFieldRequirement.REQUIRED;
        return ImportTemplateFieldRequirement.OPTIONAL;
    }

    public static void writeHeaderAndNotes(
            XSSFWorkbook wb,
            Sheet sheet,
            List<ColumnSpec> columns,
            Set<String> textFields,
            int freezeColumns) {
        var headerStyles = headerStyles(wb);
        var noteStyle = noteStyle(wb);
        CellStyle textStyle = null;
        if (!textFields.isEmpty()) {
            textStyle = wb.createCellStyle();
            textStyle.setDataFormat(wb.createDataFormat().getFormat("@"));
        }
        var headerRow = sheet.createRow(0);
        var noteRow = sheet.createRow(1);
        for (int i = 0; i < columns.size(); i++) {
            var column = columns.get(i);
            if (textStyle != null
                    && (textFields.contains(column.fieldKey()) || textFields.contains(column.header()))) {
                sheet.setDefaultColumnStyle(i, textStyle);
            }
            var headerCell = headerRow.createCell(i);
            headerCell.setCellValue(column.header());
            headerCell.setCellStyle(headerStyles.get(column.requirement()));
            if (ExcelHeader.title(column.header()).equals(column.header())) {
                sheet.setColumnWidth(i, Math.max(20, column.header().length() * 2 + 4) * 256);
            } else {
                sheet.setColumnWidth(i, ExcelHeader.width(column.header()));
            }

            var noteCell = noteRow.createCell(i);
            var rawNote = column.note() == null ? "" : column.note().strip();
            String cellNote;
            if (i == 0) {
                cellNote = rawNote.isEmpty()
                        ? NOTE_PREFIX
                        : (rawNote.startsWith(NOTE_PREFIX) ? rawNote : NOTE_PREFIX + rawNote);
            } else {
                cellNote = rawNote;
            }
            noteCell.setCellValue(cellNote);
            noteCell.setCellStyle(noteStyle);
        }
        sheet.createFreezePane(freezeColumns, 2);
    }

    public static void appendColorLegend(XSSFWorkbook wb, Sheet guide) {
        appendColorLegend(wb, guide, false);
    }

    static void appendColorLegend(XSSFWorkbook wb, Sheet guide, boolean configuredRequired) {
        var headerStyles = headerStyles(wb);
        var legend = List.of(
                Map.entry(
                        ImportTemplateFieldRequirement.REQUIRED,
                        new String[] {"【色标图例】必填（浅红底红字）", "系统必填字段，不可为空，模板配置中锁定不可隐藏"}),
                Map.entry(
                        ImportTemplateFieldRequirement.CONDITIONAL,
                        configuredRequired
                                ? new String[] {"【色标图例】配置必填（浅琥珀底橙字）", "管理员配置的必填字段，不可为空"}
                                : new String[] {"【色标图例】条件必填（浅琥珀底橙字）", "满足特定业务条件时必填，请参考表头下方第 2 行填写说明"}),
                Map.entry(
                        ImportTemplateFieldRequirement.OPTIONAL,
                        new String[] {"【色标图例】选填（浅灰蓝底蓝字）", "按实际业务情况选填"}));
        int start = guide.getPhysicalNumberOfRows() == 0 ? 0 : guide.getLastRowNum() + 1;
        for (var entry : legend) {
            var row = guide.createRow(start++);
            var badge = row.createCell(0);
            badge.setCellValue(entry.getValue()[0]);
            badge.setCellStyle(headerStyles.get(entry.getKey()));
            var desc = row.createCell(1);
            desc.setCellValue(entry.getValue()[1]);
        }
        guide.setColumnWidth(1, Math.max(guide.getColumnWidth(1), 52 * 256));
    }

    /** 识别模板第 2 行自定义备注说明行，向下兼容无说明行的旧模板。 */
    public static boolean isNoteRow(Row row) {
        if (row == null) return false;
        short last = row.getLastCellNum();
        for (int i = 0; i < last; i++) {
            Cell cell = row.getCell(i);
            if (cell == null || cell.getCellType() == CellType.BLANK) continue;
            if (cell.getCellType() != CellType.STRING) return false;
            var text = cell.getStringCellValue().strip();
            if (text.isEmpty()) continue;
            return text.startsWith(NOTE_PREFIX) || text.startsWith(LEGACY_NOTE_PREFIX);
        }
        return false;
    }

    public static Map<ImportTemplateFieldRequirement, XSSFCellStyle> headerStyles(XSSFWorkbook wb) {
        var styles = new EnumMap<ImportTemplateFieldRequirement, XSSFCellStyle>(ImportTemplateFieldRequirement.class);
        styles.put(ImportTemplateFieldRequirement.REQUIRED, headerStyle(wb, REQUIRED_BG, REQUIRED_FG));
        styles.put(ImportTemplateFieldRequirement.CONDITIONAL, headerStyle(wb, CONDITIONAL_BG, CONDITIONAL_FG));
        styles.put(ImportTemplateFieldRequirement.OPTIONAL, headerStyle(wb, OPTIONAL_BG, OPTIONAL_FG));
        return styles;
    }

    private static XSSFCellStyle headerStyle(XSSFWorkbook wb, byte[] bg, byte[] fg) {
        var style = wb.createCellStyle();
        style.setFillForegroundColor(new XSSFColor(bg, null));
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        style.setWrapText(true);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        applyBorder(style);
        XSSFFont font = wb.createFont();
        font.setFontName("Arial");
        font.setBold(true);
        font.setColor(new XSSFColor(fg, null));
        style.setFont(font);
        return style;
    }

    private static XSSFCellStyle noteStyle(XSSFWorkbook wb) {
        var style = wb.createCellStyle();
        style.setFillForegroundColor(new XSSFColor(NOTE_BG, null));
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        style.setWrapText(true);
        style.setVerticalAlignment(VerticalAlignment.TOP);
        applyBorder(style);
        XSSFFont font = wb.createFont();
        font.setFontName("Arial");
        font.setItalic(true);
        font.setColor(new XSSFColor(NOTE_FG, null));
        style.setFont(font);
        return style;
    }

    private static void applyBorder(XSSFCellStyle style) {
        var borderColor = new XSSFColor(BORDER_RGB, null);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        style.setTopBorderColor(borderColor);
        style.setBottomBorderColor(borderColor);
        style.setLeftBorderColor(borderColor);
        style.setRightBorderColor(borderColor);
    }
}
