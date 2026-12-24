package com.pluto.ndi.formal.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** 正式项目计收同步与历史回填内部数据模型（供 mapper/service/controller 共享）。 */
public final class FormalRevenueSyncDtos {
    private FormalRevenueSyncDtos() {}

    public record FormalProjectSyncRow(
            UUID id,
            String refType,
            String refNo,
            long versionNo,
            boolean autoCreated,
            boolean manuallyEdited,
            boolean nameLocked,
            String unifiedName,
            String contractName,
            String opportunityName,
            String revenueName,
            UUID provinceId,
            String sourceProvince,
            String sourceOrg,
            BigDecimal contractAmount,
            BigDecimal net5g,
            BigDecimal gewu,
            BigDecimal bigData,
            BigDecimal wangwu,
            BigDecimal revenueTotal,
            BigDecimal revenueNet5g,
            BigDecimal revenueGewu,
            BigDecimal revenueBigData,
            BigDecimal revenueWangwu,
            String revenueStatus,
            String revenueYearsJson,
            boolean attributionConflict,
            int revenueEntryCount) {}

    public record RevenueSyncSourceRow(
            UUID entryId,
            String feeMonth,
            Integer revenueYear,
            String category,
            String contractNo,
            String bizNo,
            String syncRefType,
            String syncRefNo,
            String productName,
            String projectName,
            String sourceProvinceField,
            String sourceOrgField,
            BigDecimal recognizedAmountYuan,
            Instant recognizedAt,
            Instant effectiveAt,
            UUID attributionProvinceId,
            String attributionProvinceName) {}

    public record BackfillSkippedItem(
            UUID entryId,
            String feeMonth,
            String category,
            String contractNo,
            String businessNo,
            String reasonCode,
            String reasonMessage) {}

    public record RevenueBackfillReport(
            UUID runId,
            String triggerMode,
            String status,
            Instant startedAt,
            Instant finishedAt,
            int scannedCount,
            int syncedProjectCount,
            int createdProjectCount,
            int updatedProjectCount,
            int skippedCount,
            List<BackfillSkippedItem> skippedItems) {}
}
