package com.pluto.ndi.shared.excel;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ImportCellTest {
    private static final List<String> MONTHS = List.of("快照月份", "排产月份", "月账期", "费用账期",
            "统计月份", "上线月份", "计收月份", "智能体开发开始时间");
    private static final List<String> DAYS = List.of("审签日期", "设备接入日期", "版本更新日期");

    @ParameterizedTest
    @ValueSource(strings = {"2026-05", "2026/05", "2026-05-29", "2026/5/9", "2026年5月", "202605"})
    void monthText(String text) throws Exception {
        assertThat(read(MONTHS, false, cell -> cell.setCellValue(text)).values()).containsOnly("2026-05");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void excelDates(boolean use1904) throws Exception {
        for (short format : new short[]{0, 14}) {
            Consumer<Cell> fill = cell -> {
                cell.setCellValue(LocalDate.of(2024, 2, 29).atTime(19, 30));
                var style = cell.getSheet().getWorkbook().createCellStyle();
                style.setDataFormat(format);
                cell.setCellStyle(style);
            };
            assertThat(read(MONTHS, use1904, fill).values()).containsOnly("2024-02");
            assertThat(read(DAYS, use1904, fill).values()).containsOnly("2024-02-29");
            Consumer<Cell> compact = cell -> {
                fill.accept(cell);
                cell.setCellValue(202605);
            };
            assertThat(read(MONTHS, use1904, compact).values()).containsOnly("2026-05");
            assertThat(read(DAYS, use1904, compact).values()).containsOnly("202605");
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026-02-29", "2026/4/31", "202613", "202600", "46346"})
    void invalidValuesRemainForRowValidation(String text) throws Exception {
        assertThat(read(MONTHS, false, cell -> cell.setCellValue(text)).values()).containsOnly(text);
        assertThat(read(DAYS, false, cell -> cell.setCellValue(text)).values()).containsOnly(text);
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026/05", "202605", "--", "2024/2/29", "2026-05-31"})
    void dayNeverInferred(String text) throws Exception {
        assertThat(read(DAYS, false, cell -> cell.setCellValue(text)).values())
                .containsOnly(text.equals("2024/2/29") ? "2024-02-29" : text);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void lastExcelDayIsStillAValidSerial(boolean use1904) throws Exception {
        assertThat(read(DAYS, use1904, c -> c.setCellValue(LocalDate.of(9999, 12, 31))).values())
                .containsOnly("9999-12-31");
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 0, 60, 202600, 202613, 20260531})
    void invalidNumbersCannotBecomeDates(int input) throws Exception {
        assertThat(read(MONTHS, false, c -> c.setCellValue(input)).values()).containsOnly(String.valueOf(input));
        assertThat(read(DAYS, false, c -> c.setCellValue(input)).values()).containsOnly(String.valueOf(input));
    }

    @ParameterizedTest
    @ValueSource(strings = {"合同编号", "条款编号", "业务号码/项目编号", "产品编码"})
    void identifiers(String field) throws Exception {
        var fields = List.of(field);
        assertThat(read(fields, false, c -> c.setCellValue(123456789012345L)))
                .containsEntry(field, "123456789012345");
        assertThat(read(fields, false, c -> c.setCellValue("0001234567890123456789")))
                .containsEntry(field, "0001234567890123456789");
    }

    @ParameterizedTest
    @ValueSource(strings = {"50", "50.1234", "100.0001", "-0.0001", "0.00001"})
    void progressDoesNotRoundToDisplayedPercent(String input) throws Exception {
        var fields = List.of("开发进度");
        var value = new java.math.BigDecimal(input);
        assertThat(read(fields, false, c -> c.setCellValue(value.doubleValue())))
                .containsEntry("开发进度", input);
        assertThat(read(fields, false, c -> {
            c.setCellValue(value.movePointLeft(2).doubleValue());
            var style = c.getSheet().getWorkbook().createCellStyle();
            style.setDataFormat((short) 9);
            c.setCellStyle(style);
        })).containsEntry("开发进度", input);
    }

    private Map<String, String> read(List<String> fields, boolean use1904, Consumer<Cell> fill) throws Exception {
        try (var book = new XSSFWorkbook(); var out = new ByteArrayOutputStream()) {
            book.getCTWorkbook().getWorkbookPr().setDate1904(use1904);
            var sheet = book.createSheet("data");
            var header = sheet.createRow(0);
            var row = sheet.createRow(1);
            var mapping = new LinkedHashMap<String, String>();
            for (var field : fields) {
                int index = mapping.size();
                mapping.put(field, "source" + index);
                header.createCell(index).setCellValue(mapping.get(field));
                fill.accept(row.createCell(index));
            }
            book.write(out);
            return ExcelWorkbook.read(out.toByteArray(), "data", 1, mapping, fields).getFirst().cells();
        }
    }
}
