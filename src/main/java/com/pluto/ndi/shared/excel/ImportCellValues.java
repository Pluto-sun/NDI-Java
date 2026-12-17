package com.pluto.ndi.shared.excel;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Set;
import java.util.regex.Pattern;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.xssf.usermodel.XSSFCell;

/** 按映射后的逻辑字段解析导入值。无法归一的文本交给各域逐行校验。 */
public final class ImportCellValues {
    private static final Set<String> MONTHS = Set.of("拟招标月份", "快照月份", "排产月份", "月账期",
            "费用账期", "统计月份", "上线月份", "计收月份", "智能体开发开始时间");
    private static final Set<String> DAYS = Set.of("审签日期", "设备接入日期", "版本更新日期");
    private static final Pattern MONTH = Pattern.compile("(\\d{4})(?:[-/.](\\d{1,2})|年(\\d{1,2})月|(\\d{2}))");
    private static final Pattern DATE = Pattern.compile("(\\d{4})([-/])(\\d{1,2})\\2(\\d{1,2})");

    public static final String IDENTIFIER_HINT =
            "超长编号或带前导零的编号请先输入英文单引号（'），再输入数字。Excel 已丢失的精度无法恢复。";

    private ImportCellValues() {}

    public static LocalDate completeDay(String input) {
        var date = DATE.matcher(input);
        if (!date.matches() || input.startsWith("0000")) throw new DateTimeException("须为完整日期");
        return LocalDate.of(Integer.parseInt(date.group(1)), Integer.parseInt(date.group(3)),
                Integer.parseInt(date.group(4)));
    }

    public static String text(String field, String value) {
        if (field == null || (!MONTHS.contains(field) && !DAYS.contains(field))) return value;
        var input = value.strip();
        try {
            if (DATE.matcher(input).matches()) {
                var day = completeDay(input);
                return MONTHS.contains(field) ? YearMonth.from(day).toString() : day.toString();
            }
            var month = MONTH.matcher(input);
            if (MONTHS.contains(field) && month.matches()) {
                var digits = month.group(2) != null ? month.group(2)
                        : month.group(3) != null ? month.group(3) : month.group(4);
                return YearMonth.of(Integer.parseInt(month.group(1)), Integer.parseInt(digits)).toString();
            }
        } catch (DateTimeException invalid) {
            return input;
        }
        return input;
    }

    /** 返回 null 表示沿用原单元格格式或金额解析器。 */
    public static String numeric(String field, Cell cell) {
        if (field == null || !(cell instanceof XSSFCell number) || cell.getCellType() != CellType.NUMERIC)
            return null;
        boolean identifier = field.endsWith("编号") || field.endsWith("编码") || field.equals("业务号码");
        boolean progress = field.equals("开发进度");
        if (!identifier && !progress && !MONTHS.contains(field) && !DAYS.contains(field)) return null;
        var value = new BigDecimal(number.getRawValue());
        if (progress || identifier) {
            var format = cell.getCellStyle().getDataFormatString();
            // 旧模板显式补零的号码保留显示格式，条款编号仍按整数归一。
            if (identifier && !field.equals("条款编号") && format != null && format.matches("00+")) return null;
            if (progress && isPercent(format)) value = value.movePointRight(2);
            return value.stripTrailingZeros().toPlainString();
        }
        double serial = cell.getNumericCellValue();
        boolean use1904 = number.getSheet().getWorkbook().isDate1904();
        // 六位数保留给年月（含非法月），1900 制的第 60 天是 Excel 虚构的闰日。
        double wholeDays = Math.floor(serial);
        boolean sixDigits = wholeDays >= 100_000 && wholeDays < 1_000_000;
        if (sixDigits || wholeDays < 0 || (!use1904 && (wholeDays == 0 || wholeDays == 60))
                || wholeDays > DateUtil.getExcelDate(LocalDate.of(9999, 12, 31), use1904))
            return text(field, value.stripTrailingZeros().toPlainString());
        var day = DateUtil.getLocalDateTime(wholeDays, use1904).toLocalDate();
        return MONTHS.contains(field) ? YearMonth.from(day).toString() : day.toString();
    }

    private static boolean isPercent(String format) {
        if (format == null) return false;
        boolean quoted = false;
        for (int i = 0; i < format.length(); i++) {
            char c = format.charAt(i);
            if (c == '\\') i++;
            else if (c == '"') quoted = !quoted;
            else if (!quoted && c == '%') return true;
        }
        return false;
    }
}
