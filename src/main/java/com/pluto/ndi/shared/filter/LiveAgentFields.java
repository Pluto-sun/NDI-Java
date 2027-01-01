package com.pluto.ndi.shared.filter;

import java.util.Set;

/** 仅用于兼容已上线智能体的旧请求、配置和历史记录。 */
public final class LiveAgentFields {
    private LiveAgentFields() {}

    public static final Set<String> RETIRED = Set.of(
            "是否计收", "是否在计收表中出现", "是否在子辉的计收表出现", "是否同步到计收表");

    public static boolean retired(String field) {
        return field != null && RETIRED.contains(field);
    }
}
