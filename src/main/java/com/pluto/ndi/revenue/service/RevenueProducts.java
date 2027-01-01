package com.pluto.ndi.revenue.service;

import com.pluto.ndi.formal.service.FormalProductRules;
import com.pluto.ndi.revenue.domain.RevenueAnnualOverview.Products;
import java.math.BigDecimal;
import java.util.*;

final class RevenueProducts {
    private final FormalProductRules rules;
    private final Map<String, BigDecimal> yuan = new HashMap<>();

    RevenueProducts(FormalProductRules rules) {
        this.rules = rules;
    }

    void add(String category, String product, BigDecimal amount) {
        if (category == null || !Set.of("网络化", "智能化", "数字化").contains(category.strip())) return;
        yuan.merge(rules.bucket(category.strip(), product), amount, BigDecimal::add);
    }

    private BigDecimal amount(String key) {
        return yuan.getOrDefault(key, BigDecimal.ZERO).movePointLeft(4);
    }

    Products view() {
        return new Products(amount("NET5G"), amount("GEWU"), amount("BIG_DATA"), amount("WANGWU"));
    }
}
