package com.pluto.ndi.projects.util;

import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelImportLimits;
import com.pluto.ndi.shared.excel.ExcelTemplateStyles;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.excel.ImportCellValues;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 读取严格模板或经人工确认映射的 Excel，不计算公式。 */
@Component
public class ProjectExcelReader {
    private static final String SHEET = "导入数据";
    private static final List<String> REQUIRED =
            List.of(
                    "省分", "项目名称", "项目负责人",
                    "客户需求", "项目阶段", "项目总金额（万）");
    private static final List<String> OPTIONAL =
            List.of("行业版产品", "地市", "客户名称", "客户所属行业", "协作省份", "签约主体", "拟招标月份", "应用场景", "备注");
    private static final Map<String, String> FIELD_ALIASES =
            Map.of("项目建设内容", "客户需求", "拟招标日期", "拟招标月份",
                    "项目进展", "首条项目进展", "是否数科总投总签", "签约主体",
                    "网络化预计金额（万）", ProjectImportAmounts.HEADERS.get("NETWORK"),
                    "格物预计金额（万）", ProjectImportAmounts.HEADERS.get("GEWU"),
                    "大数据预计金额（万）", ProjectImportAmounts.HEADERS.get("BIG_DATA"),
                    "万悟预计金额（万）", ProjectImportAmounts.HEADERS.get("WANGWU"));
    public static final Set<String> RETIRED_FIELDS =
            Set.of("是否共创标杆", "是否标杆项目", "合同编号", "签约金额（万）", "三化类别", "省分负责人", "地市客户经理", "产品单位支撑专家", "产品推广内容", "重要度", "支撑行业专家");
    private static final Pattern PROGRESS_DATE =
            Pattern.compile("项目进展（(\\d{4})年(\\d{1,2})月(\\d{1,2})日）");
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    public static List<String> requiredHeaders() { return REQUIRED; }
    public static List<String> mappableHeaders() {
        var fields = new ArrayList<>(REQUIRED);
        fields.addAll(List.of("首条项目进展", "下一步动作"));
        fields.addAll(ProjectImportAmounts.fields());
        fields.addAll(OPTIONAL);
        fields.remove("地市"); fields.add(1,"地市");
        return List.copyOf(fields);
    }

    public static String currentField(String field) {
        return FIELD_ALIASES.getOrDefault(field, field);
    }

    public static Map<String, String> currentFields(Map<String, String> values) {
        var result = new LinkedHashMap<String, String>();
        if (values == null) return result;
        values.forEach(
                (field, value) -> {
                    if (!RETIRED_FIELDS.contains(field)) {
                        var target = currentField(field);
                        if (!values.containsKey(target) || field.equals(target))
                            result.put(target, value);
                    }
                });
        return java.util.Collections.unmodifiableMap(result);
    }

    private static boolean containsRequired(Collection<String> headers) {
        return headers.stream()
                .map(ExcelHeader::title)
                .map(ProjectExcelReader::currentField)
                .collect(java.util.stream.Collectors.toSet())
                .containsAll(REQUIRED);
    }

    private static String defaultSource(String field, Map<String, String> sources) {
        if (sources.containsKey(field)) return sources.get(field);
        return FIELD_ALIASES.entrySet().stream()
                .filter(
                        alias ->
                                alias.getValue().equals(field)
                                        && sources.containsKey(alias.getKey()))
                .map(alias -> sources.get(alias.getKey()))
                .findFirst()
                .orElse(field);
    }

    public List<ExcelRow> read(byte[] data) throws IOException {
        return read(data, null, null, Map.of());
    }

    public List<ExcelRow> read(byte[] data, String sheetName, Integer headerRowNo,
            Map<String, String> fieldMapping) throws IOException {
        if (data.length == 0 || data.length > ExcelImportLimits.MAX_BYTES) {
            throw new IllegalArgumentException("Excel 文件大小必须在 1 字节至 20 MB 之间");
        }
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(data))) {
            if (!workbook.getExternalLinksTable().isEmpty()) {
                throw new IllegalArgumentException("Excel 文件不得包含外部链接");
            }
            Sheet sheet = selectedSheet(workbook, sheetName);
            int headerIndex = headerRowNo == null ? findHeaderIndex(sheet, fieldMapping)
                    : headerRowNo - 1;
            if (headerIndex < 0 || headerIndex > 100 || sheet.getRow(headerIndex) == null) {
                throw new IllegalArgumentException("所选表头行不存在或超出前 101 行");
            }
            var formatter = new DataFormatter();
            var sourceHeaders = headers(sheet.getRow(headerIndex), formatter);
            // 兼容旧客户端和暂存映射；已停用字段不再读取，也不参与重复映射校验。
            var sources = new LinkedHashMap<String, String>();
            sourceHeaders.keySet().forEach(key -> sources.put(ExcelHeader.title(key), key));
            fieldMapping = currentFields(fieldMapping);
            var peopleSource = fieldMapping.getOrDefault("项目负责人", "");
            if (peopleSource != null
                    && List.of("省分负责人", "地市客户经理", "产品单位支撑专家").stream()
                            .anyMatch(ExcelHeader.title(peopleSource)::contains))
                throw new IllegalArgumentException("请使用新的项目负责人列，旧职责列不能作为负责人来源");
            var mappedSources = fieldMapping.values().stream()
                    .filter(value -> value != null && !value.isBlank()).toList();
            if (fieldMapping.size() > 64 || !mappableHeaders().containsAll(fieldMapping.keySet())
                    || fieldMapping.values().stream().anyMatch(value -> value == null)
                    || new HashSet<>(mappedSources).size() != mappedSources.size()) {
                throw new IllegalArgumentException("字段映射目标或来源无效");
            }
            if (fieldMapping.isEmpty() && !containsRequired(sourceHeaders.keySet())) {
                throw new IllegalArgumentException(
                        "导入模板缺少必需列："
                                + REQUIRED.stream()
                                        .filter(
                                                name ->
                                                        !sourceHeaders.containsKey(
                                                                defaultSource(name, sources)))
                                        .toList());
            }
            if (fieldMapping.isEmpty()
                    && ProjectImportAmounts.fields().stream()
                            .noneMatch(field -> sourceHeaders.containsKey(defaultSource(field, sources)))) {
                throw new IllegalArgumentException("导入模板至少需要一项三化预计金额列");
            }
            var headers = new LinkedHashMap<String, Integer>();
            var usedColumns = new HashSet<Integer>();
            boolean signingFlag = false;
            for (var required : mappableHeaders()) {
                var source =
                        required.equals("地市") && !fieldMapping.isEmpty()
                                ? fieldMapping.getOrDefault(required, "")
                                : fieldMapping.getOrDefault(required, defaultSource(required, sources));
                if (fieldMapping.containsKey(required) && !source.isBlank()
                        && !sourceHeaders.containsKey(source)) {
                    throw new IllegalArgumentException("映射来源列不存在：" + source);
                }
                if (required.equals("签约主体")) signingFlag = ExcelHeader.title(source).equals("是否数科总投总签");
                int column = source.isBlank() ? -1 : sourceHeaders.getOrDefault(source, -1);
                if (column >= 0 && !usedColumns.add(column)) {
                    throw new IllegalArgumentException("同一 Excel 列不能映射到多个业务字段");
                }
                headers.put(required, column);
            }
            for (var source : sourceHeaders.entrySet()) {
                if (PROGRESS_DATE.matcher(ExcelHeader.title(source.getKey())).matches()) {
                    headers.put(ExcelHeader.title(source.getKey()), source.getValue());
                }
            }
            var result = new ArrayList<ExcelRow>();
            for (int r = headerIndex + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (!ExcelWorkbook.hasData(row)) continue;
                if (r == headerIndex + 1 && ExcelTemplateStyles.isNoteRow(row)) continue;
                var cells = new HashMap<String, String>();
                for (var entry : headers.entrySet()) {
                    cells.put(
                            entry.getKey(),
                            entry.getValue() < 0
                                    ? ""
                                    : value(row.getCell(entry.getValue()), formatter, entry.getKey()));
                }
                if (signingFlag) {
                    cells.computeIfPresent("签约主体", (field, value) -> switch (value) {
                        case "是" -> "数科";
                        case "否" -> "省分";
                        default -> value;
                    });
                }
                if (cells.values().stream().allMatch(String::isBlank)) continue;
                result.add(new ExcelRow(r + 1, Map.copyOf(cells)));
            }
            return result;
        }
    }

    public WorkbookInspection inspect(byte[] data, String fileName) throws IOException {
        if (data.length == 0 || data.length > ExcelImportLimits.MAX_BYTES) {
            throw new IllegalArgumentException("Excel 文件大小必须在 1 字节至 20 MB 之间");
        }
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(data))) {
            if (!workbook.getExternalLinksTable().isEmpty()) {
                throw new IllegalArgumentException("Excel 文件不得包含外部链接");
            }
            var formatter = new DataFormatter();
            var sheets = new ArrayList<SheetInspection>();
            for (var sheet : workbook) {
                int sheetIndex = workbook.getSheetIndex(sheet);
                if (workbook.isSheetHidden(sheetIndex) || workbook.isSheetVeryHidden(sheetIndex)) continue;
                var candidates = new ArrayList<HeaderCandidate>();
                for (int index = 0; index <= Math.min(sheet.getLastRowNum(), 11); index++) {
                    var row = sheet.getRow(index);
                    if (row == null || ExcelTemplateStyles.isNoteRow(row)) continue;
                    // 候选行可能是业务数据或说明，不能把重复值、公式误判为模板错误。
                    var names = new ArrayList<>(candidateHeaders(row, formatter).keySet());
                    if (!names.isEmpty()) candidates.add(new HeaderCandidate(index + 1, names));
                }
                sheets.add(new SheetInspection(sheet.getSheetName(), candidates));
            }
            if (sheets.isEmpty()) throw new IllegalArgumentException("Excel 文件中没有工作表");
            return new WorkbookInspection(fileName, mappableHeaders(), sheets);
        }
    }

    private Sheet selectedSheet(XSSFWorkbook workbook, String requested) {
        Sheet sheet = requested == null || requested.isBlank()
                ? workbook.getSheet(SHEET) : workbook.getSheet(requested);
        if (sheet == null && (requested == null || requested.isBlank()) && workbook.getNumberOfSheets() > 0) {
            sheet = workbook.getSheetAt(0);
        }
        if (sheet == null) throw new IllegalArgumentException("所选工作表不存在");
        return sheet;
    }

    private int findHeaderIndex(Sheet sheet, Map<String, String> mapping) {
        if (mapping != null && !mapping.isEmpty()) {
            throw new IllegalArgumentException("手工映射必须指定表头行");
        }
        var formatter = new DataFormatter();
        for (int index = 0; index <= Math.min(sheet.getLastRowNum(), 7); index++) {
            var row = sheet.getRow(index);
            if (row == null) continue;
            var names = candidateHeaders(row, formatter).keySet().stream()
                    .map(ExcelHeader::title).toList();
            if (names.contains("项目名称") && names.contains("省分")) return index;
        }
        throw new IllegalArgumentException("未识别到项目表头，请选择表头行并设置字段映射");
    }

    private Map<String, Integer> headers(Row row, DataFormatter formatter) {
        var result = new LinkedHashMap<String, Integer>();
        var seen = new HashSet<String>();
        if (row.getLastCellNum() > 128) throw new IllegalArgumentException("表头列数不得超过 128");
        for (int column = 0; column < row.getLastCellNum(); column++) {
            var name = value(row.getCell(column), formatter);
            var title = ExcelHeader.title(name);
            if (title.isBlank()) continue;
            if (!seen.add(title)) {
                throw new IllegalArgumentException("模板存在重复表头：" + name);
            }
            result.put(name, column);
        }
        return result;
    }

    private Map<String, Integer> candidateHeaders(Row row, DataFormatter formatter) {
        var result = new LinkedHashMap<String, Integer>();
        if (row.getLastCellNum() > 128) return result;
        for (int column = 0; column < row.getLastCellNum(); column++) {
            var cell = row.getCell(column);
            if (cell == null || cell.getCellType() == CellType.FORMULA) continue;
            var name = value(cell, formatter);
            if (!name.isBlank()) result.putIfAbsent(name, column);
        }
        return result;
    }

    private String value(Cell cell, DataFormatter formatter) {
        return value(cell, formatter, null);
    }

    private String value(Cell cell, DataFormatter formatter, String field) {
        if (cell == null) return "";
        if (cell.getCellType() == CellType.FORMULA) {
            throw new IllegalArgumentException("导入模板不得包含公式，位置：" + cell.getAddress());
        }
        var parsed = ImportCellValues.numeric(field, cell);
        return parsed != null ? parsed : ImportCellValues.text(field, formatter.formatCellValue(cell).strip());
    }

    public static List<ProgressColumn> progressColumns(Map<String, String> cells) {
        var result = new ArrayList<ProgressColumn>();
        for (var entry : cells.entrySet()) {
            Matcher matcher = PROGRESS_DATE.matcher(entry.getKey());
            if (!entry.getValue().isBlank() && matcher.matches()) {
                var date = LocalDate.of(Integer.parseInt(matcher.group(1)),
                        Integer.parseInt(matcher.group(2)), Integer.parseInt(matcher.group(3)));
                result.add(new ProgressColumn(date.atStartOfDay(ZONE).toInstant(), entry.getValue()));
            }
        }
        result.sort(java.util.Comparator.comparing(ProgressColumn::occurredAt));
        return result;
    }

    public record ExcelRow(int number, Map<String, String> cells) {
        public String get(String header) {
            return cells.getOrDefault(currentField(header), cells.getOrDefault(header, ""));
        }
    }
    public record ProgressColumn(java.time.Instant occurredAt, String content) { }
    public record WorkbookInspection(String fileName, List<String> fields, List<SheetInspection> sheets) { }
    public record SheetInspection(String name, List<HeaderCandidate> headerCandidates) { }
    public record HeaderCandidate(int rowNo, List<String> headers) { }
}
