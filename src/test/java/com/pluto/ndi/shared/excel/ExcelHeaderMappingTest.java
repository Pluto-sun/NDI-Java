package com.pluto.ndi.shared.excel;

import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ExcelHeaderMappingTest {
    @Test
    void dropdownsAndDuplicateMappingsUsePhysicalColumns() throws Exception {
        try (var book = new XSSFWorkbook(); var out = new ByteArrayOutputStream()) {
            var sheet = book.createSheet("数据");
            var note = "备注（选填，例：说明）";
            var titles = List.of(note, "*省分（必填，例：广东省）", "地市（选填，例：广州）", note);
            var header = sheet.createRow(0);
            for (int i = 0; i < titles.size(); i++) header.createCell(i).setCellValue(titles.get(i));
            sheet.createRow(1).createCell(3).setCellValue("末列");
            new ExcelDropdowns(book, sheet, titles).dependent("省分", "地市", Map.of("广东省", List.of("广州")));
            assertThat(sheet.getDataValidations().getLast().getValidationConstraint().getFormula1()).contains("$B");
            book.write(out);
            var bytes = out.toByteArray();
            var fields = List.of("备注", "说明");
            assertThatThrownBy(() -> ExcelWorkbook.read(bytes, "数据", 1, Map.of(), fields)).hasMessageContaining("重复表头");
            var keys = ExcelWorkbook.inspect("表.xlsx", bytes, fields, x -> true, true)
                    .sheets().getFirst().headerCandidates().getFirst().headers();
            assertThat(keys.get(3)).isEqualTo("备注（选填，例：说明）（D列）");
            var rows = ExcelWorkbook.read(bytes, "数据", 1, Map.of("备注", keys.get(3)), fields, (field, cell) -> null, true);
            assertThat(rows.getFirst().cells().get("备注")).isEqualTo("末列");
            assertThatThrownBy(() -> ExcelWorkbook.read(bytes, "数据", 1,
                    Map.of("备注", keys.get(3), "说明", keys.get(3)), fields, (field, cell) -> null, true))
                    .hasMessageContaining("重复使用");
        }
    }

    @Test
    void strictMappingRejectsDuplicateLogicalTitles() throws Exception {
        try (var book = new XSSFWorkbook(); var out = new ByteArrayOutputStream()) {
            var header = book.createSheet("表").createRow(0);
            header.createCell(0).setCellValue("备注");
            header.createCell(1).setCellValue("*备注（选填，例：说明）");
            book.write(out);
            assertThatThrownBy(() -> ExcelWorkbook.read(out.toByteArray(), "表", 1, Map.of(), List.of("备注")))
                    .hasMessageContaining("重复表头");
        }
    }

    @Test
    void savedRevenueKeysSurviveLiteralColumnSuffixes() throws Exception {
        try (var book = new XSSFWorkbook(); var out = new ByteArrayOutputStream()) {
            var sheet = book.createSheet("数据");
            var header = sheet.createRow(0);
            header.createCell(0).setCellValue("备注");
            header.createCell(1).setCellValue("备注");
            header.createCell(2).setCellValue("备注（A列）");
            sheet.createRow(1).createCell(2).setCellValue("原始列名");
            book.write(out);
            var bytes = out.toByteArray();
            var fields = List.of("备注");
            var keys = ExcelWorkbook.inspect("旧表.xlsx", bytes, fields, x -> true, true)
                    .sheets().getFirst().headerCandidates().getFirst().headers();
            assertThat(keys).containsExactly("备注（A列）（A列）", "备注（B列）", "备注（A列）");
            var rows = ExcelWorkbook.read(bytes, "数据", 1, Map.of("备注", "备注（A列）"),
                    fields, (field, cell) -> null, true);
            assertThat(rows.getFirst().cells().get("备注")).isEqualTo("原始列名");
        }
    }
}
