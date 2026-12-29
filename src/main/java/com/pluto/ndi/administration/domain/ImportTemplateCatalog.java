package com.pluto.ndi.administration.domain;

import com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement;
import com.pluto.ndi.shared.imports.ImportTemplateFieldConfig;
import com.pluto.ndi.shared.imports.ImportTemplateKey;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import static com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.CONDITIONAL;
import static com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.OPTIONAL;
import static com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED;

/** 全站导入模板的默认字段目录与必填锁定真源。 */
public final class ImportTemplateCatalog {
    public static final int MAX_NOTE_LENGTH = 200;

    private static final Map<ImportTemplateKey, List<ImportTemplateFieldConfig>> DEFAULTS = new EnumMap<>(ImportTemplateKey.class);

    static {
        DEFAULTS.put(ImportTemplateKey.ACCOUNTS, List.of(
                new ImportTemplateFieldConfig("loginName", "登录名", REQUIRED, true, true, "11 位手机号"),
                new ImportTemplateFieldConfig("displayName", "姓名", REQUIRED, true, true, "1～100 个字符"),
                new ImportTemplateFieldConfig("roleCodes", "角色", REQUIRED, true, true, "角色名或编码，省分多角色用顿号分隔，禁止系统管理员"),
                new ImportTemplateFieldConfig("province", "所属省分", CONDITIONAL, true, true, "省分及地市角色必填，支持简称"),
                new ImportTemplateFieldConfig("city", "所属地市", CONDITIONAL, true, true, "仅地市角色必填，省分角色须留空"),
                new ImportTemplateFieldConfig("email", "邮箱", OPTIONAL, true, true, "有效邮箱地址", false)));
        DEFAULTS.put(ImportTemplateKey.FORMAL_PROJECTS, List.of(
                f("统一项目名称", REQUIRED, "与合同/立项全称保持一致，不含首尾空格"),
                f("合同编号", CONDITIONAL, "与业务编号至少填写一项，同时填写优先合同编号，最多100字符，示例 HT-001"),
                f("业务编号", CONDITIONAL, "合同编号为空时必填，最多100字符，文本示例 000042"),
                f("签约项目来源组织", REQUIRED, "填写签约项目来源组织全称"),
                f("签约项目来源省分", REQUIRED, "填写标准省分全称，如“广东省”"),
                f("签约计收归属省分", REQUIRED, "填写标准省分全称，须在导入权限范围内"),
                f("归属地市", CONDITIONAL, "仅有地市权限或地市级项目时必填"),
                f("客户名称", REQUIRED, "填写最终客户全称"),
                f("客户所属行业", OPTIONAL, "按系统行业分类名称或编码填写"),
                f("负责人", OPTIONAL, "填写项目负责人姓名"),
                f("应用场景", OPTIONAL, "可填写典型工业应用场景"),
                f("签约主体", OPTIONAL, "如省分签约、数科签约等"),
                f("签约日期", OPTIONAL, "格式 YYYY-MM-DD 或 Excel 日期"),
                f("合同总额（万元）", REQUIRED, "纯数字，非负且最多2位小数，须等于四类产品金额之和"),
                f("5G（万元）", CONDITIONAL, "四类产品金额合计须等于合同总额，未使用留空或填0"),
                f("格物（万元）", CONDITIONAL, "未使用留空或填0"),
                f("工业大数据（万元）", CONDITIONAL, "未使用留空或填0"),
                f("万悟（万元）", CONDITIONAL, "未使用留空或填0"),
                f("合同名称", OPTIONAL, "填写正式合同名称"),
                f("确认修改统一项目名称（是/否）", OPTIONAL, "覆盖已有编号且需修改名称时填“是”")));

        DEFAULTS.put(ImportTemplateKey.OPPORTUNITIES, List.of(
                f("省分", REQUIRED, "填写标准省分全称，请从下拉选择"),
                f("地市", CONDITIONAL, "仅有地市权限时必填；修改省分后请重新选择地市"),
                f("项目名称", REQUIRED, "请勿与同地市在途商机重名"),
                f("项目负责人", REQUIRED, "至少一人，多人用中英文分号分隔"),
                f("客户需求", REQUIRED, "简述客户建设需求"),
                f("项目阶段", REQUIRED, "从下拉选择：方案交流/招投标/已终止"),
                f("项目总金额（万）", REQUIRED, "纯数字，单位万元，不得小于四类预计金额之和"),
                f("首条项目进展", OPTIONAL, "选填，不超过10000字"),
                f("下一步动作", OPTIONAL, "选填，不超过10000字"),
                f("5G工业专网预计金额（万）", CONDITIONAL, "四类预计金额至少填一项，含0表示包含该类别"),
                f("格物工业互联网平台预计金额（万）", CONDITIONAL, "四类预计金额至少填一项，空值表示不包含"),
                f("工业大数据平台预计金额（万）", CONDITIONAL, "四类预计金额至少填一项，空值表示不包含"),
                f("万悟工业智能体平台预计金额（万）", CONDITIONAL, "四类预计金额至少填一项，空值表示不包含"),
                f("行业版产品", OPTIONAL, "从下拉选择行业版产品"),
                f("客户名称", OPTIONAL, "填写客户主体全称"),
                f("客户所属行业", OPTIONAL, "从下拉选择标准行业分类，留空默认其他"),
                f("协作省份", OPTIONAL, "从下拉选择协作省份"),
                f("签约主体", OPTIONAL, "从下拉选择：省分签约/数科签约"),
                f("拟招标月份", OPTIONAL, "格式 YYYY-MM 或 Excel 日期"),
                f("应用场景", OPTIONAL, "支持多选，按系统场景名称用逗号分隔"),
                f("备注", OPTIONAL, "补充说明")));

        DEFAULTS.put(ImportTemplateKey.HISTORICAL_SNAPSHOTS, List.of(
                f("快照月份", REQUIRED, "格式 YYYY-MM，仅支持已结束月份"),
                f("月末阶段", REQUIRED, "从下拉选择月末商机阶段"),
                f("月末归属省分", REQUIRED, "从下拉选择标准省分名称"),
                f("地市", REQUIRED, "先选省分再选地市，须与省分匹配"),
                f("月末项目总金额", REQUIRED, "单位万元，非负且最多2位小数，不小于四类金额之和"),
                f("5G工业专网月末金额", REQUIRED, "单位万元，未使用填0"),
                f("格物工业互联网平台月末金额", REQUIRED, "单位万元，未使用填0"),
                f("工业大数据平台月末金额", REQUIRED, "单位万元，未使用填0"),
                f("万悟工业智能体平台月末金额", REQUIRED, "单位万元，未使用填0"),
                f("月末客户所属行业", OPTIONAL, "从下拉选择标准行业分类")));

        DEFAULTS.put(ImportTemplateKey.PRODUCTION, List.of(
                f("接口人", REQUIRED, "填写接口人姓名"),
                f("排产月份", REQUIRED, "格式 YYYY-MM、YYYYMM 或 Excel 日期"),
                f("省分", REQUIRED, "从下拉选择有导入权限的省分"),
                f("地市", CONDITIONAL, "仅有地市权限时必填；全省权限可留空"),
                f("项目名称", REQUIRED, "填写排产项目名称"),
                f("客户名称", OPTIONAL, "填写客户全称"),
                f("工业专网排产（万元）", "工业专网产品收入排产（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("格物平台排产（万元）", "格物工业互联网平台-政企运营平台预计下单金额（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("格物工业互联网平台-数智业务管理系统预计计收金额", "格物工业互联网平台-数智业务管理系统预计计收金额（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("工业大数据排产（万元）", "工业大数据平台-政企运营平台预计下单金额（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("工业大数据平台-数智业务管理系统预计计收金额", "工业大数据平台-数智业务管理系统预计计收金额（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("万悟平台排产（万元）", "万悟工业智能体平台-政企运营平台预计下单金额（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("万悟工业智能体平台-数智业务管理系统预计计收金额", "万悟工业智能体平台-数智业务管理系统预计计收金额（万元）", CONDITIONAL, "七项排产金额至少一项大于0，最多4位小数"),
                f("项目状态", OPTIONAL, "如实施中、待启动等"),
                f("产品简介", OPTIONAL, "简述产品或方案内容"),
                f("备注", OPTIONAL, "补充说明")));

        DEFAULTS.put(ImportTemplateKey.REVENUE, List.of(
                f("月账期", OPTIONAL, "格式 YYYY-MM 或 Excel 日期"),
                f("费用账期", REQUIRED, "必填，格式 YYYY-MM 或 Excel 日期"),
                f("省份名称", REQUIRED, "必填，从下拉选择标准省份、具体组织或数科"),
                f("地市/组织名称", CONDITIONAL, "选择具体组织时必填全称；标准省份可留空或填--"),
                f("系统分类", OPTIONAL, "如政企运营平台、数智业务管理系统"),
                f("业务号码/项目编号", CONDITIONAL, "合同编号为空时必填，最多100字符，文本示例 000042"),
                f("项目名称", OPTIONAL, "填写计收项目名称"),
                f("产品线", OPTIONAL, "填写产品线编码"),
                f("产品线名称", OPTIONAL, "填写产品线名称"),
                f("项目经理ID", OPTIONAL, "填写项目经理工号或ID"),
                f("项目经理", OPTIONAL, "填写项目经理姓名"),
                f("合同编号", CONDITIONAL, "与业务号码/项目编号至少填写一项，同时填写优先合同编号，最多100字符，示例 HT-001，-- 视为空"),
                f("条款编号", OPTIONAL, "留空或--统一为空，纯数字去前导零"),
                f("合同名称", OPTIONAL, "填写合同全称"),
                f("审签日期", OPTIONAL, "支持日期单元格、YYYY-MM-DD 或 --"),
                f("条款金额", OPTIONAL, "单位元，最多15位小数"),
                f("客户名称", OPTIONAL, "填写客户名称"),
                f("自然客户id", OPTIONAL, "填写自然客户ID"),
                f("自然客户名称", OPTIONAL, "填写自然客户名称"),
                f("产品编码", OPTIONAL, "填写产品编码"),
                f("产品名称", REQUIRED, "必填，填写产品名称"),
                f("三化分类", REQUIRED, "必填，从下拉选择：网络化/数字化/智能化"),
                f("一级行业编码", OPTIONAL, "国标一级行业编码"),
                f("一级行业名称", OPTIONAL, "国标一级行业名称"),
                f("二级行业编码", OPTIONAL, "国标二级行业编码"),
                f("二级行业名称", OPTIONAL, "国标二级行业名称"),
                f("三级行业编码", OPTIONAL, "国标三级行业编码"),
                f("三级行业名称", OPTIONAL, "国标三级行业名称"),
                f("四级行业编码", OPTIONAL, "国标四级行业编码"),
                f("四级行业名称", OPTIONAL, "国标四级行业名称"),
                f("是否工业", OPTIONAL, "填写“是”或“否”"),
                f("税率", OPTIONAL, "如 6%、13%"),
                f("产品本月计收不含税额/标品含税收入", OPTIONAL, "单位元，最多15位小数，允许填0"),
                f("认定金额", CONDITIONAL, "网络化时必填且非零，单位元"),
                f("通报项目名称", CONDITIONAL, "数字化/智能化且认定金额非零时必填"),
                f("项目状态", CONDITIONAL, "数字化/智能化且认定金额非零时必填，从下拉选择"),
                f("对应省分（集成）", CONDITIONAL, "认定金额非零时必填，从下拉选择")));

        DEFAULTS.put(ImportTemplateKey.GEWU_DEPLOYMENTS, List.of(
                f("接口人", REQUIRED, "填写接口人姓名"),
                f("省份", REQUIRED, "从下拉选择有导入权限的省份"),
                f("地市", REQUIRED, "先选省份再选地市"),
                f("客户名称", REQUIRED, "填写客户全称"),
                f("项目名称", REQUIRED, "填写格物部署项目名称"),
                f("制造类型", REQUIRED, "如离散制造、流程制造"),
                f("国民经济行业分类", REQUIRED, "按国民经济行业分类填写"),
                f("所属行业", REQUIRED, "填写所属行业名称"),
                f("部署版本", REQUIRED, "填写当前部署版本号，如 V2.0"),
                f("上一周期是否已接设备", REQUIRED, "从下拉选择：是/否"),
                f("物模型总数", OPTIONAL, "非负整数"),
                f("接入设备总数量", OPTIONAL, "非负整数"),
                f("协议数量", OPTIONAL, "非负整数"),
                f("日均上报数据量", OPTIONAL, "非负整数"),
                f("设备接入日期", OPTIONAL, "完整到日，例如 2026-05-15"),
                f("是否最新工具包", OPTIONAL, "从下拉选择：是/否/不涉及"),
                f("是否可升级工具包", OPTIONAL, "从下拉选择：是/否/不涉及"),
                f("备注", OPTIONAL, "最多2000字")));

        DEFAULTS.put(ImportTemplateKey.GEWU_DEVICES, List.of(
                f("统计月份", REQUIRED, "格式 YYYY-MM，如 2026-05"),
                f("接口人", OPTIONAL, "如填写须与所属部署项目一致"),
                f("所属省分", REQUIRED, "须精确匹配已有格物部署项目"),
                f("所属地市", REQUIRED, "先选省分再选地市，须精确匹配已有部署项目"),
                f("客户名称", REQUIRED, "须精确匹配已有格物部署项目"),
                f("项目名称", REQUIRED, "须精确匹配已有格物部署项目"),
                f("所属行业", OPTIONAL, "如填写须与所属部署项目一致"),
                f("接入设备名称", REQUIRED, "填写接入设备名称"),
                f("当月新增接入设备数量", REQUIRED, "正整数"),
                f("设备厂商名称", OPTIONAL, "填写设备厂商名称"),
                f("设备是否可直接连网", REQUIRED, "从下拉选择：是/否"),
                f("设备连网方式", REQUIRED, "如工业以太网、5G专网等"),
                f("接入协议（平台侧）", REQUIRED, "如 MQTT、HTTP 等"),
                f("接入协议（设备侧）", REQUIRED, "如 Modbus TCP、OPC UA 等"),
                f("协议插件", OPTIONAL, "填写使用的协议插件名称"),
                f("日均数据采集量（条）", REQUIRED, "正整数"),
                f("使用物模型名称", REQUIRED, "填写使用的物模型名称"),
                f("物模型 TDL", OPTIONAL, "物模型 TDL 定义文本"),
                f("所属工厂", OPTIONAL, "填写所属工厂"),
                f("所属车间", OPTIONAL, "填写所属车间"),
                f("所属产线", OPTIONAL, "填写所属产线"),
                f("主要工艺", OPTIONAL, "填写主要工艺")));

        DEFAULTS.put(ImportTemplateKey.WANGWU, List.of(
                f("接口人", REQUIRED, "填写接口人姓名"),
                f("省分", REQUIRED, "从下拉选择有导入权限的省分"),
                f("部署地点", REQUIRED, "如客户机房、省分云池"),
                f("具体名称", REQUIRED, "填写具体部署节点或集群名称"),
                f("部署进度", REQUIRED, "从下拉选择：已部署/未部署"),
                f("部署版本", OPTIONAL, "填写当前部署版本"),
                f("版本更新日期", OPTIONAL, "完整到日，例如 2026-05-15")));

        DEFAULTS.put(ImportTemplateKey.AGENTS_LIVE, List.of(
                f("接口人", REQUIRED, "填写接口人姓名"),
                f("省分", REQUIRED, "从下拉选择有导入权限的省分"),
                f("省分智能化接口人", REQUIRED, "填写省分智能化接口人姓名"),
                f("环节", REQUIRED, "从下拉选择：运营管理/研发设计/营销服务/生产制造"),
                f("智能体名称", REQUIRED, "填写已上线智能体名称"),
                f("应用项目名称", REQUIRED, "填写应用项目名称"),
                f("最终客户名称", REQUIRED, "填写最终客户全称"),
                f("智能体功能简述", REQUIRED, "简述智能体核心功能"),
                f("智能体包含组件情况", OPTIONAL, "如知识库、工作流等"),
                f("是否为三方生态迁移", REQUIRED, "从下拉选择：是/否"),
                f("是否计收", REQUIRED, "从下拉选择：已计收/未计收"),
                f("是否在计收表中出现", REQUIRED, "从下拉选择：是/否"),
                f("上线月份", OPTIONAL, "格式 YYYY-MM，如 2026-05"),
                f("计收月份", OPTIONAL, "格式 YYYY-MM，如 2026-05")));

        DEFAULTS.put(ImportTemplateKey.AGENTS_DEVELOPMENT, List.of(
                f("接口人", OPTIONAL, "填写接口人姓名"),
                f("省分", REQUIRED, "从下拉选择有导入权限的省分"),
                f("省分智能化接口人", OPTIONAL, "填写省分智能化接口人姓名"),
                f("环节", OPTIONAL, "从下拉选择：运营管理/研发设计/营销服务/生产制造"),
                f("智能体名称", OPTIONAL, "填写开发中智能体名称"),
                f("应用项目名称", OPTIONAL, "填写应用项目名称"),
                f("最终客户名称", OPTIONAL, "填写最终客户全称"),
                f("智能体功能简述", OPTIONAL, "简述智能体规划功能"),
                f("智能体包含组件情况", OPTIONAL, "如知识库、工作流等"),
                f("状态", OPTIONAL, "从下拉选择：开发中/已完成/待开发"),
                f("是否为三方生态迁移", OPTIONAL, "从下拉选择：是/否"),
                f("开发进度", OPTIONAL, "0–100%，50% 与 50 等价"),
                f("智能体开发开始时间", OPTIONAL, "格式 YYYY-MM，如 2026-05"),
                f("是否计收", OPTIONAL, "从下拉选择：已计收/未计收"),
                f("计收月份", OPTIONAL, "格式 YYYY-MM，如 2026-05")));

        DEFAULTS.put(ImportTemplateKey.AGENT_REVIEWS, List.of(
                f("接口人", REQUIRED, "填写接口人姓名"),
                f("省分", REQUIRED, "从下拉选择有导入权限的省分"),
                f("合同编号", REQUIRED, "全局唯一，去除首尾空白，建议文本格式"),
                f("智能体应用项目名称", REQUIRED, "须与合同项目名称完全一致"),
                f("最终客户名称", REQUIRED, "填写最终客户全称"),
                f("项目状态", REQUIRED, "从下拉选择：未立项/已立项"),
                f("申请认定金额（万元）", REQUIRED, "单位万元，须大于0，最多6位小数"),
                f("是否通过评阅", CONDITIONAL, "管理员导入正式评审结果时必填：是/否"),
                f("智能体状态", CONDITIONAL, "管理员导入正式评审结果时必填：待开发/开发中/已上线"),
                f("评审说明", OPTIONAL, "管理员填写评审说明"),
                f("认定金额（万元）", CONDITIONAL, "通过评阅时必填且大于0，不得超过申请金额")));
    }

    private ImportTemplateCatalog() {}

    public static List<ImportTemplateFieldConfig> defaultFields(ImportTemplateKey key) {
        return DEFAULTS.get(key);
    }

    private static ImportTemplateFieldConfig f(
            String fieldKey, ImportTemplateFieldRequirement requirement, String defaultNote) {
        return f(fieldKey, fieldKey, requirement, defaultNote);
    }

    private static ImportTemplateFieldConfig f(
            String fieldKey, String label, ImportTemplateFieldRequirement requirement, String defaultNote) {
        return new ImportTemplateFieldConfig(
                fieldKey,
                label,
                requirement,
                true,
                requirement == REQUIRED,
                defaultNote);
    }
}
