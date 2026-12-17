package com.pluto.ndi.capabilities.util;

import com.pluto.ndi.shared.excel.ExcelHeader;
import java.util.List;
import java.util.function.Predicate;

/** 样例仅用于下载表头，组织名称来自本次导入范围。 */
public final class CapabilityHeaders {
    private CapabilityHeaders() {}

    public static List<String> titles(List<String> fields, Predicate<String> required,
            List<String> provinces, List<String> cities) {
        return fields.stream().map(field -> {
            var value = example(field, provinces, cities);
            return required.test(field) ? ExcelHeader.required(field, value) : ExcelHeader.optional(field, value);
        }).toList();
    }

    private static String example(String field, List<String> provinces, List<String> cities) {
        return switch (field) {
            case "省份", "省分", "所属省分" -> provinces.isEmpty() ? "暂无可选省分" : provinces.getFirst();
            case "地市", "所属地市" -> cities.isEmpty() ? "暂无可选地市" : cities.getFirst();
            case "接口人" -> "张明";
            case "省分智能化接口人" -> "李华";
            case "客户名称", "最终客户名称" -> "示例汽车有限公司";
            case "项目名称", "应用项目名称" -> "冲压车间智能改造";
            case "制造类型" -> "离散制造";
            case "国民经济行业分类" -> "C36 汽车制造业";
            case "所属行业" -> "汽车制造业";
            case "部署版本" -> "V2.0";
            case "上一周期是否已接设备", "是否最新工具包", "设备是否可直接连网",
                    "是否在计收表中出现" -> "是";
            case "是否可升级工具包", "是否为三方生态迁移" -> "否";
            case "物模型总数", "接入设备总数量", "协议数量", "当月新增接入设备数量" -> "10";
            case "日均上报数据量", "日均数据采集量（条）" -> "12000";
            case "设备接入日期", "版本更新日期" -> "2026-05-15";
            case "备注" -> "一期已验收";
            case "统计月份", "上线月份", "计收月份", "智能体开发开始时间" -> "2026-05";
            case "接入设备名称" -> "数控冲床";
            case "设备厂商名称" -> "示例机床厂";
            case "设备连网方式" -> "有线以太网";
            case "接入协议（平台侧）" -> "MQTT";
            case "接入协议（设备侧）" -> "Modbus TCP";
            case "协议插件" -> "Modbus 采集插件";
            case "使用物模型名称" -> "冲床运行监测";
            case "物模型 TDL" -> "{\"name\":\"pressure\"}";
            case "所属工厂" -> "一厂";
            case "所属车间" -> "冲压车间";
            case "所属产线" -> "一号线";
            case "主要工艺" -> "冲压";
            case "部署地点" -> "客户机房";
            case "具体名称" -> "一厂数据中心";
            case "部署进度" -> "已部署";
            case "环节" -> "生产制造";
            case "智能体名称" -> "设备巡检助手";
            case "智能体功能简述" -> "汇总设备异常并生成巡检报告";
            case "智能体包含组件情况" -> "知识库、工作流";
            case "是否计收" -> "已计收";
            case "状态" -> "开发中";
            case "开发进度" -> "50%";
            default -> throw new IllegalArgumentException("缺少能力导入示例：" + field);
        };
    }
}
