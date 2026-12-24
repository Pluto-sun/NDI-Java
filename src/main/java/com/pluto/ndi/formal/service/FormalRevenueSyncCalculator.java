package com.pluto.ndi.formal.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * 正式项目计收同步纯业务逻辑计算器（无 Spring 依赖）。
 * 所有金额按元全量 BigDecimal 汇总后再无损换算万元（至少保留 19 位小数，零截断、不提前四舍五入）。
 */
public final class FormalRevenueSyncCalculator {

    public static final String REF_TYPE_CONTRACT = "CONTRACT";
    public static final String REF_TYPE_BIZ = "BIZ";

    public static final String CATEGORY_NETWORK = "网络化";
    public static final String CATEGORY_DIGITAL = "数字化";
    public static final String CATEGORY_INTELLIGENT = "智能化";

    public static final String PLATFORM_GEWU = "格物工业互联网平台";
    public static final String PLATFORM_BIG_DATA = "工业大数据平台";

    public static final String STATUS_UNRECOGNIZED = "未计收";
    public static final String STATUS_PARTIAL = "部分计收";
    public static final String STATUS_COMPLETED = "计收完成";
    public static final String STATUS_NO_CONTRACT = "已计收（无签约额）";
    public static final String STATUS_ABNORMAL = "计收异常";

    public static final int WAN_SCALE = 19;
    public static final int COMPLETION_RATE_SCALE = 8;

    private static final String EMPTY_PLACEHOLDER = "--";
    private static final String GEWU_KEYWORD = "格物";

    private FormalRevenueSyncCalculator() {}

    public enum ProductBucket {
        NET5G, GEWU, BIG_DATA, WANGWU
    }

    public record SyncRef(String refType, String refNo) {}

    public record RevenueItem(
            boolean effectiveRecognized,
            String category,
            String contractNo,
            String bizNo,
            String productName,
            String projectName,
            BigDecimal recognizedAmountYuan,
            Integer revenueYear,
            UUID provinceId,
            String sourceProvince,
            Instant effectiveAt) {}

    public record ContractAmounts(
            BigDecimal contractAmount,
            BigDecimal net5g,
            BigDecimal gewu,
            BigDecimal bigData,
            BigDecimal wangwu) {

        public boolean hasContract() {
            return contractAmount != null && net5g != null && gewu != null && bigData != null && wangwu != null;
        }

        public BigDecimal fourProductTotal() {
            if (!hasContract()) {
                return null;
            }
            return net5g.add(gewu).add(bigData).add(wangwu);
        }
    }

    public record ExistingProjectState(
            boolean exists,
            boolean autoCreated,
            boolean manuallyEdited,
            boolean nameLocked,
            String unifiedName,
            String contractName,
            String opportunityName,
            String revenueName,
            UUID provinceId,
            String sourceProvince,
            ContractAmounts contractAmounts) {

        public static ExistingProjectState absent() {
            return new ExistingProjectState(
                    false, true, false, false, null, null, null, null, null, null, null);
        }
    }

    public record SyncResult(
            int effectiveEntryCount,
            BigDecimal revenueTotal,
            BigDecimal revenueNet5g,
            BigDecimal revenueGewu,
            BigDecimal revenueBigData,
            BigDecimal revenueWangwu,
            String revenueStatus,
            BigDecimal completionRate,
            List<Integer> revenueYears,
            String unifiedName,
            String revenueName,
            UUID provinceId,
            String sourceProvince,
            boolean attributionConflict,
            boolean shouldAutoSoftDelete) {}

    public static boolean isEffective(RevenueItem item) {
        return item != null
                && item.effectiveRecognized()
                && item.recognizedAmountYuan() != null
                && item.recognizedAmountYuan().compareTo(BigDecimal.ZERO) != 0;
    }

    public static Optional<SyncRef> resolveSyncRef(String category, String contractNo, String bizNo) {
        String normalizedCategory = normalizeText(category);
        if (normalizedCategory == null) {
            return Optional.empty();
        }
        return switch (normalizedCategory) {
            case CATEGORY_NETWORK -> Optional.ofNullable(normalizeRefNo(bizNo))
                    .map(refNo -> new SyncRef(REF_TYPE_BIZ, refNo));
            case CATEGORY_DIGITAL, CATEGORY_INTELLIGENT -> Optional.ofNullable(normalizeRefNo(contractNo))
                    .map(refNo -> new SyncRef(REF_TYPE_CONTRACT, refNo));
            default -> Optional.empty();
        };
    }

    public static ProductBucket resolveProductBucket(
            String category, String productName, Map<String, String> enabledDigitalMappings) {
        String normalizedCategory = normalizeText(category);
        if (CATEGORY_NETWORK.equals(normalizedCategory)) {
            return ProductBucket.NET5G;
        }
        if (CATEGORY_INTELLIGENT.equals(normalizedCategory)) {
            return ProductBucket.WANGWU;
        }
        if (CATEGORY_DIGITAL.equals(normalizedCategory)) {
            String mappedPlatform = lookupDigitalPlatform(productName, enabledDigitalMappings);
            if (PLATFORM_GEWU.equals(mappedPlatform)) {
                return ProductBucket.GEWU;
            }
            if (PLATFORM_BIG_DATA.equals(mappedPlatform)) {
                return ProductBucket.BIG_DATA;
            }
            return productName != null && productName.contains(GEWU_KEYWORD)
                    ? ProductBucket.GEWU
                    : ProductBucket.BIG_DATA;
        }
        throw new IllegalArgumentException("Unsupported revenue category: " + category);
    }

    /**
     * 元 -> 万元无损换算（÷10000），至少保留 19 位小数，严禁提前四舍五入。
     */
    public static BigDecimal yuanToWan(BigDecimal yuan) {
        if (yuan == null) {
            return BigDecimal.ZERO.setScale(WAN_SCALE, RoundingMode.UNNECESSARY);
        }
        BigDecimal wan = yuan.movePointLeft(4);
        return wan.scale() < WAN_SCALE ? wan.setScale(WAN_SCALE, RoundingMode.UNNECESSARY) : wan;
    }

    public static String resolveRevenueStatus(BigDecimal revenueTotalWan, BigDecimal fourProductContractWan) {
        int cmpZero = revenueTotalWan.compareTo(BigDecimal.ZERO);
        if (cmpZero < 0) {
            return STATUS_ABNORMAL;
        }
        if (cmpZero == 0) {
            return STATUS_UNRECOGNIZED;
        }
        if (fourProductContractWan == null || fourProductContractWan.compareTo(BigDecimal.ZERO) <= 0) {
            return STATUS_NO_CONTRACT;
        }
        return revenueTotalWan.compareTo(fourProductContractWan) >= 0 ? STATUS_COMPLETED : STATUS_PARTIAL;
    }

    public static BigDecimal calculateCompletionRate(BigDecimal revenueTotalWan, BigDecimal fourProductContractWan) {
        if (fourProductContractWan == null || fourProductContractWan.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }
        return revenueTotalWan.divide(fourProductContractWan, COMPLETION_RATE_SCALE, RoundingMode.HALF_UP);
    }

    public static boolean shouldAutoSoftDelete(ExistingProjectState existing, int effectiveEntryCount) {
        return existing != null
                && existing.exists()
                && existing.autoCreated()
                && !existing.manuallyEdited()
                && effectiveEntryCount == 0;
    }

    public static SyncResult calculate(
            String fallbackRefNo,
            ExistingProjectState existingState,
            List<RevenueItem> allItems,
            Map<String, String> enabledDigitalMappings) {
        ExistingProjectState existing = existingState == null ? ExistingProjectState.absent() : existingState;
        List<RevenueItem> effectiveItems = allItems == null
                ? List.of()
                : allItems.stream().filter(FormalRevenueSyncCalculator::isEffective).toList();

        BigDecimal net5gYuan = BigDecimal.ZERO;
        BigDecimal gewuYuan = BigDecimal.ZERO;
        BigDecimal bigDataYuan = BigDecimal.ZERO;
        BigDecimal wangwuYuan = BigDecimal.ZERO;

        for (RevenueItem item : effectiveItems) {
            ProductBucket bucket = resolveProductBucket(item.category(), item.productName(), enabledDigitalMappings);
            BigDecimal amount = item.recognizedAmountYuan();
            switch (bucket) {
                case NET5G -> net5gYuan = net5gYuan.add(amount);
                case GEWU -> gewuYuan = gewuYuan.add(amount);
                case BIG_DATA -> bigDataYuan = bigDataYuan.add(amount);
                case WANGWU -> wangwuYuan = wangwuYuan.add(amount);
            }
        }

        BigDecimal totalYuan = net5gYuan.add(gewuYuan).add(bigDataYuan).add(wangwuYuan);
        BigDecimal revenueNet5g = yuanToWan(net5gYuan);
        BigDecimal revenueGewu = yuanToWan(gewuYuan);
        BigDecimal revenueBigData = yuanToWan(bigDataYuan);
        BigDecimal revenueWangwu = yuanToWan(wangwuYuan);
        BigDecimal revenueTotal = yuanToWan(totalYuan);

        BigDecimal contractFourTotal = existing.contractAmounts() == null
                ? null
                : existing.contractAmounts().fourProductTotal();
        String revenueStatus = resolveRevenueStatus(revenueTotal, contractFourTotal);
        BigDecimal completionRate = calculateCompletionRate(revenueTotal, contractFourTotal);

        List<Integer> revenueYears = effectiveItems.stream()
                .map(RevenueItem::revenueYear)
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();

        String latestRevenueName = resolveLatestRevenueName(effectiveItems);
        String resolvedRevenueName = latestRevenueName != null ? latestRevenueName : normalizeText(existing.revenueName());
        String resolvedUnifiedName = resolveUnifiedName(existing, latestRevenueName, fallbackRefNo);

        Set<UUID> distinctProvinces = new LinkedHashSet<>();
        for (RevenueItem item : effectiveItems) {
            if (item.provinceId() != null) {
                distinctProvinces.add(item.provinceId());
            }
        }
        boolean attributionConflict = distinctProvinces.size() >= 2;
        Attribution attribution = resolveAttribution(existing, effectiveItems);
        boolean autoSoftDelete = shouldAutoSoftDelete(existing, effectiveItems.size());

        return new SyncResult(
                effectiveItems.size(),
                revenueTotal,
                revenueNet5g,
                revenueGewu,
                revenueBigData,
                revenueWangwu,
                revenueStatus,
                completionRate,
                revenueYears,
                resolvedUnifiedName,
                resolvedRevenueName,
                attribution.provinceId(),
                attribution.sourceProvince(),
                attributionConflict,
                autoSoftDelete);
    }

    private record Attribution(UUID provinceId, String sourceProvince) {}

    private static Attribution resolveAttribution(ExistingProjectState existing, List<RevenueItem> effectiveItems) {
        boolean hasConfirmedAttribution = existing.exists()
                && (!existing.autoCreated() || existing.manuallyEdited())
                && existing.provinceId() != null;
        if (hasConfirmedAttribution) {
            return new Attribution(existing.provinceId(), existing.sourceProvince());
        }
        RevenueItem latestWithProvince = findLatest(effectiveItems, item -> item.provinceId() != null);
        if (latestWithProvince != null) {
            return new Attribution(latestWithProvince.provinceId(), latestWithProvince.sourceProvince());
        }
        return new Attribution(existing.provinceId(), existing.sourceProvince());
    }

    private static String resolveUnifiedName(
            ExistingProjectState existing, String latestRevenueName, String fallbackRefNo) {
        if (existing.exists() && existing.nameLocked()) {
            return existing.unifiedName();
        }
        String preferredConfirmedName = firstNonBlank(existing.contractName(), existing.opportunityName());
        if (preferredConfirmedName != null) {
            return preferredConfirmedName;
        }
        boolean hasConfirmedManualName = existing.exists()
                && (!existing.autoCreated() || existing.manuallyEdited())
                && normalizeText(existing.unifiedName()) != null;
        if (hasConfirmedManualName) {
            return existing.unifiedName();
        }
        return firstNonBlank(latestRevenueName, existing.unifiedName(), existing.revenueName(), fallbackRefNo);
    }

    private static String resolveLatestRevenueName(List<RevenueItem> effectiveItems) {
        RevenueItem latestWithName = findLatest(effectiveItems, item -> normalizeText(item.projectName()) != null);
        return latestWithName == null ? null : normalizeText(latestWithName.projectName());
    }

    private static RevenueItem findLatest(
            List<RevenueItem> items, java.util.function.Predicate<RevenueItem> predicate) {
        Comparator<Instant> timeOrder = Comparator.nullsFirst(Comparator.naturalOrder());
        RevenueItem best = null;
        for (RevenueItem item : items) {
            if (!predicate.test(item)) {
                continue;
            }
            if (best == null || timeOrder.compare(item.effectiveAt(), best.effectiveAt()) >= 0) {
                best = item;
            }
        }
        return best;
    }

    private static String lookupDigitalPlatform(String productName, Map<String, String> enabledDigitalMappings) {
        if (productName == null || enabledDigitalMappings == null || enabledDigitalMappings.isEmpty()) {
            return null;
        }
        String exact = enabledDigitalMappings.get(productName);
        if (exact != null) {
            return exact;
        }
        String trimmed = productName.trim();
        return trimmed.isEmpty() ? null : enabledDigitalMappings.get(trimmed);
    }

    private static String normalizeRefNo(String raw) {
        String trimmed = normalizeText(raw);
        if (trimmed == null || EMPTY_PLACEHOLDER.equals(trimmed)) {
            return null;
        }
        return trimmed;
    }

    private static String normalizeText(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            String normalized = normalizeText(candidate);
            if (normalized != null) {
                return normalized;
            }
        }
        return null;
    }
}
