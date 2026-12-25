package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.Products;
import java.math.BigDecimal;
import java.util.*;
import static com.pluto.ndi.formal.dto.FormalError.*;
import static com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.*;

final class FormalMergeRules {
    private FormalMergeRules() {}

    static List<UUID> selection(UUID target, UUID legacy, List<UUID> sources, boolean adopt) {
        if ((legacy == null) == (sources == null)) throw INVALID.error();
        var ids = legacy == null ? sources : List.of(legacy);
        if (ids.isEmpty() || ids.size() > 20 || (adopt && ids.size() != 1)
                || ids.stream().anyMatch(id -> id == null || id.equals(target))
                || new HashSet<>(ids).size() != ids.size()) throw INVALID.error();
        return ids.stream().sorted().toList();
    }

    static com.pluto.ndi.formal.dto.FormalError block(boolean later,long original,long current) {
        if (later) return SUBSEQUENT_MERGE;
        return original==current ? null : TARGET_MANUALLY_EDITED;
    }

    // 计收同步可改变 version_no。只有人工版本变化才使已提交的合并意图失效。
    static void checkRevisions(long target,long source,long currentTarget,long currentSource) {
        if (target!=currentTarget || source!=currentSource) throw CONFLICT.error();
    }

    // 未经人工维护的自动建项使用计收名或编号作为占位名。
    static boolean canAdopt(Map<String,Object> target, Map<String,Object> source) {
        return placeholder(target) && !placeholder(source);
    }

    private static boolean placeholder(Map<String,Object> project) {
        return Boolean.TRUE.equals(project.get("autoCreated"))
                && !Boolean.TRUE.equals(project.get("manuallyEdited"))
                && !Boolean.TRUE.equals(project.get("nameLocked"))
                && project.get("contractAmount") == null
                && (Objects.equals(project.get("unifiedName"), project.get("refNo"))
                    || Objects.equals(project.get("unifiedName"), project.get("revenueName")));
    }

    static Map<String,Object> combine(Map<String,Object> target, Map<String,Object> source, boolean adopt) {
        if (Objects.equals(target.get("id"), source.get("id"))) throw INVALID.error();
        if (Boolean.TRUE.equals(target.get("pendingApproval")) || Boolean.TRUE.equals(source.get("pendingApproval")))
            throw CONFLICT.error();
        if (STATUS_COMPLETED.equals(source.get("revenueStatus"))) throw COMPLETED_SOURCE.error();
        if (adopt && !canAdopt(target, source)) throw INVALID.error();

        var result = new HashMap<>(target);
        if (adopt) copy(result, source, "unifiedName", "nameLocked");
        for (var key : List.of("opportunityName", "contractName", "reportName", "revenueName")) {
            if (blank(target.get(key)) && !blank(source.get(key))) result.put(key, source.get(key));
        }
        if (target.get("cityId") == null && Objects.equals(target.get("provinceId"), source.get("provinceId")))
            copy(result, source, "cityId", "city");
        result.put("benchmark", Boolean.TRUE.equals(target.get("benchmark")) || Boolean.TRUE.equals(source.get("benchmark")));
        boolean inherit = target.get("contractAmount") == null && source.get("contractAmount") != null;
        if (inherit) copy(result, source, "contractAmount", "products");
        result.put("contractAmountRule", inherit ? "INHERIT_SOURCE" : "KEEP_TARGET");
        if (result.get("contractAmount") != null)
            ((Products)result.get("products")).checkedTotal((BigDecimal)result.get("contractAmount"));
        return result;
    }

    private static boolean blank(Object value) {
        return value == null || value.toString().isBlank();
    }

    private static void copy(Map<String,Object> result, Map<String,Object> source, String... keys) {
        for (var key : keys) result.put(key, source.get(key));
    }

    static SyncResult recalculate(Map<String,Object> merged, List<RevenueItem> items, Map<String,String> mappings) {
        var products = (Products)merged.get("products");
        var amounts = products == null ? null : new ContractAmounts((BigDecimal)merged.get("contractAmount"),
                products.net5g(), products.gewu(), products.bigData(), products.wangwu());
        var state = new ExistingProjectState(true, Boolean.TRUE.equals(merged.get("autoCreated")), true,
                Boolean.TRUE.equals(merged.get("nameLocked")), (String)merged.get("unifiedName"),
                (String)merged.get("contractName"), (String)merged.get("opportunityName"),
                (String)merged.get("revenueName"), (UUID)merged.get("provinceId"),
                (String)merged.get("sourceProvince"), amounts);
        var result = calculate((String)merged.get("refNo"), state, items, mappings);
        for (var value : List.of(result.revenueTotal(), result.revenueNet5g(), result.revenueGewu(),
                result.revenueBigData(), result.revenueWangwu())) {
            if (value.precision() - value.scale() > 16 || value.scale() > 19) throw OVERFLOW.error();
        }
        return result;
    }
}
