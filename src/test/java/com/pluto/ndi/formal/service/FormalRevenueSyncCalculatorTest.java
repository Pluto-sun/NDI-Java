package com.pluto.ndi.formal.service;

import static com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.*;
import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class FormalRevenueSyncCalculatorTest {

    private static final UUID PROV_A = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID PROV_B = UUID.fromString("00000000-0000-0000-0000-000000000002");
    private static final Instant T1 = Instant.parse("2025-06-01T00:00:00Z");
    private static final Instant T2 = Instant.parse("2026-03-15T00:00:00Z");

    private static RevenueItem item(
            boolean effective,
            String category,
            String productName,
            String projectName,
            String amountYuan,
            Integer year,
            UUID provinceId,
            String provinceName,
            Instant effectiveAt) {
        return new RevenueItem(
                effective,
                category,
                "HT-001",
                "BIZ-001",
                productName,
                projectName,
                amountYuan == null ? null : new BigDecimal(amountYuan),
                year,
                provinceId,
                provinceName,
                effectiveAt);
    }

    @Nested
    @DisplayName("有效计收过滤与匹配键归一化")
    class FilteringAndSyncRef {

        @Test
        void missingYearPreservesAmountButDoesNotEnterSortedUniqueYears() {
            var items = List.of(
                    item(true, CATEGORY_DIGITAL, "格物平台", "项目", "10", 2025, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物平台", "项目", "20", null, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物平台", "项目", "-5", 2023, PROV_A, "广东省", T2),
                    item(true, CATEGORY_DIGITAL, "格物平台", "项目", "5", 2025, PROV_A, "广东省", T2));
            var result = calculate("HT-001", ExistingProjectState.absent(), items, Map.of());
            assertEquals(List.of(2023, 2025), result.revenueYears());
            assertEquals(4, result.effectiveEntryCount());
            assertEquals(0, new BigDecimal("0.003").compareTo(result.revenueTotal()));
        }

        @Test
        void filtersOnlyEffectiveNonZeroItemsIncludingNegativeOffsets() {
            assertTrue(isEffective(item(true, CATEGORY_DIGITAL, "格物平台", "项目A", "100.00", 2026, PROV_A, "广东省", T1)));
            assertTrue(isEffective(item(true, CATEGORY_DIGITAL, "格物平台", "项目A", "-50.25", 2026, PROV_A, "广东省", T1)));
            assertFalse(isEffective(item(false, CATEGORY_DIGITAL, "格物平台", "项目A", "100.00", 2026, PROV_A, "广东省", T1)));
            assertFalse(isEffective(item(true, CATEGORY_DIGITAL, "格物平台", "项目A", "0", 2026, PROV_A, "广东省", T1)));
            assertFalse(isEffective(item(true, CATEGORY_DIGITAL, "格物平台", "项目A", "0.000000000000000", 2026, PROV_A, "广东省", T1)));
            assertFalse(isEffective(item(true, CATEGORY_DIGITAL, "格物平台", "项目A", null, 2026, PROV_A, "广东省", T1)));
            assertFalse(isEffective(null));
        }

        @Test
        void contractWinsAndFallbackUsesTheSameNamespace() {
            for (String category : java.util.List.of("网络化","数字化","智能化")) {
                assertEquals(Optional.of(new SyncRef("CONTRACT","HT")),resolveSyncRef(category,"　HT\t","YW"));
                String limit = "😀".repeat(100);
                assertEquals(Optional.of(new SyncRef("CONTRACT",limit)),resolveSyncRef(category," -- ","　"+limit));
                assertTrue(resolveSyncRef(category,null," -- ").isEmpty());
                assertTrue(resolveSyncRef(category,limit+"1","YW").isEmpty());
                assertTrue(resolveSyncRef(category,"HT",limit+"1").isEmpty());
            }
            assertTrue(resolveSyncRef("其他","HT","YW").isEmpty());
        }
    }

    @Nested
    @DisplayName("四类产品映射与关键词兜底")
    class ProductMapping {

        @Test
        void mapsNetworkAndIntelligentDirectlyAndDigitalWithMappingThenFallback() {
            Map<String, String> enabledMappings = Map.of(
                    "云翼工业设备接入", PLATFORM_GEWU,
                    "格物定制数仓别名", PLATFORM_BIG_DATA);

            assertEquals(ProductBucket.NET5G, resolveProductBucket(CATEGORY_NETWORK, "任意产品", enabledMappings));
            assertEquals(ProductBucket.WANGWU, resolveProductBucket(CATEGORY_INTELLIGENT, "任意产品", enabledMappings));

            // 数字化优先命中启用映射（含别名覆盖关键词）
            assertEquals(ProductBucket.GEWU, resolveProductBucket(CATEGORY_DIGITAL, "云翼工业设备接入", enabledMappings));
            assertEquals(ProductBucket.BIG_DATA, resolveProductBucket(CATEGORY_DIGITAL, "格物定制数仓别名", enabledMappings));

            // 未命中启用映射时按关键词兜底：含“格物”->格物，其余->工业大数据
            assertEquals(ProductBucket.GEWU, resolveProductBucket(CATEGORY_DIGITAL, "格物工业互联网SaaS", enabledMappings));
            assertEquals(ProductBucket.BIG_DATA, resolveProductBucket(CATEGORY_DIGITAL, "工业数据治理平台", enabledMappings));
            assertEquals(ProductBucket.BIG_DATA, resolveProductBucket(CATEGORY_DIGITAL, null, Map.of()));
        }
    }

    @Nested
    @DisplayName("15位小数零截断换算与跨年全生命周期累计")
    class PrecisionAndLifecycle {

        @Test
        void convertsFifteenDecimalYuanToWanWithoutAnyTruncation() {
            BigDecimal yuan = new BigDecimal("123456.123456789012345");
            BigDecimal wan = yuanToWan(yuan);
            assertEquals(new BigDecimal("12.3456123456789012345"), wan);
            assertEquals(19, wan.scale());

            // 极小尾数按元累加后再换算，严禁提前四舍五入
            List<RevenueItem> items = List.of(
                    item(true, CATEGORY_DIGITAL, "格物网关", "高精度项目", "100000.000000000000001", 2025, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物网关", "高精度项目", "200000.000000000000002", 2026, PROV_A, "广东省", T2));
            SyncResult result = calculate("HT-001", ExistingProjectState.absent(), items, Map.of());

            assertEquals(2, result.effectiveEntryCount());
            assertEquals(new BigDecimal("30.0000000000000000003"), result.revenueGewu());
            assertEquals(new BigDecimal("30.0000000000000000003"), result.revenueTotal());
            assertEquals(List.of(2025, 2026), result.revenueYears());
        }

        @Test
        void accumulatesAcrossYearsAndAllowsCompletionRateAboveOneHundredPercent() {
            ContractAmounts contract = new ContractAmounts(
                    new BigDecimal("120.00"),
                    new BigDecimal("50.00"),
                    new BigDecimal("50.00"),
                    BigDecimal.ZERO,
                    BigDecimal.ZERO); // 四类签约总额 = 100.00 万元
            ExistingProjectState existing = new ExistingProjectState(
                    true, false, true, false,
                    "合同项目名", "合同项目名", null, null,
                    PROV_A, "广东省", contract);

            List<RevenueItem> items = List.of(
                    item(true, CATEGORY_NETWORK, "专网", "计收名1", "600000", 2025, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物平台", "计收名2", "650000", 2026, PROV_A, "广东省", T2),
                    item(false, CATEGORY_INTELLIGENT, "万悟", "待审批忽略", "999999", 2026, PROV_A, "广东省", T2),
                    item(true, CATEGORY_INTELLIGENT, "万悟", "零元忽略", "0.00", 2026, PROV_A, "广东省", T2));

            SyncResult result = calculate("HT-001", existing, items, Map.of());

            assertEquals(2, result.effectiveEntryCount());
            assertEquals(0, new BigDecimal("60").compareTo(result.revenueNet5g()));
            assertEquals(0, new BigDecimal("65").compareTo(result.revenueGewu()));
            assertEquals(0, new BigDecimal("125").compareTo(result.revenueTotal()));
            assertEquals(STATUS_COMPLETED, result.revenueStatus());
            assertEquals(new BigDecimal("1.25000000"), result.completionRate());
            assertEquals(List.of(2025, 2026), result.revenueYears());
        }
    }

    @Nested
    @DisplayName("状态矩阵、负向冲销与自动软删边界")
    class StatusMatrixAndSoftDelete {

        @Test
        void roundsBothWanAmountsOnlyAfterApplyingTaxToTheContract() {
            var hundred = new BigDecimal("100");
            assertEquals(STATUS_PARTIAL, resolveRevenueStatus(new BigDecimal("93.994"), hundred));
            assertEquals(STATUS_COMPLETED, resolveRevenueStatus(new BigDecimal("93.995"), hundred));
            assertEquals(STATUS_COMPLETED, resolveRevenueStatus(new BigDecimal("94.005"), hundred));
            assertEquals(STATUS_COMPLETED, resolveRevenueStatus(new BigDecimal("0.945"), new BigDecimal("1.01")));
            assertEquals(STATUS_PARTIAL, resolveRevenueStatus(new BigDecimal("0.234"), new BigDecimal("0.25")));
            assertEquals(STATUS_NO_CONTRACT, resolveRevenueStatus(BigDecimal.ONE, BigDecimal.ZERO));
            assertEquals(STATUS_NO_CONTRACT, resolveRevenueStatus(BigDecimal.ONE, BigDecimal.ONE.negate()));
            assertEquals(new BigDecimal("0.93995000"), calculateCompletionRate(new BigDecimal("93.995"), hundred));
        }

        @Test
        void evaluatesStatusMatrixForWithContractAndWithoutContract() {
            BigDecimal contractTotal = new BigDecimal("100.00");

            // 有签约额
            assertEquals(STATUS_UNRECOGNIZED, resolveRevenueStatus(BigDecimal.ZERO, contractTotal));
            assertEquals(STATUS_PARTIAL, resolveRevenueStatus(new BigDecimal("93.9949999999999999999"), contractTotal));
            assertEquals(STATUS_COMPLETED, resolveRevenueStatus(new BigDecimal("100.00"), contractTotal));
            assertEquals(STATUS_COMPLETED, resolveRevenueStatus(new BigDecimal("150.00"), contractTotal));
            assertEquals(STATUS_ABNORMAL, resolveRevenueStatus(new BigDecimal("-0.0000000000000000001"), contractTotal));

            // 无签约额
            assertEquals(STATUS_UNRECOGNIZED, resolveRevenueStatus(BigDecimal.ZERO, null));
            assertEquals(STATUS_NO_CONTRACT, resolveRevenueStatus(new BigDecimal("0.0000000000000000001"), null));
            assertEquals(STATUS_ABNORMAL, resolveRevenueStatus(new BigDecimal("-1.00"), null));

            assertNull(calculateCompletionRate(new BigDecimal("50"), null));
            assertEquals(new BigDecimal("0.50000000"), calculateCompletionRate(new BigDecimal("50"), contractTotal));
        }

        @Test
        void retainsAutoCreatedProjectOnNetZeroOffsetAndNegativeNetButSoftDeletesWhenCountIsZero() {
            ExistingProjectState pureAuto = new ExistingProjectState(
                    true, true, false, false,
                    "自动项目", null, null, "自动项目",
                    PROV_A, "广东省", null);

            // 1. 正负冲销净额 = 0 但有效条数 = 2：保留并置未计收
            List<RevenueItem> netZeroItems = List.of(
                    item(true, CATEGORY_DIGITAL, "格物", "自动项目", "50000", 2026, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物", "自动项目", "-50000", 2026, PROV_A, "广东省", T2));
            SyncResult netZeroResult = calculate("HT-001", pureAuto, netZeroItems, Map.of());
            assertFalse(netZeroResult.shouldAutoSoftDelete());
            assertEquals(2, netZeroResult.effectiveEntryCount());
            assertEquals(0, BigDecimal.ZERO.compareTo(netZeroResult.revenueTotal()));
            assertEquals(STATUS_UNRECOGNIZED, netZeroResult.revenueStatus());
            assertNull(netZeroResult.completionRate());

            // 2. 净额 < 0：保留并置计收异常
            List<RevenueItem> negativeItems = List.of(
                    item(true, CATEGORY_DIGITAL, "格物", "自动项目", "-20000", 2026, PROV_A, "广东省", T2));
            SyncResult negativeResult = calculate("HT-001", pureAuto, negativeItems, Map.of());
            assertFalse(negativeResult.shouldAutoSoftDelete());
            assertEquals(STATUS_ABNORMAL, negativeResult.revenueStatus());

            // 3. 有效计收条数归 0：纯自动建项且未人工编辑 -> 自动软删
            SyncResult emptyResult = calculate("HT-001", pureAuto, List.of(), Map.of());
            assertTrue(emptyResult.shouldAutoSoftDelete());
            assertEquals(0, emptyResult.effectiveEntryCount());
            assertEquals(STATUS_UNRECOGNIZED, emptyResult.revenueStatus());

            // 4. 已人工编辑的自动建项在条数归 0 时保留
            ExistingProjectState editedAuto = new ExistingProjectState(
                    true, true, true, false,
                    "已编辑项目", null, null, "自动项目",
                    PROV_A, "广东省", null);
            assertFalse(calculate("HT-001", editedAuto, List.of(), Map.of()).shouldAutoSoftDelete());

            // 5. 非自动建项（人工/商机转入）在条数归 0 时保留
            ExistingProjectState manualProject = new ExistingProjectState(
                    true, false, false, false,
                    "商机转入项目", "商机转入项目", "商机名", null,
                    PROV_A, "广东省", new ContractAmounts(
                            new BigDecimal("100"), new BigDecimal("100"), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO));
            assertFalse(calculate("HT-001", manualProject, List.of(), Map.of()).shouldAutoSoftDelete());
        }
    }

    @Nested
    @DisplayName("名称锁定优先级与归属省分冲突判定")
    class NameLockAndAttribution {

        @Test
        void respectsNameLockedAndConfirmedNamePriority() {
            List<RevenueItem> items = List.of(
                    item(true, CATEGORY_DIGITAL, "格物", "旧计收名称", "10000", 2025, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物", "最新计收名称", "20000", 2026, PROV_A, "广东省", T2));

            // name_locked = true：严禁覆盖 unified_name，仅更新 revenue_name
            ExistingProjectState locked = new ExistingProjectState(
                    true, true, true, true,
                    "人工锁定名称", null, null, "旧计收名称",
                    PROV_A, "广东省", null);
            SyncResult lockedRes = calculate("HT-001", locked, items, Map.of());
            assertEquals("人工锁定名称", lockedRes.unifiedName());
            assertEquals("最新计收名称", lockedRes.revenueName());

            // 未锁定但有合同名/商机名：合同名优先于商机名与计收名
            ExistingProjectState withContractName = new ExistingProjectState(
                    true, false, false, false,
                    "合同正式名称", "合同正式名称", "商机名称", null,
                    PROV_A, "广东省", null);
            SyncResult contractNameRes = calculate("HT-001", withContractName, items, Map.of());
            assertEquals("合同正式名称", contractNameRes.unifiedName());
            assertEquals("最新计收名称", contractNameRes.revenueName());

            // 纯自动建项未锁定：采用最新有效计收名称
            SyncResult autoNameRes = calculate("HT-001", ExistingProjectState.absent(), items, Map.of());
            assertEquals("最新计收名称", autoNameRes.unifiedName());
            assertEquals("最新计收名称", autoNameRes.revenueName());
        }

        @Test
        void detectsAndClearsAttributionConflictAndPreservesConfirmedProvince() {
            List<RevenueItem> conflictingItems = List.of(
                    item(true, CATEGORY_DIGITAL, "格物", "项目A", "10000", 2025, PROV_A, "广东省", T1),
                    item(true, CATEGORY_DIGITAL, "格物", "项目A", "20000", 2026, PROV_B, "浙江省", T2));

            // 1. 纯自动建项：取最新生效认定省分（PROV_B），并标记归属冲突
            SyncResult autoConflict = calculate("HT-001", ExistingProjectState.absent(), conflictingItems, Map.of());
            assertTrue(autoConflict.attributionConflict());
            assertEquals(PROV_B, autoConflict.provinceId());
            assertEquals("浙江省", autoConflict.sourceProvince());

            // 2. 冲突消除（仅剩单省分有效计收）：attributionConflict 自动归 false
            List<RevenueItem> resolvedItems = List.of(
                    item(true, CATEGORY_DIGITAL, "格物", "项目A", "10000", 2025, PROV_A, "广东省", T1));
            ExistingProjectState existingAuto = new ExistingProjectState(
                    true, true, false, false,
                    "项目A", null, null, "项目A",
                    PROV_B, "浙江省", null);
            SyncResult resolved = calculate("HT-001", existingAuto, resolvedItems, Map.of());
            assertFalse(resolved.attributionConflict());
            assertEquals(PROV_A, resolved.provinceId());
            assertEquals("广东省", resolved.sourceProvince());

            // 3. 人工/商机确认归属省分：不被计收覆盖，但仍如实标记多省分冲突
            ExistingProjectState confirmed = new ExistingProjectState(
                    true, false, true, false,
                    "确认项目", "确认项目", null, null,
                    PROV_A, "广东省", null);
            SyncResult confirmedConflict = calculate("HT-001", confirmed, conflictingItems, Map.of());
            assertTrue(confirmedConflict.attributionConflict());
            assertEquals(PROV_A, confirmedConflict.provinceId());
            assertEquals("广东省", confirmedConflict.sourceProvince());
        }
    }
}
