package com.pluto.ndi.formal.service;

import java.util.Map;
import org.springframework.modulith.NamedInterface;

/** 本次报表共用一份启用中的数字化映射。 */
@NamedInterface("gewu-report")
public record FormalProductRules(Map<String, String> mappings) {
    public FormalProductRules {
        mappings = Map.copyOf(mappings);
    }

    public String bucket(String category, String product) {
        return FormalRevenueSyncCalculator.resolveProductBucket(category, product, mappings).name();
    }
}
