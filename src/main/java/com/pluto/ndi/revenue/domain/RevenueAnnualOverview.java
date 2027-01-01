package com.pluto.ndi.revenue.domain;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.pluto.ndi.revenue.util.RevenueAmountSerializer;
import java.math.BigDecimal;
import java.util.List;

/** API 金额单位为万元。 */
public record RevenueAnnualOverview(int year, int currentMonth, boolean nationalRevenue, String projectScope,
        int coveredProvinces, Money total, List<Month> months, List<Region> regions, Gewu gewu, List<Conflict> conflicts,
        List<Region> nationalProvinces, List<String> authorizedProvinces, List<Integer> availableYears) {
    public record Money(
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal network,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal digital,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal intelligent,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal total) {}
    public record Products(
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal net5g,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal gewu,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal bigData,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal wangwu) {}
    public record Month(int month, boolean occurred, Money money) {}
    public record Region(String key, String name, String adcode, boolean geographic, boolean organization,
            boolean hasRevenue, List<Month> months, Money total, Gewu gewu,
            @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
            Products products) {}
    public record Gewu(long signedCount, long recognizedCount, long countGap,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal signedAmount,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal recognizedAmount,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal amountGap,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal countGapRate,
            @JsonSerialize(using = RevenueAmountSerializer.class) BigDecimal amountGapRate) {}
    public record Conflict(String contract, List<String> regions) {}
}
