package com.pluto.ndi.capabilities;

import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelImportLimits;
import com.pluto.ndi.shared.excel.ExcelWorkbook;

import org.apache.poi.openxml4j.opc.PackagingURIHelper;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.util.XMLHelper;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.w3c.dom.Element;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.*;
import java.util.regex.Pattern;

final class MonthlyTokenWorkbook {
    private static final Pattern AMOUNT = Pattern.compile("^(1[0-2]|[1-9])月Token量[（(]万[）)]$");
    private static final Pattern SCREENSHOT = Pattern.compile("^(?:(1[0-2]|[1-9])月)?Token量[-－—]截图$");
    record Image(String type, byte[] data) {}
    record Line(int row, int month, String province, String agent, String project, String systemId,
            String amount, Image image, Integer screenshotColumn, String warning, String error) {}
    record Content(String sheet, List<String> sheets, List<Line> lines) {}

    static boolean isMonthlyColumn(String header) {
        var title = ExcelHeader.title(header).replaceAll("\\s+", "");
        return AMOUNT.matcher(title).matches() || SCREENSHOT.matcher(title).matches();
    }

    static Content read(byte[] bytes, String sheetName) throws IOException {
        if (bytes.length == 0 || bytes.length > ExcelImportLimits.MAX_BYTES) throw invalid("工作簿不得超过 20 MB");
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var sheets = new ArrayList<String>();
            for (int i = 0; i < book.getNumberOfSheets(); i++) {
                if (!book.isSheetHidden(i) && !book.isSheetVeryHidden(i)) sheets.add(book.getSheetName(i));
            }
            if (sheets.isEmpty() || sheets.size() > 50) throw invalid("请选择有效的工作表");
            var selected = sheetName == null || sheetName.isBlank() ? sheets.getFirst() : sheetName;
            if (!sheets.contains(selected)) throw invalid("请选择有效的工作表");
            var sheet = book.getSheet(selected);
            var formatter = new DataFormatter(Locale.CHINA);
            var header = sheet.getRow(0);
            if (header == null || header.getLastCellNum() > 128)
                throw invalid("首行须为表头，最多支持 128 列");
            var amounts = new LinkedHashMap<Integer, Integer>();
            var screenshots = new HashMap<Integer, Integer>();
            var names = new HashMap<String, Integer>();
            for (var cell : header) {
                var title = ExcelHeader.title(formatter.formatCellValue(cell)).replaceAll("\\s+", "");
                int column = cell.getColumnIndex();
                var amount = AMOUNT.matcher(title);
                var screenshot = SCREENSHOT.matcher(title);
                if (amount.matches()) {
                    if (amounts.putIfAbsent(Integer.parseInt(amount.group(1)), column) != null)
                        throw invalid("同一月份存在多个用量列");
                } else if (screenshot.matches()) {
                    var month = screenshot.group(1) == null
                            ? amounts.entrySet().stream().filter(e -> e.getValue() == column - 1)
                                    .map(Map.Entry::getKey).findFirst().orElse(null)
                            : Integer.valueOf(screenshot.group(1));
                    if (month != null) screenshots.putIfAbsent(month, column);
                } else if (List.of("省分", "省份", "智能体名称", "应用项目名称", "系统ID", "智能体ID").contains(title)
                        && names.putIfAbsent(title, column) != null) {
                    throw invalid("智能体匹配列重复");
                }
            }
            var province = names.getOrDefault("省分", names.get("省份"));
            var agent = names.get("智能体名称");
            var project = names.get("应用项目名称");
            var id = names.getOrDefault("系统ID", names.get("智能体ID"));
            if (amounts.isEmpty() || id == null && (province == null || agent == null))
                throw invalid("首行须包含用量列及系统 ID，或包含用量列、省分和智能体名称");

            // 月度导入仅处理文字与用量，内嵌图片、链接和图片公式均不读取。
            var result = new ArrayList<Line>();
            int sourceRows = 0;
            for (var row : sheet) {
                if (row.getRowNum() == 0 || !ExcelWorkbook.hasData(row)) continue;
                if (++sourceRows > ExcelImportLimits.MAX_ROWS) throw invalid("单次最多 2000 条数据行");
                for (var entry : amounts.entrySet()) {
                    var amount = get(row, entry.getValue());
                    var value = text(amount, formatter);
                    if (value.isEmpty()) continue;
                    String warning = "", error = "";
                    Image image = null;
                    if (amount.getCellType() == CellType.FORMULA) error = "Token 量须填写数值，公式请粘贴为值";
                    result.add(new Line(row.getRowNum() + 1, entry.getKey(), text(get(row, province), formatter),
                            text(get(row, agent), formatter), text(get(row, project), formatter), text(get(row, id), formatter),
                            value, image, screenshots.get(entry.getKey()), warning, error));
                }
            }
            if (result.isEmpty()) throw invalid("工作表没有可预检的月度数据");
            return new Content(selected, sheets, result);
        }
    }

    private static Cell get(Row row, Integer column) {
        return column == null ? null : row.getCell(column);
    }

    private static String text(Cell cell, DataFormatter formatter) {
        if (cell == null) return "";
        if (cell.getCellType() == CellType.NUMERIC)
            return BigDecimal.valueOf(cell.getNumericCellValue()).stripTrailingZeros().toPlainString();
        return formatter.formatCellValue(cell).strip();
    }

    private static IllegalArgumentException invalid(String message) {
        return new IllegalArgumentException(message);
    }
}
