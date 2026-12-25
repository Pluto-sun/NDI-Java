package com.pluto.ndi.administration.domain;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public enum ListColumnCatalog {
    FORMAL_PROJECTS("正式项目", columns(
            "unifiedName:统一项目名称|contractNo:合同编号|bizNoFallback:编号状态|provinceCity:归属省分/地市|sourceOrg:签约项目来源组织|sourceProvince:签约项目来源省分|customerName:客户名称|industry:客户所属行业|owner:负责人|scenario:应用场景|signEntity:签约主体|signDate:签约日期|contractAmount:合同总额(万)|fourProducts:四类产品(万)|net5g:5G(万)|gewu:格物(万)|bigData:工业大数据(万)|wangwu:万悟(万)|revenueTotal:累计计收(万)|pendingRevenue:待计收额(万)|completionRate:完成率|revenueStatus:计收状态|benchmark:标杆项目|attributionConflict:归属冲突|autoCreated:自动建项|updatedAt:更新时间"),
            List.of("unifiedName"),
            List.of("bizNoFallback", "industry", "owner", "scenario", "signEntity", "signDate",
                    "net5g", "gewu", "bigData", "wangwu", "attributionConflict", "autoCreated", "updatedAt"),
            reasons("fourProducts:复合聚合列不支持排序，请改用四类产品分列排序|scenario:长文本列不支持排序")),
    PROJECTS("商机列表", columns(
            "name:商机名称|projectCode:项目编号|location:归属|customer:客户|stage:阶段|category:类别|signing-subject:签约主体|total:预计总金额|networkAmount:5G工业专网金额|gewuAmount:格物工业互联网平台金额|bigDataAmount:工业大数据平台金额|wangwuAmount:万悟工业智能体平台金额|owners:项目负责人|provinceLeader:省分负责人|cityAccountManager:地市客户经理|supportExperts:产品单位支撑专家|month:项目所属月份|industry:行业|industry-product:行业版产品|co-creation-benchmark:是否标杆项目|createdAt:创建时间|updatedAt:更新时间"),
            List.of("name"),
            List.of("projectCode", "networkAmount", "gewuAmount", "bigDataAmount", "wangwuAmount",
                    "provinceLeader", "cityAccountManager", "supportExperts", "createdAt", "updatedAt"),
            reasons("category:多值标签列不支持排序|owners:复合人员列不支持排序|supportExperts:复合人员列不支持排序")),
    REVENUE("计收列表", columns(
            "fee-month:费用账期|month:月账期|province:省份|city:地市／组织|system-category:系统分类|business-no:业务号码/项目编号|source-project:来源项目|product-line:产品线|product-line-name:产品线名称|manager-id:项目经理ID|manager-name:项目经理|category:三化分类|customer:客户|natural-customer-id:自然客户id|natural-customer-name:自然客户名称|product-code:产品编码|product-name:产品名称|contract:合同编号|clause:条款编号|contract-name:合同名称|signature-date:审签日期|clause-amount:条款金额（元）|source-amount:来源本月计收（元）|industry-l1-code:一级行业编码|industry-l1-name:一级行业名称|industry-l2-code:二级行业编码|industry-l2-name:二级行业名称|industry-l3-code:三级行业编码|industry-l3-name:三级行业名称|industry-l4-code:四级行业编码|industry-l4-name:四级行业名称|is-industrial:是否工业|tax-rate:税率|recognized-amount:认定金额（元）|reported-project:通报项目名称|recognized-project-status:认定项目状态|integrated-province:对应省分（集成）|state:办理状态"),
            List.of("source-project"),
            List.of("month", "system-category", "business-no", "product-line", "product-line-name",
                    "manager-id", "manager-name", "contract-name", "signature-date",
                    "natural-customer-id", "natural-customer-name", "product-code", "product-name",
                    "industry-l1-code", "industry-l1-name", "industry-l2-code", "industry-l2-name",
                    "industry-l3-code", "industry-l3-name", "industry-l4-code", "industry-l4-name",
                    "is-industrial", "tax-rate", "recognized-project-status"),
            Map.of()),
    PRODUCTION("排产计划", columns(
            "reviewer:接口人|month:排产月份|location:省份 / 地市|project:项目名称|customer:客户名称|category:三化类别|NETWORK:5G工业专网|GEWU:格物工业互联网平台|BIG_DATA:工业大数据平台|WANGWU:万悟工业智能体平台|state:项目状态|introduction:产品简介|remark:备注|updatedAt:更新时间"),
            List.of("project"),
            List.of("updatedAt"),
            reasons("category:多值标签列不支持排序|introduction:长文本列不支持排序|remark:长文本列不支持排序")),
    BENCHMARKS("标杆项目分配", columns(
            "entityType:对象类型|name:项目 / 商机名称|refOrStage:合同/业务编号或阶段|province:归属省分|customerName:客户名称|benchmark:是否标杆项目|updatedAt:更新时间"),
            List.of("name"),
            List.of("updatedAt"),
            Map.of()),
    GEWU("已部署格物项目清单", columns(
            "项目名称|客户名称|省份|地市|接口人|制造类型|国民经济行业分类|所属行业|部署版本|上一周期是否已接设备|物模型总数|接入设备总数量|协议数量|日均上报数据量|设备接入日期|是否最新工具包|是否可升级工具包|备注|updated-at:更新时间"),
            List.of("项目名称"),
            List.of("updated-at"),
            reasons("备注:长文本列不支持排序")),
    GEWU_DEVICE("已部署格物项目明细", columns(
            "统计月份|接口人|所属省分|所属地市|客户名称|项目名称|所属行业|接入设备名称|当月新增接入设备数量|设备厂商名称|设备是否可直接连网|设备连网方式|接入协议（平台侧）|接入协议（设备侧）|协议插件|日均数据采集量（条）|使用物模型名称|物模型 TDL|所属工厂|所属车间|所属产线|主要工艺|updated-at:更新时间"),
            List.of("项目名称"),
            List.of("updated-at"),
            reasons("物模型 TDL:代码/长文本列不支持排序")),
    WANGWU("万悟部署情况", columns(
            "接口人|省分|部署地点|具体名称|部署进度|部署版本|版本更新日期|updated-at:更新时间"),
            List.of("具体名称"),
            List.of(),
            Map.of()),
    AGENTS_LIVE("已上线智能体指标追踪", columns(
            "接口人|省分|省分智能化接口人|环节|智能体名称|应用项目名称|最终客户名称|智能体功能简述|智能体包含组件情况|是否为三方生态迁移|是否计收|是否在计收表中出现|上线月份|计收月份|updated-at:更新时间"),
            List.of("智能体名称"),
            List.of("智能体功能简述"),
            reasons("智能体功能简述:长文本列不支持排序")),
    AGENTS_DEVELOPMENT("开发中智能体指标追踪", columns(
            "接口人|省分|省分智能化接口人|环节|智能体名称|应用项目名称|最终客户名称|智能体功能简述|智能体包含组件情况|状态|是否为三方生态迁移|开发进度|智能体开发开始时间|是否计收|计收月份|updated-at:更新时间"),
            List.of("智能体名称"),
            List.of("智能体功能简述"),
            reasons("智能体功能简述:长文本列不支持排序")),
    AGENT_REVIEWS("智能体评审结果", columns(
            "接口人|省分|合同编号|智能体应用项目名称|最终客户名称|项目状态|申请认定金额（万元）|评审材料是否提交|是否通过评阅|智能体状态|评审说明|认定金额（万元）|状态|更新时间"),
            List.of("智能体应用项目名称"),
            List.of(),
            reasons("评审说明:长文本列不支持排序"));

    public static final int MAX_FIXED = 4;

    public record Field(String id, String label) {}

    private final String title;
    private final List<Field> fields;
    private final List<String> lockedFields;
    private final List<String> defaultHiddenFields;
    private final Map<String, String> unsortableReasons;

    ListColumnCatalog(String title, List<Field> fields, List<String> lockedFields,
            List<String> defaultHiddenFields, Map<String, String> unsortableReasons) {
        this.title = title;
        this.fields = List.copyOf(fields);
        this.lockedFields = List.copyOf(lockedFields);
        this.defaultHiddenFields = List.copyOf(defaultHiddenFields);
        this.unsortableReasons = Map.copyOf(unsortableReasons);
        if (!this.lockedFields.stream().allMatch(this::contains)) {
            throw new IllegalStateException("锁定列必须存在于台账字段目录中: " + title);
        }
        if (!this.defaultHiddenFields.stream().allMatch(this::contains)) {
            throw new IllegalStateException("默认折叠列必须存在于台账字段目录中: " + title);
        }
        if (this.defaultHiddenFields.stream().anyMatch(this::isLocked)) {
            throw new IllegalStateException("默认折叠列不得与锁定列重叠: " + title);
        }
        if (!this.unsortableReasons.keySet().stream().allMatch(this::contains)) {
            throw new IllegalStateException("不可排序说明列必须存在于台账字段目录中: " + title);
        }
    }

    public String title() { return title; }
    public List<Field> fields() { return fields; }
    public List<String> lockedFields() { return lockedFields; }
    public List<String> defaultHiddenFields() { return defaultHiddenFields; }
    public Map<String, String> unsortableReasons() { return unsortableReasons; }

    public List<String> defaultOrder() {
        return fields.stream().map(Field::id).toList();
    }

    public boolean contains(String field) {
        return fields.stream().anyMatch(item -> item.id().equals(field));
    }

    public boolean isLocked(String field) {
        return lockedFields.contains(field);
    }

    private static List<Field> columns(String definitions) {
        // 能力台账沿用字段存储键，展示名称可以独立调整。
        return Arrays.stream(definitions.split("\\|")).map(definition -> {
            var parts = definition.split(":", 2);
            return new Field(parts[0], parts.length == 1 ? parts[0] : parts[1]);
        }).toList();
    }

    private static Map<String, String> reasons(String definitions) {
        var result = new LinkedHashMap<String, String>();
        for (var definition : definitions.split("\\|")) {
            var parts = definition.split(":", 2);
            result.put(parts[0], parts[1]);
        }
        return result;
    }
}
