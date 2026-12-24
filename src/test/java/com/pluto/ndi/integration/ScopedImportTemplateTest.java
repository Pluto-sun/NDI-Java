package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.production.controller.ProductionPlanController;
import com.pluto.ndi.production.domain.ProductionImport;
import com.pluto.ndi.production.service.*;
import com.pluto.ndi.revenue.domain.RevenueImport;
import com.pluto.ndi.revenue.service.RevenueService;
import com.pluto.ndi.revenue.util.*;
import com.pluto.ndi.shared.excel.*;
import com.pluto.ndi.shared.security.ActorPrincipal;
import org.apache.poi.ss.SpreadsheetVersion;
import org.apache.poi.ss.util.AreaReference;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.TestingAuthenticationToken;

import java.io.*;
import java.util.*;

class ScopedImportTemplateTest {
    private final ProvinceOption own = new ProvinceOption(UUID.randomUUID(), "吉林省");

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void production(boolean empty) throws Exception {
        var actor = UUID.randomUUID();
        var plans = mock(ProductionPlanService.class);
        var imports = mock(ProductionImportService.class);
        when(plans.importReference(actor)).thenReturn(new ProductionPlanService.Reference(
                empty ? List.of() : List.of(own, new ProvinceOption(UUID.randomUUID(), "海南省")),
                empty ? List.of() : List.of(new CityOption(UUID.randomUUID(), own.id(), "长春市")), true, empty));
        var controller = new ProductionPlanController(plans, imports, null, null);
        var bytes = controller.template(new TestingAuthenticationToken(new ActorPrincipal(actor), null)).getBody();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var formulas = validations(book);
            assertThat(formulas).containsOnlyKeys("C3:C1048576", "D3:D1048576");
            assertThat(options(book, formulas.get("C3:C1048576")))
                    .isEqualTo(empty ? List.of() : List.of("吉林省", "海南省"));
            assertThat(formulas.get("D3:D1048576")).isEqualTo(
                    "INDIRECT(IFERROR(VLOOKUP($C3,_ndi_mapping_2,2,FALSE),\"_ndi_options_1\"))");
            if (!empty) {
                assertThat(options(book, "_ndi_mapping_2")).containsExactly("吉林省", "_ndi_options_4", "海南省", "_ndi_options_5");
                assertThat(options(book, "_ndi_options_4")).containsExactly("长春市");
                assertThat(options(book, "_ndi_options_5")).isEmpty();
            }
            assertThat(guide(book)).contains("地市", "万元", "四位小数", "排产月份");
            checkHeaders(book, ProductionImport.templateFields(), ProductionImport.REQUIRED,
                    Set.of("地市"));
        }
        verify(imports).requireImport(actor);
        verify(plans).importReference(actor);
        verify(plans, never()).reference(actor);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void revenue(boolean empty) throws Exception {
        var reference = new RevenueService.Reference(empty ? List.of() : List.of(own), List.of(),
                RevenueFields.FIELDS, RevenueImport.REQUIRED, false, Map.of(), List.of(), false, false);
        var bytes = RevenueExcel.template(reference);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var formulas = validations(book);
            assertThat(formulas).containsOnlyKeys("C3:C1048576", "V3:V1048576", "AJ3:AJ1048576", "AK3:AK1048576");
            assertThat(options(book, formulas.get("C3:C1048576"))).isEqualTo(empty ? List.of() : List.of("吉林省"));
            assertThat(options(book, formulas.get("V3:V1048576"))).containsExactlyInAnyOrder("网络化", "数字化", "智能化");
            assertThat(options(book, formulas.get("AJ3:AJ1048576"))).containsExactly("实施中", "已交付", "已上线");
            assertThat(options(book, formulas.get("AK3:AK1048576")))
                    .isEqualTo(empty ? List.of("数科", "数智") : List.of("吉林省", "数科", "数智"));
            assertThat(guide(book)).contains("三化分类", "审签日期", "--", "元", "下拉").doesNotContain("请用文本保存");
            checkHeaders(book, RevenueImport.fields(), RevenueImport.REQUIRED,
                    Set.of("业务号码/项目编号", "合同编号", "地市/组织名称", "认定金额", "通报项目名称", "项目状态", "对应省分（集成）"));
        }
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void readNewAndLegacyColumnsByOriginalKey(boolean revenue) throws Exception {
        var fields = revenue ? RevenueImport.fields() : ProductionImport.fields();
        var labels = revenue ? fields : ProductionImport.templateFields();
        var current = revenue
                ? RevenueExcel.template(new RevenueService.Reference(List.of(own), List.of(),
                        RevenueFields.FIELDS, RevenueImport.REQUIRED, true, RevenueSourceOptions.FIXED_ORGANIZATIONS))
                : com.pluto.ndi.production.util.ProductionExcel.template(
                        new ProductionPlanService.Reference(List.of(own), List.of(), true, false));
        for (var bytes : List.of(current, ExcelWorkbook.template(labels),
                ExcelWorkbook.template(fields.stream().map(f -> "*" + f).toList()))) {
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes)); var out = new ByteArrayOutputStream()) {
                var sheet = book.getSheetAt(0);
                var row = sheet.createRow(1);
                for (int i = 0; i < fields.size(); i++) {
                    var cell = row.createCell(i);
                    assertThat(cell.getCellStyle().getDataFormatString()).isEqualTo("General");
                    cell.setCellValue("值" + i);
                }
                if (revenue) {
                    sheet.getRow(0).createCell(fields.size()).setCellValue(sheet.getRow(0).getCell(6).getStringCellValue());
                    row.createCell(fields.size()).setCellValue("第二项目");
                }
                book.write(out);
                var data = out.toByteArray();
                var inspection = revenue ? RevenueExcel.inspect("表.xlsx", data, fields)
                        : ExcelWorkbook.inspect("表.xlsx", data, fields);
                var keys = inspection.sheets().getFirst().headerCandidates().getFirst().headers();
                var mapping = new LinkedHashMap<String, String>();
                for (var key : keys) {
                    var title = ExcelHeader.title(key);
                    int index = fields.indexOf(title);
                    if (index < 0) index = labels.indexOf(title.replace("（万元）", ""));
                    assertThat(index).as(key).isNotNegative();
                    mapping.put(fields.get(index), key);
                }
                if (revenue) assertThat(mapping.get("项目名称")).endsWith("（AL列）");
                var rows = revenue ? RevenueExcel.read(data, "导入数据", 1, mapping, fields)
                        : ExcelWorkbook.read(data, "导入数据", 1, mapping, fields);
                for (int i = 0; i < fields.size(); i++)
                    assertThat(rows.getFirst().cells()).containsEntry(fields.get(i),
                            revenue && i == 6 ? "第二项目" : "值" + i);
            }
        }
    }

    private static void checkHeaders(XSSFWorkbook book, List<String> fields, List<String> required, Set<String> conditional) {
        var sheet = book.getSheetAt(0);
        assertThat(sheet.getRow(0).getPhysicalNumberOfCells()).isEqualTo(fields.size());
        var amounts = ProductionImport.AMOUNTS.stream().map(ProductionImport::fieldLabel).toList();
        for (int i = 0; i < fields.size(); i++) {
            var field = fields.get(i);
            var title = sheet.getRow(0).getCell(i).getStringCellValue();
            boolean amount = amounts.contains(field);
            var rule = required.contains(field) ? "必填" : (amount || conditional.contains(field)) ? "条件必填，.+" : "选填";
            var unit = amount ? "（万元）" : "";
            assertThat(title).matches(java.util.regex.Pattern.quote(field + unit) + "（" + rule + "，例：.+）");
            assertThat(sheet.getColumnWidth(i)).isEqualTo(ExcelHeader.width(title));
            assertThat(sheet.getRow(0).getCell(i).getCellStyle().getWrapText()).isTrue();
            var style = sheet.getColumnStyle(i);
            if (style != null) assertThat(style.getDataFormatString()).isEqualTo("General");
            for (var row : sheet) if (row.getRowNum() > 0 && row.getCell(i) != null)
                assertThat(row.getCell(i).getCellStyle().getDataFormatString()).isEqualTo("General");
        }
    }

    private static Map<String, String> validations(XSSFWorkbook book) {
        var result = new HashMap<String, String>();
        for (var validation : book.getSheetAt(0).getDataValidations())
            result.put(validation.getRegions().getCellRangeAddress(0).formatAsString(),
                    validation.getValidationConstraint().getFormula1());
        return result;
    }

    private static List<String> options(XSSFWorkbook book, String name) {
        assertThat(book.isSheetHidden(book.getSheetIndex("导入选项"))).isTrue();
        var range = new AreaReference(book.getName(name).getRefersToFormula(), SpreadsheetVersion.EXCEL2007);
        var values = new ArrayList<String>();
        for (var c : range.getAllReferencedCells()) {
            var row = book.getSheet(c.getSheetName()).getRow(c.getRow());
            if (row != null && row.getCell(c.getCol()) != null) values.add(row.getCell(c.getCol()).getStringCellValue());
        }
        return values;
    }

    private static String guide(XSSFWorkbook book) {
        var text = new StringBuilder();
        book.getSheet("填写说明").forEach(row -> text.append(row.getCell(0)));
        return text.toString();
    }
}
