package com.pluto.ndi.shared.excel;

import com.pluto.ndi.shared.imports.ImportTemplateConfig;
import com.pluto.ndi.shared.imports.ImportTemplateFieldConfig;
import com.pluto.ndi.shared.imports.ImportTemplateKey;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class ExcelTemplateStylesTest {

    @Test
    void guidedTemplateWritesThreeColorHeadersNoteRowFreezeAndColorLegendAndSkipsNoteRowOnRead() throws Exception {
        var config = new ImportTemplateConfig(
                ImportTemplateKey.WANGWU,
                "万悟部署导入",
                "/capability/wangwu/import",
                1L,
                List.of(
                        new ImportTemplateFieldConfig("省分", "省分", ImportTemplateFieldRequirement.REQUIRED, true, true, "必填省分说明"),
                        new ImportTemplateFieldConfig("接口人", "接口人", ImportTemplateFieldRequirement.CONDITIONAL, true, false, "条件必填说明"),
                        new ImportTemplateFieldConfig("部署版本", "部署版本", ImportTemplateFieldRequirement.OPTIONAL, false, false, "被隐藏"),
                        new ImportTemplateFieldConfig("版本更新日期", "版本更新日期", ImportTemplateFieldRequirement.OPTIONAL, true, false, "选填日期说明")));
        var columns = ExcelTemplateStyles.resolveColumns(
                List.of("接口人", "省分", "部署版本", "版本更新日期"),
                config,
                field -> switch (field) {
                    case "省分" -> ExcelHeader.required(field, "广东省");
                    case "接口人" -> ExcelHeader.conditional(field, "按需填写", "张明");
                    default -> ExcelHeader.optional(field, "2026-05-15");
                });

        byte[] templateBytes = ExcelWorkbook.guidedTemplate(
                columns,
                Set.of(),
                List.of("测试填写说明"),
                dropdowns -> {
                    dropdowns.list("省分", List.of("广东省"));
                    dropdowns.list("部署版本", List.of("V1")); // 隐藏字段不崩溃
                });

        try (var wb = new XSSFWorkbook(new ByteArrayInputStream(templateBytes));
             var out = new ByteArrayOutputStream()) {
            var sheet = wb.getSheet("导入数据");
            assertThat((int) sheet.getRow(0).getLastCellNum()).isEqualTo(3);
            assertThat(ExcelHeader.title(sheet.getRow(0).getCell(0).getStringCellValue())).isEqualTo("省分");
            assertThat(ExcelHeader.title(sheet.getRow(0).getCell(1).getStringCellValue())).isEqualTo("接口人");
            assertThat(ExcelHeader.title(sheet.getRow(0).getCell(2).getStringCellValue())).isEqualTo("版本更新日期");

            // 三色表头填充色验证
            assertThat(sheet.getRow(0).getCell(0).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("FFF1F0");
            assertThat(sheet.getRow(0).getCell(1).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("FFF7E6");
            assertThat(sheet.getRow(0).getCell(2).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("F0F5FF");

            // 第 2 行说明行及冻结行验证
            assertThat(sheet.getRow(1).getCell(0).getStringCellValue()).isEqualTo("【填写说明】必填省分说明");
            assertThat(sheet.getRow(1).getCell(1).getStringCellValue()).isEqualTo("条件必填说明");
            assertThat(sheet.getRow(1).getCell(2).getStringCellValue()).isEqualTo("选填日期说明");
            assertThat(ExcelTemplateStyles.isNoteRow(sheet.getRow(1))).isTrue();
            assertThat(sheet.getPaneInformation().getHorizontalSplitPosition()).isEqualTo((short) 2);

            // 色标图例验证
            var guide = wb.getSheet("填写说明");
            var guideText = new StringBuilder();
            guide.forEach(r -> guideText.append(r.getCell(0).getStringCellValue()).append('\n'));
            assertThat(guideText.toString()).contains("【色标图例】必填", "【色标图例】条件必填", "【色标图例】选填");

            // 第 3 行写业务数据，保留第 2 行说明行，解析器应自动跳过第 2 行
            var dataRow = sheet.createRow(2);
            dataRow.createCell(0).setCellValue("广东省");
            dataRow.createCell(1).setCellValue("张明");
            dataRow.createCell(2).setCellValue("2026-05-15");
            wb.write(out);

            var dataBytes = out.toByteArray();
            var fields = List.of("省分", "接口人", "版本更新日期");
            var inspection = ExcelWorkbook.inspect("模板.xlsx", dataBytes, fields);
            assertThat(inspection.sheets().getFirst().headerCandidates()).hasSize(2); // row 1 header + row 3 data, row 2 skipped
            assertThat(inspection.sheets().getFirst().headerCandidates().getFirst().rowNo()).isEqualTo(1);

            var mapping = new LinkedHashMap<String, String>();
            for (var h : inspection.sheets().getFirst().headerCandidates().getFirst().headers()) {
                mapping.put(ExcelHeader.title(h), h);
            }
            var lines = ExcelWorkbook.read(dataBytes, "导入数据", 1, mapping, fields);
            assertThat(lines).hasSize(1);
            assertThat(lines.getFirst().number()).isEqualTo(3);
            assertThat(lines.getFirst().cells()).containsEntry("省分", "广东省").containsEntry("接口人", "张明");
        }
    }

    @Test
    void legacyTemplateWithoutNoteRowStillReadsFromRowTwo() throws Exception {
        byte[] legacy = ExcelWorkbook.template(List.of("省分", "接口人"));
        try (var wb = new XSSFWorkbook(new ByteArrayInputStream(legacy));
             var out = new ByteArrayOutputStream()) {
            var sheet = wb.getSheet("导入数据");
            var dataRow = sheet.createRow(1);
            dataRow.createCell(0).setCellValue("浙江省");
            dataRow.createCell(1).setCellValue("李四");
            wb.write(out);

            var fields = List.of("省分", "接口人");
            var mapping = new LinkedHashMap<String, String>();
            mapping.put("省分", "省分");
            mapping.put("接口人", "接口人");
            var lines = ExcelWorkbook.read(out.toByteArray(), "导入数据", 1, mapping, fields);
            assertThat(lines).hasSize(1);
            assertThat(lines.getFirst().number()).isEqualTo(2);
            assertThat(lines.getFirst().cells()).containsEntry("省分", "浙江省").containsEntry("接口人", "李四");
        }
    }
}
