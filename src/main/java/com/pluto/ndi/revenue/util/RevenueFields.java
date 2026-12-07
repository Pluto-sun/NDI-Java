package com.pluto.ndi.revenue.util;

import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.revenue.domain.*;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.stereotype.Component;

import java.math.*;
import java.time.*;
import java.time.format.DateTimeParseException;
import java.util.*;

/** 模板、映射与手动创建共用来源字段，金额不进行税额换算。 */
@Component
public class RevenueFields {
    public static final List<String> FIELDS =
            List.of(
                    "月账期",
                    "费用账期",
                    "省份名称",
                    "地市/组织名称",
                    "系统分类",
                    "业务号码/项目编号",
                    "项目名称",
                    "产品线",
                    "产品线名称",
                    "项目经理ID",
                    "项目经理",
                    "合同编号",
                    "条款编号",
                    "合同名称",
                    "审签日期",
                    "条款金额",
                    "客户名称",
                    "自然客户id",
                    "自然客户名称",
                    "产品编码",
                    "产品名称",
                    "三化分类",
                    "一级行业编码",
                    "一级行业名称",
                    "二级行业编码",
                    "二级行业名称",
                    "三级行业编码",
                    "三级行业名称",
                    "四级行业编码",
                    "四级行业名称",
                    "是否工业",
                    "税率",
                    "产品本月计收不含税额/标品含税收入");
    public static final String SOURCE_AMOUNT = "产品本月计收不含税额/标品含税收入";
    public static final Set<String> REQUIRED = Set.of("费用账期", "省份名称", "产品名称", "三化分类");
    private final OrganizationDirectory organizations;

    public RevenueFields(OrganizationDirectory organizations) {
        this.organizations = organizations;
    }

    public record Source(
            Map<String, String> fields,
            String month,
            UUID provinceId,
            boolean organization,
            String contractNo,
            String clauseNo,
            BigDecimal clauseAmount,
            BigDecimal sourceAmount) {
        public List<String> businessKey() {
            return List.of(fields.getOrDefault("费用账期", ""), contractNo, clauseNo,
                    fields.getOrDefault("业务号码/项目编号", ""),
                    fields.getOrDefault("自然客户名称", ""),
                    fields.getOrDefault("产品编码", ""));
        }
    }

    public Source normalize(Map<String, String> input) {
        return normalize(input, false);
    }

    public Source normalizeImport(Map<String, String> input) {
        return normalize(input, true);
    }

    private Source normalize(Map<String, String> input, boolean importing) {
        if (input == null || !FIELDS.containsAll(input.keySet()))
            throw invalid("来源字段无效，不允许创建时写入认定字段");
        var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
        var values = new LinkedHashMap<String, String>();
        for (var field : FIELDS) {
            var value = Objects.toString(input.get(field), "").strip();
            if (value.length() > 2000) errors.add(field, "不得超过2000字");
            values.put(field, missingRequired(field, value) ? "" : value);
        }
        String province = values.get("省份名称");
        String cityField = "地市/组织名称";
        var fixedOrganization = RevenueSourceOptions.FIXED_ORGANIZATIONS.get(province);
        boolean organization = Set.of("--", "具体组织").contains(province) || fixedOrganization != null;
        if (fixedOrganization != null && values.get(cityField).isBlank()) values.put(cityField, fixedOrganization);
        for (var field : FIELDS)
            if (REQUIRED.contains(field) && values.get(field).isBlank()) errors.add(field, "必填");
        var category = values.get(Revenue.CATEGORY_FIELD);
        if (!category.isBlank() && !Revenue.CATEGORIES.contains(category)) errors.add("三化分类", "须为网络化、数字化或智能化");
        if (Revenue.REVIEWED_CATEGORIES.contains(category) && values.get("合同编号").isBlank()) errors.add("合同编号", "必填");
        String month = values.get("月账期").isBlank() ? null : errors.get("月账期", () -> month(values.get("月账期")));
        if (month != null) values.put("月账期", month);
        if (!values.get("费用账期").isBlank()) {
            var fee = errors.get("费用账期", () -> month(values.get("费用账期")));
            if (fee != null) values.put("费用账期", fee);
        }
        UUID provinceId = null;
        if (organization) {
            if (fixedOrganization != null) {
                if (!values.get(cityField).equals(fixedOrganization)) errors.add(cityField, province + "仅允许选择" + fixedOrganization);
                values.put(cityField, fixedOrganization);
            } else {
                values.put("省份名称", "具体组织");
                if (values.get(cityField).isBlank()) errors.add(cityField, "具体组织须填写组织全称");
            }
        } else if (!province.isBlank()) {
            var found = organizations.findEnabledProvinceByName(province);
            if (found.isEmpty()) errors.add("省份名称", "未匹配启用的标准省份");
            else {
                provinceId = found.get().id();
                values.put("省份名称", found.get().name());
                var city = values.get(cityField);
                if (!city.isBlank()) organizations.findEnabledCityName(provinceId, city).ifPresent(name -> values.put(cityField, name));
            }
        }
        for (var field : List.of("合同编号", "条款编号"))
            if (values.get(field).length() > 200) errors.add(field, "不得超过200字");
        var clauseNo = errors.get("条款编号", () -> RevenueSourceNormalizer.clauseNumber(values.get("条款编号")));
        if (clauseNo != null) values.put("条款编号", clauseNo);
        var clause = optionalAmount(values, "条款金额", importing, true, errors);
        var source = optionalAmount(values, SOURCE_AMOUNT, importing, false, errors);
        var date = errors.get("审签日期", () -> RevenueSourceNormalizer.signatureDate(values.get("审签日期")));
        if (date != null) values.put("审签日期", date);
        errors.throwIfAny(RevenueFields::invalid);
        return new Source(Collections.unmodifiableMap(values), month, provinceId, organization,
                values.get("合同编号"), values.get("条款编号"), clause, source);
    }

    private BigDecimal optionalAmount(Map<String, String> values, String field, boolean importing,
            boolean nonnegative, com.pluto.ndi.shared.imports.ValidationErrors errors) {
        if (values.get(field).isBlank()) return null;
        var value = errors.get(field, () -> importing ? importAmount(values.get(field), field) : amount(values.get(field), field, nonnegative));
        if (value != null) values.put(field, value.toPlainString());
        return value;
    }

    private static boolean missingRequired(String field, String value) {
        if (field.equals("省份名称") && value.equals("--")) return false;
        return value.isBlank() || value.matches("[-–—－]+") || value.equalsIgnoreCase("N/A");
    }

    public Revenue.Recognition recognition(Revenue.Recognition value) {
        if (value == null || value.amount() == null) throw invalid("认定金额必填");
        var amount = amount(value.amount().toString(), "认定金额", false);
        if (amount.signum() <= 0) throw invalid("认定金额须大于零");
        return recognition(value, amount, false);
    }

    public Revenue.Recognition importRecognition(Revenue.Recognition value, boolean allowEmptyName) {
        return recognition(value, value.amount(), allowEmptyName);
    }

    private Revenue.Recognition recognition(
            Revenue.Recognition value, BigDecimal amount, boolean allowEmptyName) {
        String name = Objects.toString(value.reportedProjectName(), "").strip();
        if (!allowEmptyName && name.isEmpty()) throw invalid("通报项目名称必填");
        if (name.length() > 300) throw invalid("通报项目名称不能超过300字");
        String status = Objects.toString(value.projectStatus(), "").strip();
        if (!status.isBlank() && !Revenue.PROJECT_STATUSES.contains(status))
            throw invalid("项目状态须为实施中、已交付或已上线");
        String organization = Objects.toString(value.integratedOrganization(), "").strip();
        if (!organization.isEmpty() && (!Revenue.INTEGRATED_ORGANIZATIONS.contains(organization)
                || value.integratedProvinceId() != null))
            throw invalid("对应省分（集成）须选择一个启用的省份、数科或数智");
        if (value.integratedProvinceId() != null
                && organizations.findEnabledProvinces().stream()
                        .noneMatch(p -> p.id().equals(value.integratedProvinceId())))
            throw invalid("对应省分（集成）未启用");
        return new Revenue.Recognition(amount, name, status, value.integratedProvinceId(),
                organization.isEmpty() ? null : organization);
    }

    public static String month(String value) {
        if (value.matches("\\d{6}")) value = value.substring(0, 4) + "-" + value.substring(4);
        try {
            var month = YearMonth.parse(value);
            if (month.getYear() < 1900 || month.getYear() > 9999) throw invalid("账期年份无效");
            return month.toString();
        } catch (DateTimeParseException e) {
            throw invalid("账期须为有效YYYYMM或YYYY-MM月份");
        }
    }

    private static final BigDecimal AMOUNT_LIMIT = new BigDecimal("10000000000000000");
    private static final BigDecimal HALF_CENT = new BigDecimal("0.005");

    public static BigDecimal amount(String raw, String field, boolean nonnegative) {
        return amount(raw, field, nonnegative, RoundingMode.UNNECESSARY);
    }

    public static BigDecimal importAmount(String raw, String field) {
        return amount(raw, field, false, RoundingMode.HALF_UP);
    }

    private static BigDecimal amount(String raw, String field, boolean nonnegative, RoundingMode rounding) {
        try {
            var value = new BigDecimal(raw.replace(",", ""));
            if (rounding == RoundingMode.HALF_UP && value.abs().compareTo(AMOUNT_LIMIT) >= 0)
                throw invalid(field + (field.endsWith("金额") ? "超出范围" : "金额超出范围"));
            // 极小的科学计数法金额直接归零，避免为舍入构造巨大整数。
            var number = rounding == RoundingMode.HALF_UP && value.abs().compareTo(HALF_CENT) < 0
                    ? BigDecimal.ZERO.setScale(2) : value.setScale(2, rounding);
            if ((nonnegative && number.signum() < 0) || number.abs().compareTo(AMOUNT_LIMIT) >= 0)
                throw invalid(field + (field.endsWith("金额") ? "超出范围" : "金额超出范围"));
            return number;
        } catch (NumberFormatException | ArithmeticException e) {
            throw invalid(field + (rounding == RoundingMode.HALF_UP ? "须为有效金额（元）" : "须为金额（元），最多两位小数"));
        }
    }

    public static BusinessException invalid(String text) {
        return new BusinessException(RevenueError.invalid(text));
    }
}
