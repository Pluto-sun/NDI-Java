package com.pluto.ndi.formal.service;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.formal.dto.*;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;

class FormalMergeRulesTest {
    @Test void rollbackPrioritizesLaterActiveEdgeOverManualEdit() {
        assertEquals(FormalError.SUBSEQUENT_MERGE,FormalMergeRules.block(true,4,5));
        assertEquals(FormalError.TARGET_MANUALLY_EDITED,FormalMergeRules.block(false,4,5));
        assertNull(FormalMergeRules.block(false,4,4));
    }
    @Test void validatesBatchMembershipAndLegacySelection() {
        var target = UUID.randomUUID();
        var ids = java.util.stream.Stream.generate(UUID::randomUUID).limit(21).toList();
        var first = ids.getFirst();
        assertEquals(List.of(first), FormalMergeRules.selection(target, first, null, false));
        assertEquals(20, FormalMergeRules.selection(target, null, ids.subList(0,20), false).size());
        for (var invalid : List.of(List.<UUID>of(), ids, List.of(first, first), List.of(target)))
            assertThrows(com.pluto.ndi.shared.web.BusinessException.class,
                    () -> FormalMergeRules.selection(target, null, invalid, false));
        assertThrows(com.pluto.ndi.shared.web.BusinessException.class,
                () -> FormalMergeRules.selection(target, first, List.of(first), false));
        assertThrows(com.pluto.ndi.shared.web.BusinessException.class,
                () -> FormalMergeRules.selection(target, null, ids.subList(0,2), true));
    }

    final UUID province = UUID.randomUUID();
    final UUID city = UUID.randomUUID();

    private Map<String,Object> row(String ref, boolean locked, String amount) {
        var row = new HashMap<String,Object>();
        row.put("id", UUID.randomUUID());
        row.put("refNo", ref);
        row.put("refType", "CONTRACT");
        row.put("unifiedName", ref);
        row.put("nameLocked", locked);
        row.put("autoCreated", amount == null);
        row.put("provinceId", province);
        row.put("benchmark", false);
        row.put("revenueStatus", "未计收");
        if (amount != null) {
            row.put("contractAmount", new BigDecimal(amount));
            row.put("products", new Products(new BigDecimal(amount), null, null, null));
        }
        return row;
    }

    @Test void requiresBothOriginalManualRevisions() {
        assertDoesNotThrow(() -> FormalMergeRules.checkRevisions(2,3,2,3));
        assertThrows(com.pluto.ndi.shared.web.BusinessException.class,
                () -> FormalMergeRules.checkRevisions(2,3,3,3));
        assertThrows(com.pluto.ndi.shared.web.BusinessException.class,
                () -> FormalMergeRules.checkRevisions(2,3,2,4));
    }

    @Test void inheritsWholeContractAndOptionallyAdoptsLockedName() {
        var target = row("A", false, null);
        var source = row("B", true, "9.20");
        source.put("cityId", city);
        source.put("benchmark", true);
        source.put("contractName", "合同");
        var merged = FormalMergeRules.combine(target, source, true);
        assertEquals("B", merged.get("unifiedName"));
        assertEquals(true, merged.get("nameLocked"));
        assertEquals("合同", merged.get("contractName"));
        assertEquals(city, merged.get("cityId"));
        assertEquals(true, merged.get("benchmark"));
        assertEquals(source.get("products"), merged.get("products"));
        assertEquals(new BigDecimal("9.20"), merged.get("contractAmount"));
        assertFalse(target.containsKey("contractAmount"));
    }

    @Test void swappingKeepsTargetAmountsAndNeverCopiesForeignCity() {
        var a = row("A", false, "10.01");
        var b = row("B", true, "4.02");
        b.put("provinceId", UUID.randomUUID());
        b.put("cityId", city);
        var merged = FormalMergeRules.combine(a, b, false);
        assertEquals("KEEP_TARGET", merged.get("contractAmountRule"));
        assertEquals(a.get("products"), merged.get("products"));
        assertEquals(new BigDecimal("10.01"), merged.get("contractAmount"));
        assertNull(merged.get("cityId"));
        assertEquals(province, merged.get("provinceId"));
        assertEquals(new BigDecimal("4.02"), FormalMergeRules.combine(b, a, false).get("contractAmount"));
    }

    @Test void rejectsInvalidDirectionLocksAndSelfMerge() {
        var a = row("A", true, null);
        var b = row("B", true, "1.00");
        assertFalse(FormalMergeRules.canAdopt(a, b));
        assertRejected(a, b, true);
        assertRejected(a, a, false);
        a.put("pendingApproval", true);
        assertRejected(a, b, false);
        assertRejected(b, a, false);
        a.put("pendingApproval", false);
        b.put("revenueStatus", "计收完成");
        assertRejected(a, b, false);
        assertEquals("B", FormalMergeRules.combine(b, a, false).get("unifiedName"));
    }

    private void assertRejected(Map<String,Object> a, Map<String,Object> b, boolean adopt) {
        assertThrows(com.pluto.ndi.shared.web.BusinessException.class, () -> FormalMergeRules.combine(a, b, adopt));
    }

    private FormalRevenueSyncCalculator.RevenueItem entry(String yuan) {
        return new FormalRevenueSyncCalculator.RevenueItem(true, "网络化", null, "B", null, null,
                new BigDecimal(yuan), 2026, province, "测试", java.time.Instant.EPOCH);
    }

    @Test void offsetsPreserveCountsAndNegativeNetAndRejectOverflow() {
        var a = row("A", false, null);
        var zero = FormalMergeRules.recalculate(a, List.of(entry("1"), entry("-1")), Map.of());
        assertEquals("未计收", zero.revenueStatus());
        assertEquals(2, zero.effectiveEntryCount());
        var negative = FormalMergeRules.recalculate(a, List.of(entry("-0.000000000000001")), Map.of());
        assertEquals("计收异常", negative.revenueStatus());
        assertEquals("-0.0000000000000000001", negative.revenueNet5g().toPlainString());
        assertThrows(com.pluto.ndi.shared.web.BusinessException.class, () -> FormalMergeRules.recalculate(a,
                Collections.nCopies(10001, entry("9999999999999999")), Map.of()));
    }
}
