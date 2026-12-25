package com.pluto.ndi.workflow.service;

import com.pluto.ndi.formal.dto.FormalData.Approval;
import com.pluto.ndi.workflow.dto.UnifiedApproval.*;
import java.util.*;

final class FormalPreview {
    private FormalPreview() {}

    static MergePreview from(Approval item) {
        var preview = item.mergePreview();
        if (preview == null || preview.mergedPreview() == null) return null;
        var target = preview.target();
        var sources = preview.sources();
        var merged = preview.mergedPreview();
        var fields = List.of("unifiedName", "province", "city", "contractAmount", "revenueTotal",
                "contractName", "opportunityName", "revenueName", "reportName");
        var names = List.of("统一项目名称", "归属省分", "地市", "签约额（万）", "计收（万）",
                "合同名称", "商机名称", "计收名称", "通报名称");
        var differences = new ArrayList<Difference>();
        for (int i = 0; i < fields.size(); i++) {
            var key = fields.get(i);
            differences.add(new Difference(names.get(i), value(target,key), values(sources,key), value(merged,key)));
        }
        var alias = merged.get("aliasRoute") instanceof Map<?,?> route ? route.get("refNo") : values(sources,"refNo");
        return new MergePreview(item.id(), value(target,"unifiedName"), ref(target), values(sources,"unifiedName"),
                sources.stream().map(FormalPreview::ref).collect(java.util.stream.Collectors.joining("、")), value(merged,"province"), Objects.requireNonNullElse(item.mergeReason(),item.summary()),
                alias + " → " + merged.get("refNo") + "（旧编号锁定并自动路由）",
                "INHERIT_SOURCE".equals(merged.get("contractAmountRule"))
                        ? "继承被合并方签约额及四类产品金额" : "仅保留主方签约额及四类产品金额，不相加",
                value(target,"revenueTotal") + " / " + values(sources,"revenueTotal") + " 万元",
                value(merged,"revenueTotal") + " 万元",
                value(target,"revenueStatus") + " → " + value(merged,"revenueStatus"),
                preview.migratedOpportunities().size(), preview.recalculatedRevenues().size(), differences);
    }

    private static String values(List<Map<String,Object>> sources,String key) {
        return sources.stream().map(source->value(source,key)).collect(java.util.stream.Collectors.joining("、"));
    }

    private static String value(Map<String,Object> row, String key) {
        return Objects.toString(row.get(key), "—");
    }

    private static String ref(Map<String,Object> row) {
        return ("BIZ".equals(row.get("refType")) ? "业务编号 " : "合同编号 ") + value(row,"refNo");
    }
}
