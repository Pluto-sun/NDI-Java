package com.pluto.ndi.shared.filter;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** 稳定字段代码与服务端表达式逐项对应，客户端不能提供 SQL。 */
public final class ListSortFields {
    private ListSortFields() {}

    public static Map<String, String> fields(String list) {
        var fields = new LinkedHashMap<String, String>();
        switch (list) {
            case "FORMAL_PROJECTS" -> {
                fields.put("unifiedName", "p.unified_name");
                fields.put("contractNo", "p.ref_no");
                fields.put("bizNoFallback", "p.biz_no_fallback");
                fields.put("provinceCity", "CONCAT_WS('/',v.province_name,c.city_name)");
                fields.put("sourceOrg", "p.source_org");
                fields.put("sourceProvince", "p.source_province");
                fields.put("customerName", "p.customer_name");
                fields.put("industry", "i.industry_name");
                fields.put("owner", "p.owner_name");
                fields.put("signEntity", "p.sign_entity");
                fields.put("signDate", "p.sign_date");
                fields.put("contractAmount", "p.contract_amount");
                fields.put("net5g", "p.net5g");
                fields.put("gewu", "p.gewu");
                fields.put("bigData", "p.big_data");
                fields.put("wangwu", "p.wangwu");
                fields.put("revenueTotal", "p.revenue_total");
                fields.put("pendingRevenue",
                        "CASE WHEN p.net5g IS NULL AND p.gewu IS NULL AND p.big_data IS NULL AND p.wangwu IS NULL"
                                + " THEN NULL ELSE COALESCE(p.net5g,0)+COALESCE(p.gewu,0)"
                                + "+COALESCE(p.big_data,0)+COALESCE(p.wangwu,0)-COALESCE(p.revenue_total,0) END");
                fields.put("completionRate", "p.completion_rate");
                fields.put("revenueStatus", "p.revenue_status");
                fields.put("benchmark", "p.benchmark");
                fields.put("attributionConflict", "p.attribution_conflict");
                fields.put("autoCreated", "p.auto_created");
                fields.put("updatedAt", "p.updated_at");
            }
            case "PROJECTS" -> {
                fields.put("name", "projectName");
                fields.put("projectCode", "projectCode");
                fields.put("location", "location");
                fields.put("customer", "customerName");
                fields.put("stage", "currentStageCode");
                fields.put("signing-subject", "signingSubjectCode");
                fields.put("total", "totalAmount");
                fields.put("networkAmount", "categoryAmount:NETWORK");
                fields.put("gewuAmount", "categoryAmount:GEWU");
                fields.put("bigDataAmount", "categoryAmount:BIG_DATA");
                fields.put("wangwuAmount", "categoryAmount:WANGWU");
                fields.put("provinceLeader", "provinceLeaderUserId");
                fields.put("cityAccountManager", "cityAccountManagerName");
                fields.put("month", "attributionMonth");
                fields.put("industry", "industryCode");
                fields.put("industry-product", "industryProduct");
                fields.put("co-creation-benchmark", "coCreationBenchmark");
                fields.put("createdAt", "createdAt");
                fields.put("updatedAt", "updatedAt");
            }
            case "REVENUE" -> {
                fields.put("fee-month", "e.fee_month_key");
                fields.put("month", "e.account_month");
                fields.put("province", text("e.source_fields", "省份名称"));
                fields.put("city", text("e.source_fields", "地市/组织名称"));
                fields.put("system-category", text("e.source_fields", "系统分类"));
                fields.put("business-no", text("e.source_fields", "业务号码/项目编号"));
                fields.put("source-project", text("e.source_fields", "项目名称"));
                fields.put("product-line", text("e.source_fields", "产品线"));
                fields.put("product-line-name", text("e.source_fields", "产品线名称"));
                fields.put("manager-id", text("e.source_fields", "项目经理ID"));
                fields.put("manager-name", text("e.source_fields", "项目经理"));
                fields.put("category", text("e.source_fields", "三化分类"));
                fields.put("customer", text("e.source_fields", "客户名称"));
                fields.put("natural-customer-id", text("e.source_fields", "自然客户id"));
                fields.put("natural-customer-name", text("e.source_fields", "自然客户名称"));
                fields.put("product-code", text("e.source_fields", "产品编码"));
                fields.put("product-name", text("e.source_fields", "产品名称"));
                fields.put("contract", "e.contract_no");
                fields.put("clause", "e.clause_no");
                fields.put("contract-name", text("e.source_fields", "合同名称"));
                fields.put("signature-date", text("e.source_fields", "审签日期"));
                fields.put("clause-amount", "e.clause_amount");
                fields.put("source-amount", "e.source_amount");
                fields.put("industry-l1-code", text("e.source_fields", "一级行业编码"));
                fields.put("industry-l1-name", text("e.source_fields", "一级行业名称"));
                fields.put("industry-l2-code", text("e.source_fields", "二级行业编码"));
                fields.put("industry-l2-name", text("e.source_fields", "二级行业名称"));
                fields.put("industry-l3-code", text("e.source_fields", "三级行业编码"));
                fields.put("industry-l3-name", text("e.source_fields", "三级行业名称"));
                fields.put("industry-l4-code", text("e.source_fields", "四级行业编码"));
                fields.put("industry-l4-name", text("e.source_fields", "四级行业名称"));
                fields.put("is-industrial", text("e.source_fields", "是否工业"));
                fields.put("tax-rate", text("e.source_fields", "税率"));
                fields.put("recognized-amount", "e.recognized_amount");
                fields.put("reported-project", text("e.recognition", "reportedProjectName"));
                fields.put("recognized-project-status", text("e.recognition", "projectStatus"));
                fields.put("integrated-province",
                        "COALESCE(" + text("e.recognition", "integratedOrganization")
                                + ",(SELECT v.province_name FROM organization_province v"
                                + " WHERE BIN_TO_UUID(v.id)=" + text("e.recognition", "integratedProvinceId") + "))");
                String pending = "EXISTS(SELECT 1 FROM revenue_recognition_request r WHERE r.entry_id=e.id AND r.status='PENDING')";
                fields.put("state",
                        "(CASE WHEN e.recognition IS NULL THEN CASE WHEN " + pending
                                + " THEN 'PENDING' ELSE 'UNRECOGNIZED' END WHEN " + pending
                                + " THEN 'CHANGE_PENDING' ELSE 'RECOGNIZED' END)");
            }
            case "PRODUCTION" -> {
                fields.put("reviewer", "p.reviewer_name");
                fields.put("month", "p.plan_month");
                fields.put("location", "CONCAT_WS('/',v.province_name,c.city_name)");
                fields.put("project", "p.project_name");
                fields.put("customer", "p.customer_name");
                fields.put("state", "p.project_status");
                fields.put("updatedAt", "p.updated_at");
                fields.put("NETWORK", "p.network_order_amount");
                for (var product : new String[]{"GEWU", "BIG_DATA", "WANGWU"}) {
                    var key = product.toLowerCase(Locale.ROOT);
                    var a = "p." + key + "_order_amount";
                    var b = "p." + key + "_revenue_amount";
                    fields.put(product,
                            "CASE WHEN " + a + " IS NULL AND " + b + " IS NULL THEN NULL ELSE COALESCE(" + a + ",0)+COALESCE(" + b + ",0) END");
                }
            }
            case "BENCHMARKS" -> {
                fields.put("entityType", "b.kind");
                fields.put("name", "b.title");
                fields.put("refOrStage", "b.ref");
                fields.put("province", "v.province_name");
                fields.put("customerName", "b.customer_name");
                fields.put("benchmark", "b.benchmark");
                fields.put("updatedAt", "b.updated_at");
            }
            case "GEWU" -> {
                fields.put("省份", "p.province_name");
                fields.put("地市", "c.city_name");
                for (var key : new String[]{"项目名称", "客户名称", "接口人", "制造类型", "国民经济行业分类",
                        "所属行业", "部署版本", "上一周期是否已接设备", "是否最新工具包", "是否可升级工具包"}) {
                    fields.put(key, text("d.details", key));
                }
                for (var key : new String[]{"物模型总数", "接入设备总数量", "协议数量", "日均上报数据量"}) {
                    fields.put(key, "CAST(" + text("d.details", key) + " AS DECIMAL(30,6))");
                }
                fields.put("设备接入日期", "CAST(" + text("d.details", "设备接入日期") + " AS DATE)");
                fields.put("updated-at", "d.updated_at");
            }
            case "GEWU_DEVICE" -> {
                fields.put("统计月份", "d.metric_month");
                fields.put("接口人", text("p.details", "接口人"));
                fields.put("所属省分", "v.province_name");
                fields.put("所属地市", "c.city_name");
                fields.put("客户名称", text("p.details", "客户名称"));
                fields.put("项目名称", text("p.details", "项目名称"));
                fields.put("所属行业", text("p.details", "所属行业"));
                for (var key : new String[]{"接入设备名称", "设备厂商名称", "设备是否可直接连网", "设备连网方式",
                        "接入协议（平台侧）", "接入协议（设备侧）", "协议插件", "使用物模型名称",
                        "所属工厂", "所属车间", "所属产线", "主要工艺"}) {
                    fields.put(key, text("d.fields", key));
                }
                fields.put("当月新增接入设备数量", "CAST(" + text("d.fields", "当月新增接入设备数量") + " AS SIGNED)");
                fields.put("日均数据采集量（条）", "CAST(" + text("d.fields", "日均数据采集量（条）") + " AS SIGNED)");
                fields.put("updated-at", "d.updated_at");
            }
            case "WANGWU" -> {
                fields.put("省分", "p.province_name");
                for (var key : new String[]{"接口人", "部署地点", "具体名称", "部署进度", "部署版本"}) {
                    fields.put(key, text("e.details", key));
                }
                fields.put("版本更新日期", "CAST(" + text("e.details", "版本更新日期") + " AS DATE)");
                fields.put("updated-at", "e.updated_at");
            }
            case "AGENTS_LIVE" -> {
                fields.put("省分", "p.province_name");
                for (var key : new String[]{"接口人", "省分智能化接口人", "环节", "智能体名称", "应用项目名称",
                        "最终客户名称", "智能体包含组件情况", "是否为三方生态迁移", "是否计收", "上线月份", "计收月份"}) {
                    fields.put(key, text("e.details", key));
                }
                fields.put("是否在计收表中出现",
                        "COALESCE(" + text("e.details", "是否在计收表中出现")
                                + "," + text("e.details", "是否在子辉的计收表出现")
                                + "," + text("e.details", "是否同步到计收表") + ")");
                fields.put("updated-at", "e.updated_at");
            }
            case "AGENTS_DEVELOPMENT" -> {
                fields.put("省分", "p.province_name");
                for (var key : new String[]{"接口人", "省分智能化接口人", "环节", "智能体名称", "应用项目名称",
                        "最终客户名称", "智能体包含组件情况", "状态", "是否为三方生态迁移",
                        "智能体开发开始时间", "是否计收", "计收月份"}) {
                    fields.put(key, text("e.details", key));
                }
                fields.put("开发进度", "CAST(" + text("e.details", "开发进度") + " AS DECIMAL(8,2))");
                fields.put("updated-at", "e.updated_at");
            }
            case "AGENT_REVIEWS" -> {
                fields.put("接口人", text("application", "接口人"));
                fields.put("省分", "(SELECT v.province_name FROM organization_province v WHERE v.id=capability_agent_review.province_id)");
                fields.put("合同编号", "contract_no");
                fields.put("智能体应用项目名称", text("application", "智能体应用项目名称"));
                fields.put("最终客户名称", text("application", "最终客户名称"));
                fields.put("项目状态", text("application", "项目状态"));
                fields.put("申请认定金额（万元）", "application_amount");
                fields.put("评审材料是否提交",
                        "EXISTS(SELECT 1 FROM document_object doc WHERE doc.scope_id=capability_agent_review.id"
                                + " AND doc.scope_type='AGENT_REVIEW_MATERIAL' AND doc.status='AVAILABLE')");
                fields.put("是否通过评阅", text("review_result", "是否通过评阅"));
                fields.put("智能体状态", text("review_result", "智能体状态"));
                fields.put("认定金额（万元）", "recognized_amount");
                fields.put("状态", "status");
                fields.put("更新时间", "updated_at");
            }
            default -> throw ListFilters.invalid();
        }
        return Collections.unmodifiableMap(fields);
    }

    /** 4A 不可排序例外列（与 ListColumnCatalog.unsortableReasons 一一对应），合法目录列安全降级，禁止进入 sortable 白名单。 */
    public static Set<String> unsortableFields(String list) {
        return switch (list) {
            case "FORMAL_PROJECTS" -> Set.of("fourProducts", "scenario");
            case "PROJECTS" -> Set.of("category", "owners", "supportExperts");
            case "REVENUE", "BENCHMARKS", "WANGWU" -> Set.of();
            case "PRODUCTION" -> Set.of("category", "introduction", "remark");
            case "GEWU" -> Set.of("备注");
            case "GEWU_DEVICE" -> Set.of("物模型 TDL");
            case "AGENTS_LIVE", "AGENTS_DEVELOPMENT" -> Set.of("智能体功能简述");
            case "AGENT_REVIEWS" -> Set.of("评审说明");
            default -> throw ListFilters.invalid();
        };
    }

    private static String text(String column, String key) {
        return "NULLIF(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(" + column + ",'$.\"" + key + "\"')),'null'),'')";
    }
}
