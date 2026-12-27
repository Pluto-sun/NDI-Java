package com.pluto.ndi.revenue.util;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.mock;

import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.revenue.domain.RevenueImport;

import com.pluto.ndi.revenue.service.RevenueService;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

class RevenueFieldsTest {
    private final RevenueFields fields = new RevenueFields(mock(OrganizationDirectory.class));

    private Map<String, String> source() {
        var result =
                new LinkedHashMap<>(
                        Map.of(
                                "月账期",
                                "202610",
                                "省份名称",
                                "--",
                                "地市/组织名称",
                                "具体组织名称",
                                "合同编号",
                                "HT001",
                                "条款编号",
                                "--",
                                "条款金额",
                                "100",
                                RevenueFields.SOURCE_AMOUNT,
                                "0"));
        result.put("三化分类", "数字化");
        result.put("产品名称", "验收产品");
        result.putIfAbsent("费用账期", "202610");
        result.putIfAbsent("业务号码/项目编号", "000042");
        result.put("自然客户名称", "验收自然客户");
        return result;
    }

    @Test
    void importGuideListsSevenFieldsAndExemptsNetwork() throws Exception {
        var reference = new RevenueService.Reference(java.util.List.of(), java.util.List.of(),
                RevenueFields.FIELDS, java.util.List.of(), true, Map.of());
        try (var book = new XSSFWorkbook(new java.io.ByteArrayInputStream(RevenueExcel.template(reference)))) {
            assertThat(book.getSheet("填写说明")).anySatisfy(row ->
                    assertThat(row.getCell(0).getStringCellValue())
                            .contains("网络化不参与重复校验", "产品编码＋产品名称七字段", "空字符串参与判重"));
        }
    }

    @Test
    void productNameCompletesTheKeyWithoutChangingRequiredFields() {
        var input = source();
        input.put("产品名称", "  Ab  中文  ");
        assertThat(fields.normalize(input).businessKey()).containsExactly(
                "2026-10", "HT001", "", "000042", "验收自然客户", "", "Ab  中文");
        for (String name : new String[]{null, "--", " N/A ", "n/a", "—", "  "}) {
            input.put("产品名称", name);
            assertThatThrownBy(() -> fields.normalize(input)).hasMessageContaining("产品名称");
            var historical = new RevenueFields.Source(input, null, null, false, "", "", null, null);
            assertThat(historical.businessKey().get(6)).isEmpty();
        }
    }

    @Test
    void allCategoriesRequireAtLeastOneNumber() {
        var input = source();
        input.put("三化分类", " 网络化 ");
        input.remove("合同编号");
        for (String blank : new String[] {"", " 　", "--", "N/A"}) {
            input.put("业务号码/项目编号", blank);
            assertThatThrownBy(() -> fields.normalize(input)).hasMessageContaining("至少填写一项");
            assertThatThrownBy(() -> fields.normalizeImport(input)).hasMessageContaining("至少填写一项");
        }
        input.put("业务号码/项目编号", "  00042　");
        assertThat(fields.normalize(input).fields()).containsEntry("业务号码/项目编号", "00042");
    }

    @Test
    void normalizesMissingAndPlaceholderClauseNumbersToEmpty() {
        var input = source();
        input.put("条款编号", "  --  ");
        var result = fields.normalize(input);
        assertThat(result.clauseNo()).isEmpty();
        assertThat(result.fields()).containsEntry("条款编号", "");
        assertThat(RevenueImport.REQUIRED)
                .containsExactlyInAnyOrder("费用账期", "省份名称", "产品名称", "三化分类");
        assertThat(RevenueImport.rules().stream().filter(r -> r.name().equals("条款编号")).findFirst())
                .isPresent();
        for (String blank : new String[] {"", "   "}) {
            input.put("条款编号", blank);
            assertThat(fields.normalize(input).clauseNo()).isEmpty();
        }
        input.remove("条款编号");
        assertThat(fields.normalize(input).clauseNo()).isEmpty();
    }

    @Test
    void keepsExistingPlaceholderRulesForOtherFields() {
        var input = source();
        input.put("项目名称", "--");
        assertThat(fields.normalize(input).fields()).containsEntry("项目名称", "");
        input.put("合同编号", "--");
        assertThat(fields.normalize(input).reference().fallback()).isTrue();
        for (var category : new String[] {"数字化", "智能化"}) {
            input.put("三化分类", category);
            assertThat(fields.normalizeImport(input).reference().candidate()).isEqualTo("000042");
        }
        input.put("三化分类", "网络化");
        for (var value : new String[] {"", "   ", "--", "—", "N/A"}) {
            input.put("合同编号", value);
            assertThat(fields.normalizeImport(input).contractNo()).isEmpty();
        }
        input.put("合同编号", "00042");
        assertThat(fields.normalizeImport(input).contractNo()).isEqualTo("00042");
        assertThat(RevenueImport.rules()).anySatisfy(rule -> {
            assertThat(rule.name()).isEqualTo("合同编号");
            assertThat(rule.requirement()).isEqualTo("CONDITIONAL");
        });
        var missingAmount = source();
        missingAmount.put("条款金额", "--");
        assertThat(fields.normalize(missingAmount).clauseAmount()).isNull();
    }

    @Test
    void requiredFieldsRejectMissingValuesAndSupportLegacyOrganizationAlias() {
        var input = source();
        assertThat(fields.normalize(input).fields()).containsEntry("省份名称", "具体组织")
                .containsEntry("费用账期", "2026-10");
        for (var field : RevenueFields.REQUIRED) {
            for (var blank : new String[] {"", "   ", "—", "N/A"}) {
                var missing = new LinkedHashMap<>(input);
                missing.put(field, blank);
                assertThatThrownBy(() -> fields.normalize(missing)).hasMessageContaining(field + "必填");
            }
        }
    }

    @Test
    void amountPreservesFifteenPlaces() {
        assertThat(RevenueFields.amount("12.123456789012345", "条款金额", true)).isEqualByComparingTo("12.123456789012345");
        assertThat(RevenueFields.importAmount("9999999999999999.999999999999999", "金额"))
                .isEqualByComparingTo("9999999999999999.999999999999999");
        assertThatThrownBy(() -> RevenueFields.importAmount("1.1234567890123456", "金额")).hasMessageContaining("15位小数");
    }

    @Test
    void importsWithoutRoundingAndPreservesOptionalSourceAmounts() {
        for (var field : new String[] {"条款金额", RevenueFields.SOURCE_AMOUNT, RevenueImport.AMOUNT}) {
            assertThat(RevenueFields.importAmount("1,012.345", field)).isEqualByComparingTo("1012.345");
            assertThat(RevenueFields.importAmount("-12.345", field)).isEqualByComparingTo("-12.345");
            assertThat(RevenueFields.importAmount("0.005", field)).isEqualByComparingTo("0.005");
            assertThat(RevenueFields.importAmount("-0.005", field)).isEqualByComparingTo("-0.005");
            assertThat(RevenueFields.importAmount("-0.0049", field)).isEqualByComparingTo("-0.0049");
            assertThatThrownBy(() -> RevenueFields.importAmount("1E-2147483647", field)).hasMessageContaining("15位小数");
            assertThatThrownBy(() -> RevenueFields.importAmount("-10000000000000000", field))
                    .hasMessageContaining("金额超出范围");
            assertThatThrownBy(() -> RevenueFields.importAmount("abc", field)).hasMessageContaining("须为有效金额");
        }
        for (var field : new String[] {"条款金额", RevenueFields.SOURCE_AMOUNT}) {
            var input = source();
            input.put(field, "");
            assertThat(fields.normalizeImport(input).fields()).containsEntry(field, "");
            input.put(field, "-12.345");
            assertThat(fields.normalizeImport(input).fields()).containsEntry(field, "-12.345");
            input.put(field, "1.1234567890123456");
            assertThatThrownBy(() -> fields.normalize(input)).hasMessageContaining("最多15位小数");
        }
        assertThatThrownBy(() -> RevenueFields.amount("-1", "条款金额", true)).hasMessageContaining("超出范围");
    }

    @Test
    void optionalIdentityFieldsKeepMissingWhitespaceAndPlaceholderAsEmpty() {
        var input = source();
        for (var value : new String[] {"", "   ", "--", "  --  ", "\t--\n"}) {
            for (var field : new String[] {"条款编号", "自然客户名称", "产品编码"})
                input.put(field, value);
            var result = fields.normalize(input);
            assertThat(result.clauseNo()).isEmpty();
            for (var field : new String[] {"条款编号", "自然客户名称", "产品编码"})
                assertThat(result.fields().get(field)).isEmpty();
        }
    }
}
