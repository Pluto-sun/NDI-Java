package com.pluto.ndi.projects.domain;

import java.util.List;
import com.pluto.ndi.shared.web.BusinessException;

public final class IndustryProduct {
    private IndustryProduct() {}

    public static final List<String> VALUES = List.of(
            "能源版", "化工版", "电子版", "轻工版", "矿山版", "汽车版", "装备版", "钢铁版", "其他");

    public static String optional(String value) {
        if (value == null || value.isBlank()) return null;
        if (!VALUES.contains(value.strip())) throw new BusinessException(ProjectErrorCode.INVALID_INDUSTRY_PRODUCT);
        return value.strip();
    }
}
