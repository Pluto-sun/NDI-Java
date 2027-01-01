package com.pluto.ndi.shared.audit;

import java.util.UUID;
import java.time.Instant;
import java.util.function.BiFunction;

/** 业务域注册已鉴权的详情服务。参数依次为当前访问者、业务记录，禁止传入日志操作人。 */
public record AuditReader(String resourceType, BiFunction<UUID, UUID, Object> read,
                          BiFunction<String, Instant, UUID> resolveNumber) {
    public AuditReader(String resourceType, BiFunction<UUID, UUID, Object> read) {
        this(resourceType, read, (number, occurredAt) -> null);
    }
}
