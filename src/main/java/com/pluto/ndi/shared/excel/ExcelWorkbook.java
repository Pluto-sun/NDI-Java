package com.pluto.ndi.shared.excel;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xssf.usermodel.XSSFCell;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.*;
import java.math.BigDecimal;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.Predicate;

/** 工作簿基础读写不包含业务字段规则，不执行公式及外部链接。 */
public final class ExcelWorkbook {
    private ExcelWorkbook() {}

    public static final Predicate<String> INCLUDE_ALL_HEADERS = name -> true;

    public record Header(int rowNo, List<String> headers) {}

    public record SheetInfo(String name, List<Header> headerCandidates) {}

    public record Inspection(String fileName, List<String> fields, List<SheetInfo> sheets) {}

    public record Line(int number, Map<String, String> cells) {}

    private static XSSFWorkbook open(byte[] data) throws IOException {
        if (data.length == 0 || data.length > ExcelImportLimits.MAX_BYTES)
            throw new IllegalArgumentException("Excel 文件须为 1 字节至 20 MB");
        var workbook = new XSSFWorkbook(new ByteArrayInputStream(data));
        if (!workbook.getExternalLinksTable().isEmpty()) {
            workbook.close();
            throw new IllegalArgumentException("Excel 不得包含外部链接");
        }
        return workbook;
    }

    public static Inspection inspect(String fileName, byte[] data, List<String> fields)
            throws IOException {
        return inspect(fileName, data, fields, INCLUDE_ALL_HEADERS);
    }

    public static Inspection inspect(
            String fileName, byte[] data, List<String> fields, Predicate<String> includeHeader)
            throws IOException {
        return inspect(fileName, data, fields, includeHeader, false);
    }

    public static Inspection inspect(String fileName, byte[] data, List<String> fields,
            Predicate<String> includeHeader, boolean distinguishDuplicateHeaders) throws IOException {
        return inspect(fileName, data, fields, includeHeader, distinguishDuplicateHeaders, workbook -> {});
    }

    public static Inspection inspect(String fileName, byte[] data, List<String> fields,
            Predicate<String> includeHeader, boolean distinguishDuplicateHeaders,
            Consumer<XSSFWorkbook> validateWorkbook) throws IOException {
        try (var wb = open(data)) {
            var sheets = new ArrayList<SheetInfo>();
            if (wb.getNumberOfSheets() > 50) throw new IllegalArgumentException("工作表不能超过 50 个");
            validateWorkbook.accept(wb);
            for (var sheet : wb) {
                int index = wb.getSheetIndex(sheet);
                if (wb.isSheetHidden(index) || wb.isSheetVeryHidden(index)) continue;
                var headers = new ArrayList<Header>();
                for (int i = 0; i <= Math.min(100, sheet.getLastRowNum()); i++) {
                    var row = sheet.getRow(i);
                    if (row == null || row.getLastCellNum() > 128 || ExcelTemplateStyles.isNoteRow(row)) continue;
                    try {
                        var names = headers(row, includeHeader, distinguishDuplicateHeaders);
                        if (!names.isEmpty())
                            headers.add(new Header(i + 1, List.copyOf(names.keySet())));
                    } catch (IllegalArgumentException ignored) {
                        /* 非表头行允许含公式，选定表头及数据行会严格校验。 */
                    }
                }
                sheets.add(new SheetInfo(sheet.getSheetName(), headers));
            }
            return new Inspection(fileName, fields, sheets);
        }
    }

    public static List<Line> read(
            byte[] data,
            String sheetName,
            Integer rowNo,
            Map<String, String> mapping,
            List<String> fields)
            throws IOException {
        return read(data, sheetName, rowNo, mapping, fields, Set.of());
    }

    public static List<Line> read(byte[] data, String sheetName, Integer rowNo,
            Map<String, String> mapping, List<String> fields, Set<String> dateFields) throws IOException {
        return read(data, sheetName, rowNo, mapping, fields, dateFields, INCLUDE_ALL_HEADERS);
    }

    public static List<Line> read(byte[] data, String sheetName, Integer rowNo,
            Map<String, String> mapping, List<String> fields, Set<String> dateFields,
            Predicate<String> includeHeader) throws IOException {
        return read(data, sheetName, rowNo, mapping, fields, dateFields, includeHeader, Set.of());
    }

    public static List<Line> read(byte[] data, String sheetName, Integer rowNo,
            Map<String, String> mapping, List<String> fields, Set<String> dateFields,
            Predicate<String> includeHeader, Set<String> decimalFields) throws IOException {
        return read(data, sheetName, rowNo, mapping, fields, dateFields, includeHeader,
                decimalFields, (field, cell) -> null, false);
    }

    public static List<Line> read(byte[] data, String sheetName, Integer rowNo,
            Map<String, String> mapping, List<String> fields,
            java.util.function.BiFunction<String, Cell, String> formatNumericCell,
            boolean distinguishDuplicateHeaders) throws IOException {
        return read(data, sheetName, rowNo, mapping, fields, Set.of(), INCLUDE_ALL_HEADERS,
                Set.of(), formatNumericCell, distinguishDuplicateHeaders);
    }

    private static List<Line> read(byte[] data, String sheetName, Integer rowNo,
            Map<String, String> mapping, List<String> fields, Set<String> dateFields,
            Predicate<String> includeHeader, Set<String> decimalFields,
            java.util.function.BiFunction<String, Cell, String> formatNumericCell,
            boolean distinguishDuplicateHeaders) throws IOException {
        try (var wb = open(data)) {
            var sheet = wb.getSheet(sheetName);
            if (sheet == null || rowNo == null || rowNo < 1 || rowNo > 101)
                throw new IllegalArgumentException("请选择有效工作表和表头");
            var row = sheet.getRow(rowNo - 1);
            if (row == null) throw new IllegalArgumentException("所选表头不存在");
            var source = headers(row, includeHeader, distinguishDuplicateHeaders);
            if (!fields.containsAll(mapping.keySet())) throw new IllegalArgumentException("映射字段无效");
            var used = new HashSet<String>();
            for (var value : mapping.values())
                if (value == null
                        || !value.isBlank() && (!source.containsKey(value) || !used.add(value)))
                    throw new IllegalArgumentException("映射列不存在或重复使用");
            var result = new ArrayList<Line>();
            var formatter = new DataFormatter(Locale.CHINA);
            for (int i = rowNo; i <= sheet.getLastRowNum(); i++) {
                var dataRow = sheet.getRow(i);
                if (!hasData(dataRow)) continue;
                if (i == rowNo && ExcelTemplateStyles.isNoteRow(dataRow)) continue;
                var cells = new LinkedHashMap<String, String>();
                for (var field : fields) {
                    var column = source.get(mapping.getOrDefault(field, ""));
                    var cell = column == null ? null : dataRow.getCell(column);
                    var parsed = ImportCellValues.numeric(field, cell);
                    if (parsed != null) {
                        cells.put(field, parsed);
                        continue;
                    }
                    if ((dateFields.contains(field) || decimalFields.contains(field))
                            && cell instanceof XSSFCell numeric && cell.getCellType() == CellType.NUMERIC) {
                        boolean date = DateUtil.isCellDateFormatted(cell);
                        if (date && dateFields.contains(field)) {
                            cells.put(field, cell.getLocalDateTimeCellValue().toLocalDate().toString());
                            continue;
                        }
                        if (!date && decimalFields.contains(field)) {
                            // 金额校验读取存储值，避免单元格显示格式先行舍入。
                            var raw = numeric.getRawValue();
                            cells.put(field, raw == null ? "" : new BigDecimal(raw).stripTrailingZeros().toString());
                            continue;
                        }
                    }
                    var formatted = cell != null && cell.getCellType() == CellType.NUMERIC
                            ? formatNumericCell.apply(field, cell) : null;
                    cells.put(field, formatted != null ? formatted : ImportCellValues.text(field, value(cell, formatter)));
                }
                if (cells.values().stream().allMatch(String::isBlank)) continue;
                result.add(new Line(i + 1, cells));
            }
            if (result.isEmpty()) throw new IllegalArgumentException("所选工作表没有可导入内容");
            return result;
        }
    }

    public static boolean hasData(Row row) {
        if (row == null) return false;
        for (var cell : row) {
            switch (cell.getCellType()) {
                case BLANK, _NONE -> { }
                case STRING -> {
                    if (!cell.getStringCellValue().isBlank()) return true;
                }
                default -> { return true; }
            }
        }
        return false;
    }

    public static byte[] template(List<String> fields) throws IOException {
        return template(fields, Set.of());
    }

    public static byte[] template(List<String> fields, Set<String> textFields) throws IOException {
        return template(fields, textFields, null);
    }

    public static byte[] template(
            List<String> fields, Set<String> textFields, Consumer<ExcelDropdowns> configureDropdowns)
            throws IOException {
        return template(fields, textFields, configureDropdowns, List.of());
    }

    /** 规范表头模板使用常规数据列，附加三色表头、第 2 行冻结说明行与业务填写说明。 */
    public static byte[] guidedTemplate(List<String> headers, List<String> instructions,
            Consumer<ExcelDropdowns> configureDropdowns) throws IOException {
        return guidedTemplate(ExcelTemplateStyles.fromHeaders(headers), Set.of(), instructions, configureDropdowns);
    }

    /** 基于管理员生效导入模板配置生成三色表头、第 2 行冻结自定义备注行及色标图例工作簿。 */
    public static byte[] guidedTemplate(
            List<ExcelTemplateStyles.ColumnSpec> columns,
            Set<String> textFields,
            List<String> instructions,
            Consumer<ExcelDropdowns> configureDropdowns) throws IOException {
        return guidedTemplate(columns, textFields, instructions, configureDropdowns, false);
    }

    public static byte[] guidedTemplate(
            List<ExcelTemplateStyles.ColumnSpec> columns,
            Set<String> textFields,
            List<String> instructions,
            Consumer<ExcelDropdowns> configureDropdowns,
            boolean configuredRequiredLegend) throws IOException {
        try (var wb = new XSSFWorkbook();
                var out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("导入数据");
            ExcelTemplateStyles.writeHeaderAndNotes(wb, sheet, columns, textFields, 0);
            if (configureDropdowns != null) {
                var headers = columns.stream().map(ExcelTemplateStyles.ColumnSpec::header).toList();
                configureDropdowns.accept(new ExcelDropdowns(wb, sheet, headers, 2));
            }
            var guide = wb.createSheet("填写说明");
            guide.createRow(0).createCell(0).setCellValue("Excel 文件最大 20 MB。请从“导入数据”工作表第 3 行开始填写（第 2 行为填写说明行）。");
            ExcelTemplateStyles.appendColorLegend(wb, guide, configuredRequiredLegend);
            int width = 58 * 256;
            for (String instruction : instructions) {
                guide.createRow(guide.getLastRowNum() + 1).createCell(0).setCellValue(instruction);
                width = Math.max(width, ExcelHeader.width(instruction));
            }
            guide.setColumnWidth(0, width);
            wb.write(out);
            return out.toByteArray();
        }
    }

    private static byte[] template(List<String> fields, Set<String> textFields,
            Consumer<ExcelDropdowns> configureDropdowns, List<String> instructions) throws IOException {
        try (var wb = new XSSFWorkbook();
                var out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("导入数据");
            var row = sheet.createRow(0);
            var headerStyle = wb.createCellStyle();
            headerStyle.setWrapText(true);
            var textStyle = wb.createCellStyle();
            if (!textFields.isEmpty()) textStyle.setDataFormat(wb.createDataFormat().getFormat("@"));
            for (int i = 0; i < fields.size(); i++) {
                if (textFields.contains(fields.get(i))) sheet.setDefaultColumnStyle(i, textStyle);
                var cell = row.createCell(i);
                cell.setCellValue(fields.get(i));
                if (ExcelHeader.title(fields.get(i)).equals(fields.get(i))) {
                    sheet.setColumnWidth(i, 24 * 256);
                } else {
                    cell.setCellStyle(headerStyle);
                    sheet.setColumnWidth(i, ExcelHeader.width(fields.get(i)));
                }
            }
            sheet.createFreezePane(0, 1);
            if (configureDropdowns != null)
                configureDropdowns.accept(new ExcelDropdowns(wb, sheet, fields));
            var guide = wb.createSheet("填写说明");
            guide.createRow(0).createCell(0).setCellValue("Excel 文件最大 20 MB。请填写“导入数据”工作表。");
            int width = 58 * 256;
            for (String instruction : instructions) {
                guide.createRow(guide.getLastRowNum() + 1).createCell(0).setCellValue(instruction);
                width = Math.max(width, ExcelHeader.width(instruction));
            }
            guide.setColumnWidth(0, width);
            wb.write(out);
            return out.toByteArray();
        }
    }

    public record ExportPicture(int rowNumber, int column, int format, byte[] content) {}

    public static byte[] originalRows(
            byte[] source, String sheetName, int headerRowNumber, Map<Integer, List<String>> failures)
            throws IOException {
        return originalRows(source, sheetName, headerRowNumber, failures, List.of());
    }

    public static byte[] originalRows(byte[] source, String sheetName, int headerRowNumber,
            Map<Integer, List<String>> failures, List<ExportPicture> pictures) throws IOException {
        return originalRows(source, sheetName, headerRowNumber, failures, pictures, false);
    }

    public static byte[] originalRows(byte[] source, String sheetName, int headerRowNumber,
            Map<Integer, List<String>> failures, List<ExportPicture> pictures, boolean preserveRawNumbers)
            throws IOException {
        return originalRows(source, sheetName, headerRowNumber, failures, pictures, preserveRawNumbers, Set.of());
    }

    public static byte[] originalRows(byte[] source, String sheetName, int headerRowNumber,
            Map<Integer, List<String>> failures, List<ExportPicture> pictures, boolean preserveRawNumbers,
            Set<String> excludedColumns) throws IOException {
        try (var original = new XSSFWorkbook(new ByteArrayInputStream(source));
                var result = new XSSFWorkbook()) {
            var input = original.getSheet(sheetName);
            var output = result.createSheet(sheetName);
            result.getCTWorkbook().getWorkbookPr().setDate1904(original.isDate1904());
            var formats = new HashMap<String, org.apache.poi.ss.usermodel.CellStyle>();
            var dataFormat = result.createDataFormat();
            var header = input.getRow(headerRowNumber - 1);
            var formatter = new DataFormatter(Locale.CHINA);
            var titles = new HashSet<String>();
            var excluded = new TreeSet<Integer>();
            for (var cell : header) {
                if (!excludedColumns.isEmpty() && excludedColumns.contains(ExcelHeader.title(formatter.formatCellValue(cell))))
                    excluded.add(cell.getColumnIndex());
                titles.add(formatter.formatCellValue(cell).strip());
                if (cell.getCellType() == CellType.FORMULA
                        && cell.getCachedFormulaResultType() == CellType.STRING)
                    titles.add(cell.getStringCellValue().strip());
            }
            int reasonColumn = header.getLastCellNum();
            for (var rowNumber : failures.keySet())
                reasonColumn = Math.max(reasonColumn, input.getRow(rowNumber - 1).getLastCellNum());
            reasonColumn -= excluded.size();
            String reasonTitle = "失败原因";
            if (titles.contains(reasonTitle)) {
                reasonTitle = "预检失败原因";
                for (int suffix = 2; titles.contains(reasonTitle); suffix++)
                    reasonTitle = "预检失败原因（" + suffix + "）";
            }
            var reasonStyle = result.createCellStyle();
            reasonStyle.setWrapText(true);
            reasonStyle.setVerticalAlignment(VerticalAlignment.TOP);
            output.setColumnWidth(reasonColumn, 56 * 256);
            var sourceRows = new ArrayList<Integer>();
            sourceRows.add(headerRowNumber);
            sourceRows.addAll(new TreeSet<>(failures.keySet()));
            var targetRows = new HashMap<Integer, Integer>();
            for (int index = 0; index < sourceRows.size(); index++) {
                targetRows.put(sourceRows.get(index), index);
                Row sourceRow = input.getRow(sourceRows.get(index) - 1);
                var targetRow = output.createRow(index);
                for (var cell : sourceRow) {
                    int column = cell.getColumnIndex();
                    if (excluded.contains(column)) continue;
                    var target = targetRow.createCell(excluded.isEmpty() ? column : column - excluded.headSet(column).size());
                    // 未映射列可能含公式；只复制其缓存值，避免行号变化后计算出不同结果。
                    var type = cell.getCellType() == CellType.FORMULA
                            ? cell.getCachedFormulaResultType() : cell.getCellType();
                    switch (type) {
                        case STRING -> target.setCellValue(cell.getStringCellValue());
                        case NUMERIC -> {
                            if (preserveRawNumbers) {
                                // Copy the XLSX decimal literal without a double conversion.
                                target.getCTCell().setV(((XSSFCell) cell).getRawValue());
                            } else {
                                target.setCellValue(cell.getNumericCellValue());
                            }
                            var format = cell.getCellStyle().getDataFormatString();
                            if (format != null && !"General".equals(format)) {
                                target.setCellStyle(formats.computeIfAbsent(format, value -> {
                                    var style = result.createCellStyle();
                                    style.setDataFormat(dataFormat.getFormat(value));
                                    return style;
                                }));
                            }
                        }
                        case BOOLEAN -> target.setCellValue(cell.getBooleanCellValue());
                        case ERROR -> target.setCellErrorValue(cell.getErrorCellValue());
                        default -> target.setBlank();
                    }
                }
                var reason = targetRow.createCell(reasonColumn);
                reason.setCellStyle(reasonStyle);
                reason.setCellValue(index == 0 ? reasonTitle
                        : String.join("；", new LinkedHashSet<>(failures.get(sourceRows.get(index)))));
            }
            if (!pictures.isEmpty()) {
                var drawing = output.createDrawingPatriarch();
                var pictureIds = new IdentityHashMap<byte[], Integer>();
                for (var picture : pictures) {
                    var targetIndex = targetRows.get(picture.rowNumber());
                    if (targetIndex == null) continue;
                    var anchor = result.getCreationHelper().createClientAnchor();
                    anchor.setCol1(picture.column());
                    anchor.setCol2(picture.column() + 1);
                    anchor.setRow1(targetIndex);
                    anchor.setRow2(targetIndex + 1);
                    drawing.createPicture(anchor, pictureIds.computeIfAbsent(picture.content(),
                            content -> result.addPicture(content, picture.format())));
                    output.getRow(targetIndex).setHeight(input.getRow(picture.rowNumber() - 1).getHeight());
                    output.setColumnWidth(picture.column(), input.getColumnWidth(picture.column()));
                }
            }
            output.createFreezePane(0, 1);
            try (var out = new ByteArrayOutputStream()) {
                result.write(out);
                return out.toByteArray();
            }
        }
    }

    private static LinkedHashMap<String, Integer> headers(Row row, Predicate<String> includeHeader,
            boolean distinguishDuplicateHeaders) {
        if (row.getLastCellNum() > 128) throw new IllegalArgumentException("表头最多 128 列");
        var titles = new LinkedHashMap<Integer, String>();
        var counts = new HashMap<String, Integer>();
        var formatter = new DataFormatter(Locale.CHINA);
        for (int i = 0; i < row.getLastCellNum(); i++) {
            var name = value(row.getCell(i), formatter);
            var title = ExcelHeader.title(name);
            if (title.isBlank() || !includeHeader.test(title)) continue;
            // 支持重名的计收表只给原文完全相同的列加后缀，保证已保存的列键不变。
            var key = distinguishDuplicateHeaders ? name : title;
            if (counts.merge(key, 1, Integer::sum) > 1 && !distinguishDuplicateHeaders)
                throw new IllegalArgumentException("重复表头：" + name);
            titles.put(i, name);
        }

        var names = new LinkedHashMap<String, Integer>();
        var reserved = new HashSet<>(titles.values());
        titles.forEach((column, name) -> {
            if (distinguishDuplicateHeaders && counts.get(name) > 1) {
                var suffix = "（" + CellReference.convertNumToColString(column) + "列）";
                do {
                    name += suffix;
                } while (!reserved.add(name));
            }
            names.put(name, column);
        });
        return names;
    }

    private static String value(Cell cell, DataFormatter formatter) {
        if (cell == null) return "";
        if (cell.getCellType() == CellType.FORMULA)
            throw new IllegalArgumentException("不支持公式，请先粘贴为值：" + cell.getAddress());
        return formatter.formatCellValue(cell).strip();
    }
}
