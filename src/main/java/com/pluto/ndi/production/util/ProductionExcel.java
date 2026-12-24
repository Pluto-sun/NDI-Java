package com.pluto.ndi.production.util;

import com.pluto.ndi.production.domain.ProductionImport;
import com.pluto.ndi.production.service.ProductionPlanService.Reference;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelTemplateStyles;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.ImportTemplateConfig;

import java.io.IOException;
import java.util.*;

public final class ProductionExcel {
    private ProductionExcel() {}

    public static byte[] template(Reference reference) throws IOException {
        return template(reference, null);
    }

    public static byte[] template(Reference reference, ImportTemplateConfig config) throws IOException {
        var groups = new LinkedHashMap<String, List<String>>();
        for (var province : reference.provinces()) {
            groups.put(province.name(), reference.cities().stream()
                    .filter(city -> province.id().equals(city.provinceId()))
                    .map(city -> city.name()).toList());
        }
        var columns = ExcelTemplateStyles.resolveColumns(
                ProductionImport.fields(), config, ProductionExcel::header);
        return ExcelWorkbook.guidedTemplate(columns, Set.of(), List.of(
                "接口人、排产月份、省分、项目名称必填。排产月份可填 2026-05、202605 或 Excel 日期。",
                "先从下拉选择有导入权限的省分，再选择地市。切换省分后请重新选择地市。",
                "仅有该省下某一地市权限时须选择授权地市。具有全省权限时地市可留空。",
                "七项排产金额单位均为万元，至少一项大于 0。金额不得为负，最多四位小数，整数部分最多十六位。"),
                dropdowns -> dropdowns.dependent("省分", "地市", groups));
    }

    private static String header(String field) {
        if (ProductionImport.AMOUNTS.contains(field))
            return ExcelHeader.conditional(ProductionImport.fieldLabel(field) + "（万元）",
                    "七项金额至少一项大于0", "12.3456");
        if (field.equals("地市"))
            return ExcelHeader.conditional(field, "所选省分仅有地市权限时必填", "广州市");
        var example = switch (field) {
            case "接口人" -> "张明";
            case "排产月份" -> "2026-05";
            case "省分" -> "广东省";
            case "项目名称" -> "智能工厂专网建设";
            case "客户名称" -> "示例制造有限公司";
            case "项目状态" -> "实施中";
            case "产品简介" -> "车间设备联网";
            case "备注" -> "分两期交付";
            default -> throw new IllegalArgumentException(field);
        };
        return ProductionImport.REQUIRED.contains(field)
                ? ExcelHeader.required(field, example) : ExcelHeader.optional(field, example);
    }
}
