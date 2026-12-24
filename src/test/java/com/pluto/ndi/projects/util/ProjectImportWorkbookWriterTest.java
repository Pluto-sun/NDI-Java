package com.pluto.ndi.projects.util;

import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.projects.controller.HistoricalSnapshotImportController;
import com.pluto.ndi.projects.service.HistoricalSnapshotImport;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.organization.service.CityOption;
import com.pluto.ndi.organization.service.ProvinceOption;
import com.pluto.ndi.projects.service.ProjectReferenceData;
import org.apache.poi.ss.usermodel.DataValidation;
import org.apache.poi.ss.usermodel.DataValidationConstraint;
import org.apache.poi.ss.util.AreaReference;
import org.apache.poi.ss.SpreadsheetVersion;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class ProjectImportWorkbookWriterTest {
    private final UUID guangdong = UUID.randomUUID();
    private final UUID zhejiang = UUID.randomUUID();
    private final UUID beijing = UUID.randomUUID();
    private final List<String> industries = IntStream.rangeClosed(1, 41)
            .mapToObj(index -> "系统行业分类第" + index + "项").toList();

    private byte[] template() {
        return template(industries);
    }

    private byte[] template(List<String> industries) {
        var reference = new ProjectReferenceData(
                List.of(new ProvinceOption(guangdong, "广东省"), new ProvinceOption(zhejiang, "浙江省"),
                        new ProvinceOption(beijing, "北京市", true)),
                List.of(new CityOption(UUID.randomUUID(), guangdong, "广州市"),
                        new CityOption(UUID.randomUUID(), guangdong, "深圳市"),
                        new CityOption(UUID.randomUUID(), zhejiang, "杭州市"),
                        new CityOption(UUID.randomUUID(), beijing, "北京市", true),
                        new CityOption(UUID.randomUUID(), beijing, "昌平")),
                industries.stream().map(name -> new ProjectReferenceData.CodeLabel(name, name)).toList(),
                List.of(), List.of(new ProjectReferenceData.CodeLabel("SOLUTION_EXCHANGE", "方案交流"),
                        new ProjectReferenceData.CodeLabel("TERMINATED", "已终止")), List.of());
        return new ProjectImportWorkbookWriter(new ObjectMapper()).template(reference);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"new", "plain", "star"})
    void roundTripsEveryProjectColumn(String version) throws Exception {
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(template()));
             var output = new java.io.ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            var fields = ProjectExcelReader.mappableHeaders();
            var row = sheet.createRow(1);
            for (int i = 0; i < fields.size(); i++) {
                var header = sheet.getRow(0).getCell(i);
                String title = header.getStringCellValue();
                assertThat(ExcelHeader.title(title)).isEqualTo(fields.get(i));
                String requirement = switch (fields.get(i)) {
                    case "省分", "项目名称", "项目负责人", "客户需求", "项目阶段", "项目总金额（万）" -> "必填";
                    case "地市" -> "条件必填，.+";
                    default -> fields.get(i).endsWith("预计金额（万）") ? "条件必填，.+至少.+一项" : "选填";
                };
                assertThat(title).matches(".+（" + requirement + "，例：.+）");
                assertThat(header.getCellStyle().getWrapText()).isTrue();
                assertThat(sheet.getColumnWidth(i)).isGreaterThanOrEqualTo(title.length() * 256);
                assertThat(row.createCell(i).getCellStyle().getDataFormatString()).isEqualTo("General");
                row.getCell(i).setCellValue("值" + i);
                if (!version.equals("new")) header.setCellValue((version.equals("star") ? "*" : "") + fields.get(i));
            }
            if (version.equals("new")) {
                assertThat(sheet.getRow(0).getCell(0).getStringCellValue()).isEqualTo("省分（必填，例：广东省）");
                assertThat(sheet.getRow(0).getCell(fields.indexOf("行业版产品")).getStringCellValue())
                        .contains("选填", "能源版");
            }
            assertThat(fields).doesNotContain("是否共创标杆", "合同编号", "签约金额（万）");
            assertThat(options(book, "行业版产品")).containsExactly("能源版", "化工版", "电子版", "轻工版", "矿山版", "汽车版", "装备版", "钢铁版", "其他");
            assertThat(options(book, "协作省份")).containsExactly("广东省", "浙江省", "北京市");
            assertThat(java.util.stream.StreamSupport.stream(book.getSheet("填写说明").spliterator(), false)
                    .map(line -> line.getCell(0).getStringCellValue())).anyMatch(note -> note.contains("行业版产品"));
            book.write(output);
            var cells = new ProjectExcelReader().read(output.toByteArray()).getFirst().cells();
            for (int i = 0; i < fields.size(); i++) assertThat(cells.get(fields.get(i))).isEqualTo("值" + i);
        }
    }

    @Test
    void writesNativeDropdownsAcrossAllThousandRowsWithLongDictionaryOptions() throws Exception {
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(template()))) {
            var sheet = book.getSheet("导入数据");
            assertThat(sheet.getDataValidations()).hasSize(7);
            assertThat(book.isSheetHidden(book.getSheetIndex("导入选项"))).isTrue();
            for (var validation : sheet.getDataValidations()) {
                assertThat(validation.getValidationConstraint().getValidationType())
                        .isEqualTo(DataValidationConstraint.ValidationType.LIST);
                assertThat(validation.getErrorStyle()).isEqualTo(DataValidation.ErrorStyle.STOP);
                assertThat(validation.getShowErrorBox()).isTrue();
                assertThat(validation.getShowPromptBox()).isTrue();
                assertThat(validation.getSuppressDropDownArrow()).isTrue();
                var area = validation.getRegions().getCellRangeAddresses()[0];
                assertThat(area.getFirstRow()).isEqualTo(2);
                assertThat(area.getLastRow()).isEqualTo(org.apache.poi.ss.SpreadsheetVersion.EXCEL2007.getLastRowIndex());
            }
            for (var rule : sheet.getCTWorksheet().getDataValidations().getDataValidationArray())
                assertThat(rule.getShowDropDown()).isFalse();
            assertThat(options(book, "客户所属行业")).containsExactlyElementsOf(industries);
            assertThat(options(book, "项目阶段")).containsExactly("方案交流", "招投标", "已终止");
            assertThat(options(book, "签约主体")).containsExactly("省分签约", "数科签约");
            assertThat(sheet.getPhysicalNumberOfRows()).isEqualTo(2);
        }
    }

    @Test
    void cityDropdownRecalculatesFromTheSameRowsProvinceAndHandlesUnselectedProvince() throws Exception {
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(template()))) {
            var sheet = book.getSheet("导入数据");
            var formula = sheet.getDataValidations().stream()
                    .filter(value -> value.getRegions().getCellRangeAddresses()[0].getFirstColumn() == com.pluto.ndi.projects.util.ProjectExcelReader.mappableHeaders().indexOf("地市"))
                    .findFirst().orElseThrow().getValidationConstraint().getFormula1();
            assertThat(formula).contains("$A3").doesNotContain("$A$3");
            var row = sheet.createRow(2);
            var province = row.createCell(0);
            var count = row.createCell(25);
            var first = row.createCell(26);
            count.setCellFormula("COUNTA(" + formula + ")");
            first.setCellFormula("INDEX(" + formula + ",1)");
            var evaluator = book.getCreationHelper().createFormulaEvaluator();
            province.setCellValue("广东省");
            assertThat(evaluator.evaluate(count).getNumberValue()).isEqualTo(2);
            assertThat(evaluator.evaluate(first).getStringValue()).isEqualTo("广州市");
            province.setCellValue("浙江省");
            evaluator.clearAllCachedResultValues();
            assertThat(evaluator.evaluate(count).getNumberValue()).isEqualTo(1);
            assertThat(evaluator.evaluate(first).getStringValue()).isEqualTo("杭州市");
            province.setCellValue("北京市");
            evaluator.clearAllCachedResultValues();
            assertThat(evaluator.evaluate(count).getNumberValue()).isEqualTo(1);
            assertThat(evaluator.evaluate(first).getStringValue()).isEqualTo("昌平");
            province.setCellValue("未启用省份");
            evaluator.clearAllCachedResultValues();
            assertThat(evaluator.evaluate(count).getNumberValue()).isZero();
            province.setBlank();
            evaluator.clearAllCachedResultValues();
            assertThat(evaluator.evaluate(count).getNumberValue()).isZero();
        }
    }

    @Test
    void hiddenDictionariesAreNotOfferedAsImportDataSheets() throws Exception {
        var bytes = template();
        var reader = new ProjectExcelReader();
        assertThat(reader.inspect(bytes, "模板.xlsx").sheets())
                .extracting(ProjectExcelReader.SheetInspection::name)
                .containsExactly("导入数据", "填写说明");
        assertThat(reader.read(bytes)).isEmpty();
    }

    @Test
    void exportsOnlySelectedOriginalRowsWithUnmappedValuesAndNumberFormats() throws Exception {
        try (var source = new XSSFWorkbook(); var bytes = new java.io.ByteArrayOutputStream()) {
            var sheet = source.createSheet("源表");
            sheet.createRow(0).createCell(0).setCellValue("表标题");
            var headers = sheet.createRow(1);
            headers.createCell(0).setCellValue("自定义项目标题");
            headers.createCell(2).setCellValue("未映射编号");
            headers.createCell(3).setCellValue("失败原因");
            headers.createCell(4).setCellValue("预检失败原因");
            headers.createCell(5).setCellValue("原日期");
            sheet.createRow(2).createCell(0).setCellValue("通过的项目");
            var failed = sheet.createRow(4);
            failed.createCell(0).setCellValue("  原始名称  ");
            var code = failed.createCell(2);
            code.setCellValue(7);
            var format = source.createCellStyle();
            format.setDataFormat(source.createDataFormat().getFormat("0000"));
            code.setCellStyle(format);
            failed.createCell(3).setCellValue("用户列");
            failed.createCell(4).setCellValue("另一用户列");
            var date = failed.createCell(5);
            date.setCellValue(java.time.LocalDate.of(2026, 9, 7));
            var dateStyle = source.createCellStyle();
            dateStyle.setDataFormat(source.createDataFormat().getFormat("yyyy/mm/dd"));
            date.setCellStyle(dateStyle);
            failed.createCell(6).setCellValue("超出表头的原值");
            source.write(bytes);

            var exported = new ProjectImportWorkbookWriter(new ObjectMapper())
                    .originalRows(bytes.toByteArray(), "源表", 2,
                            java.util.Map.of(5, List.of("=需按文本保存", "日期无效", "日期无效")));
            try (var result = new XSSFWorkbook(new ByteArrayInputStream(exported))) {
                var output = result.getSheet("源表");
                assertThat(output.getPhysicalNumberOfRows()).isEqualTo(2);
                assertThat(output.getRow(0).getCell(0).getStringCellValue()).isEqualTo("自定义项目标题");
                assertThat(output.getRow(0).getCell(2).getStringCellValue()).isEqualTo("未映射编号");
                assertThat(output.getRow(1).getCell(0).getStringCellValue()).isEqualTo("  原始名称  ");
                var formatter = new org.apache.poi.ss.usermodel.DataFormatter();
                assertThat(formatter.formatCellValue(output.getRow(1).getCell(2))).isEqualTo("0007");
                assertThat(output.getRow(1).getCell(3).getStringCellValue()).isEqualTo("用户列");
                assertThat(output.getRow(1).getCell(4).getStringCellValue()).isEqualTo("另一用户列");
                assertThat(formatter.formatCellValue(output.getRow(1).getCell(5))).isEqualTo("2026/09/07");
                assertThat(output.getRow(1).getCell(6).getStringCellValue()).isEqualTo("超出表头的原值");
                assertThat(output.getRow(0).getCell(7).getStringCellValue()).isEqualTo("预检失败原因（2）");
                var reason = output.getRow(1).getCell(7);
                assertThat(reason.getCellType()).isEqualTo(org.apache.poi.ss.usermodel.CellType.STRING);
                assertThat(reason.getStringCellValue()).isEqualTo("=需按文本保存；日期无效");
                assertThat(reason.getCellStyle().getWrapText()).isTrue();
            }
        }
    }

    private final List<String> enabled = List.of("能源", "化工", "电子", "轻工", "矿山", "汽车", "装备", "钢铁", "其他");
    private final UUID actor = UUID.randomUUID();
    private final IdentityDirectory identities = mock(IdentityDirectory.class);
    private final OrganizationDirectory organizations = mock(OrganizationDirectory.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);

    private HistoricalSnapshotImport history() {
        when(organizations.findEnabledProvinces()).thenReturn(List.of(new ProvinceOption(guangdong, "广东省")));
        when(organizations.findEnabledCities()).thenReturn(List.of(new CityOption(UUID.randomUUID(), guangdong, "广州市")));
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<String>>any()))
                .thenAnswer(call -> call.getArgument(0, String.class).contains("WHERE enabled = TRUE")
                        ? enabled : List.of("停用行业"));
        return new HistoricalSnapshotImport(null, jdbc, null, new ObjectMapper(),
                java.time.Clock.fixed(java.time.Instant.parse("2026-06-01T00:00:00Z"), java.time.ZoneOffset.UTC),
                null, organizations, identities, null, null);
    }

    @Test
    void historyDownloadRechecksAdministratorAndBindsOnlyEnabledOptions() throws Exception {
        var imports = history();
        var controller = new HistoricalSnapshotImportController(imports, null);
        var auth = new UsernamePasswordAuthenticationToken(new ActorPrincipal(actor), null);
        when(identities.findProjectUser(actor))
                .thenReturn(java.util.Optional.of(new ProjectUser(actor, "管理员", null, null, List.of("SYSTEM_ADMIN"))))
                .thenReturn(java.util.Optional.of(new ProjectUser(actor, "填报人", guangdong, null, List.of("CITY_REPORTER"))));
        var bytes = controller.template(auth).getBody();
        try (var project = new XSSFWorkbook(new ByteArrayInputStream(template(enabled)))) {
            assertThat(options(project, "客户所属行业")).containsExactlyElementsOf(enabled);
            assertThat(options(project, "省分")).containsExactly("广东省", "浙江省", "北京市");
        }
        assertThatThrownBy(() -> controller.template(auth)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> imports.upload(actor, "历史.xlsx", bytes, null, null)).isInstanceOf(BusinessException.class);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var sheet = book.getSheetAt(0);
            assertThat(options(book, "月末客户所属行业")).containsExactlyElementsOf(enabled);
            assertThat(options(book, "月末阶段")).containsExactly("方案交流", "招投标", "签约", "待计收", "已终止");
            assertThat(options(book, "月末归属省分")).containsExactly("广东省");
            assertThat(book.isSheetHidden(book.getSheetIndex("导入选项"))).isTrue();
            assertThat(sheet.getDataValidations()).hasSize(4).allSatisfy(rule -> {
                var area = rule.getRegions().getCellRangeAddresses()[0];
                assertThat(area.getFirstRow()).isEqualTo(2);
                assertThat(area.getLastRow()).isEqualTo(SpreadsheetVersion.EXCEL2007.getLastRowIndex());
            });
            var city = sheet.getDataValidations().stream()
                    .filter(rule -> rule.getRegions().getCellRangeAddresses()[0].getFirstColumn() == 3)
                    .findFirst().orElseThrow().getValidationConstraint().getFormula1();
            assertThat(city).contains("$C3").doesNotContain("$C$3");
            var row = sheet.createRow(2);
            row.createCell(2).setCellValue("广东省");
            var formula = row.createCell(12);
            formula.setCellFormula("INDEX(" + city + ",1)");
            assertThat(book.getCreationHelper().createFormulaEvaluator().evaluate(formula).getStringValue())
                    .isEqualTo("广州市");
            assertThat(java.util.stream.StreamSupport.stream(book.getSheet("填写说明").spliterator(), false)
                    .map(line -> line.getCell(0).getStringCellValue())).anyMatch(note -> note.contains("已结束"));
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"new", "plain", "star"})
    void historyMapsOriginalColumnKeysAndNormalizesClosedMonth(String version) throws Exception {
        var imports = history();
        var fields = imports.fields();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(imports.template()));
             var output = new java.io.ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            var row = sheet.createRow(1);
            var values = List.of("202605", "待计收", "广东省", "广州市", "100", "25", "25", "25", "25", "装备");
            for (int i = 0; i < fields.size(); i++) {
                var header = sheet.getRow(0).getCell(i);
                String title = header.getStringCellValue();
                assertThat(title).isEqualTo(fields.get(i) + (i == 9 ? "（选填，例：" : "（必填，例：")
                        + (i == 0 ? "2026-05" : values.get(i)) + "）");
                assertThat(header.getCellStyle().getWrapText()).isTrue();
                assertThat(sheet.getColumnWidth(i)).isGreaterThanOrEqualTo(title.length() * 256);
                assertThat(row.createCell(i).getCellStyle().getDataFormatString()).isEqualTo("General");
                row.getCell(i).setCellValue(values.get(i));
                if (!version.equals("new")) header.setCellValue((version.equals("star") ? "*" : "") + fields.get(i));
            }
            book.write(output);
            var bytes = output.toByteArray();
            var headers = ExcelWorkbook.inspect("历史.xlsx", bytes, fields).sheets().getFirst()
                    .headerCandidates().getFirst().headers();
            var mapping = headers.stream().collect(java.util.stream.Collectors.toMap(ExcelHeader::title, key -> key));
            assertThat(mapping.keySet()).containsExactlyInAnyOrderElementsOf(fields);
            var cells = ExcelWorkbook.read(bytes, "导入数据", 1, mapping, fields).getFirst().cells();
            assertThat(cells.get("快照月份")).isEqualTo("2026-05");
            for (int i = 1; i < fields.size(); i++) assertThat(cells.get(fields.get(i))).isEqualTo(values.get(i));
        }
    }

    private List<String> options(XSSFWorkbook book, String field) {
        int column = java.util.stream.StreamSupport.stream(book.getSheetAt(0).getRow(0).spliterator(), false)
                .filter(cell -> ExcelHeader.title(cell.getStringCellValue()).equals(field))
                .findFirst().orElseThrow().getColumnIndex();
        var validation = book.getSheet("导入数据").getDataValidations().stream()
                .filter(value -> value.getRegions().getCellRangeAddresses()[0].getFirstColumn() == column)
                .findFirst().orElseThrow();
        var range = new AreaReference(book.getName(validation.getValidationConstraint().getFormula1())
                .getRefersToFormula(), SpreadsheetVersion.EXCEL2007);
        return java.util.Arrays.stream(range.getAllReferencedCells())
                .map(cell -> book.getSheet(cell.getSheetName()).getRow(cell.getRow())
                        .getCell(cell.getCol()).getStringCellValue()).toList();
    }
}
