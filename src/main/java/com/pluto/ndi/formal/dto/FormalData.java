package com.pluto.ndi.formal.dto;

import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import java.util.*;
import java.time.*;
import java.math.BigDecimal;
import jakarta.validation.constraints.*;

public final class FormalData {
    private FormalData() {}
    public record Scope(boolean national, Set<UUID> provinceIds, UUID city) {}
    public record Result(String status, UUID projectId, UUID approvalId, int affected, int skipped) {}
    public record Reference(List<ProvinceOption> provinces, List<CityOption> cities, Map<String,String> industries) {}
    public record NumberCheck(@Pattern(regexp="CONTRACT|BIZ") String refType,
                              @NotBlank String refNo) {
        public NumberCheck {
            if (refType==null || "BIZ".equals(refType)) refType="CONTRACT";
            refNo=RevenueReference.strip(refNo);
        }
    }
    public record Rename(@NotNull Long version, @NotBlank @Size(max=200) String unifiedName) {}
    public enum ProductFilter {
        NET5G, GEWU, BIG_DATA, WANGWU;

        public static Set<ProductFilter> parseAll(List<String> raw) {
            if (raw == null || raw.isEmpty()) return Set.of();
            var result = EnumSet.noneOf(ProductFilter.class);
            for (String entry : raw) {
                if (entry == null) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
                for (String token : entry.split(",", -1)) {
                    String trimmed = token.trim();
                    if (trimmed.isEmpty()) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
                    try {
                        result.add(ProductFilter.valueOf(trimmed));
                    } catch (IllegalArgumentException ex) {
                        throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
                    }
                }
            }
            return Collections.unmodifiableSet(result);
        }
    }

    public record Filter(String keyword, String revenueStatus, Integer signYear, Integer revenueYear,
                         UUID provinceId, String industryCode, Boolean benchmark, Boolean attributionConflict,
                         NumberStatus numberStatus, List<String> products) {
        public Filter(String keyword, String revenueStatus, Integer signYear, Integer revenueYear,
                      UUID provinceId, String industryCode, Boolean benchmark, Boolean attributionConflict,
                      NumberStatus numberStatus) {
            this(keyword, revenueStatus, signYear, revenueYear, provinceId, industryCode,
                    benchmark, attributionConflict, numberStatus, List.of());
        }

        public Set<ProductFilter> resolvedProducts() {
            return ProductFilter.parseAll(products);
        }
    }
    public enum NumberStatus { CONTRACT, BIZ_FALLBACK }
    public record ProductAmounts(String net5g, String gewu, String bigData, String wangwu) {
        public static ProductAmounts from(Products p) {
            if (p == null || p.total() == null) return null;
            return new ProductAmounts(p.net5g().toPlainString(), p.gewu().toPlainString(),
                    p.bigData().toPlainString(), p.wangwu().toPlainString());
        }
    }
    public record LinkedRevenueEntryItem(UUID entryId, String feeMonth, String category, String productName,
                                         String mappedPlatform, String attributionProvinceName,
                                         String recognizedAmountYuan, Instant recognizedAt) {}
    public record LinkedRevenueSummary(int effectiveEntryCount, boolean hasNegativeOffset,
                                       List<String> distinctProvinces, List<LinkedRevenueEntryItem> entries) {}
    public record Kpi(int year, long projectCount, BigDecimal contractTotal, BigDecimal fourProductTotal,
                      Products productBreakdown, BigDecimal revenueTotal, BigDecimal completionRate) {}
    public record Snapshot(FormalWrite data, String province, String city) {}
    public record Change(UUID projectId, Long baseVersion, Snapshot before, Snapshot after) {}
    public record Ticket(UUID id, String type, String status, UUID applicantId, String applicant,
                         Instant submittedAt, long version, List<Change> changes, FormalMerge.Payload merge,
                         String policyJson) {}
    public record ApprovalScope(String kind, UUID applicant, String policyJson,
                                boolean hasBefore, UUID beforeProvince, UUID beforeCity,
                                boolean hasAfter, UUID afterProvince, UUID afterCity) {}
    public record Diff(String field, String before, String after) {}
    public record BatchItem(String ref,String name,String action,BigDecimal amount) {}
    public record Approval(UUID id, long version, String type, String title, String refLabel, String province,
                           String applicant, Instant submittedAt, String status, String summary, boolean isBatch,
                           List<Diff> detailRows, List<BatchItem> batchItems, boolean canDecide,
                           String mergeReason, FormalMerge.Preview mergePreview) {}
}
