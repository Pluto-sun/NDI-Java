package com.pluto.ndi.shared.filter;

import java.util.LinkedHashMap;
import java.util.Map;

/** 稳定字段代码与服务端表达式逐项对应，客户端不能提供 SQL。 */
public final class ListSortFields {
    private ListSortFields() {}
    public static Map<String, String> fields(String list) {
        var fields = new LinkedHashMap<String, String>();
        switch (list) {
            case "AGENT_REVIEWS", "FORMAL_PROJECTS", "BENCHMARKS" -> { }
            case "PROJECTS" -> {
                fields.put("name", "projectName"); fields.put("customer", "customerName");
                fields.put("total", "totalAmount"); fields.put("month", "attributionMonth");
                fields.put("industry-product", "industryProduct");
                fields.put("industry", "industryCode"); fields.put("stage", "currentStageCode");
                fields.put("signing-subject", "signingSubjectCode");
            }
            case "REVENUE" -> {
                fields.put("fee-month", "e.fee_month_key"); fields.put("contract", "e.contract_no");
                fields.put("clause", "e.clause_no"); fields.put("clause-amount", "e.clause_amount");
                fields.put("source-amount", "e.source_amount"); fields.put("recognized-amount", "e.recognized_amount");
                fields.put("source-project", text("e.source_fields", "项目名称"));
                fields.put("category", text("e.source_fields", "三化分类"));
                fields.put("province", text("e.source_fields", "省份名称"));
                fields.put("city", text("e.source_fields", "地市/组织名称"));
                fields.put("reported-project", text("e.recognition", "reportedProjectName"));
            }
            case "PRODUCTION" -> {
                fields.put("reviewer", "p.reviewer_name"); fields.put("month", "p.plan_month");
                fields.put("project", "p.project_name"); fields.put("customer", "p.customer_name");
                fields.put("state", "p.project_status"); fields.put("remark", "p.remark");
                fields.put("NETWORK", "p.network_order_amount");
                for (var product : new String[]{"GEWU", "BIG_DATA", "WANGWU"}) {
                    var key = product.toLowerCase(java.util.Locale.ROOT);
                    var a = "p." + key + "_order_amount"; var b = "p." + key + "_revenue_amount";
                    fields.put(product, "CASE WHEN " + a + " IS NULL AND " + b + " IS NULL THEN NULL ELSE COALESCE(" + a + ",0)+COALESCE(" + b + ",0) END");
                }
            }
            case "GEWU_DEVICE" -> {
                fields.put("统计月份", "d.metric_month"); fields.put("所属省分", "v.province_name"); fields.put("所属地市", "c.city_name");
                fields.put("项目名称",text("p.details","项目名称")); fields.put("客户名称",text("p.details","客户名称"));
            }
            case "GEWU" -> {
                for (var key : new String[]{"项目名称", "客户名称", "接口人", "制造类型", "国民经济行业分类", "所属行业", "部署版本", "上一周期是否已接设备", "备注"})
                    fields.put(key, text("d.details", key));
                for (var key : new String[]{"物模型总数", "接入设备总数量", "协议数量", "日均上报数据量"})
                    fields.put(key, "CAST(" + text("d.details", key) + " AS DECIMAL(30,6))");
                fields.put("设备接入日期", "CAST(" + text("d.details", "设备接入日期") + " AS DATE)");
            }
            case "WANGWU", "AGENTS_LIVE", "AGENTS_DEVELOPMENT" -> {
                for (var key : new String[]{"接口人", "省分智能化接口人", "环节", "智能体名称", "应用项目名称", "最终客户名称", "智能体包含组件情况", "是否为三方生态迁移", "是否计收", "是否在计收表中出现"})
                    if (!list.equals("WANGWU")) fields.put(key, text("e.details", key));
                if (list.equals("WANGWU")) {
                    for (var key : new String[]{"接口人", "部署地点", "具体名称", "部署进度", "部署版本"})
                        fields.put(key, text("e.details", key));
                    fields.put("版本更新日期", "CAST(" + text("e.details", "版本更新日期") + " AS DATE)");
                } else {
                    fields.put("计收月份", text("e.details", "计收月份"));
                    if (list.equals("AGENTS_LIVE")) fields.put("上线月份", text("e.details", "上线月份"));
                    else {
                        fields.put("状态", text("e.details", "状态"));
                        fields.put("开发进度", "CAST(" + text("e.details", "开发进度") + " AS DECIMAL(8,2))");
                        fields.put("智能体开发开始时间", text("e.details", "智能体开发开始时间"));
                    }
                }
                fields.put("updated-at", "e.updated_at");
            }
            default -> throw ListFilters.invalid();
        }
        return java.util.Collections.unmodifiableMap(fields);
    }
    private static String text(String column, String key) {
        return "NULLIF(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(" + column + ",'$.\"" + key + "\"')),'null'),'')";
    }
}
