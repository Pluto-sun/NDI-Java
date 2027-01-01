package com.pluto.ndi.shared.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.audit.mapper.AuditEventMapper;
import com.pluto.ndi.shared.web.RequestCorrelationFilter;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 调用方只传业务摘要，不传原始请求、凭证或异常。 */
@Service
public class AuditWriter {
    private final AuditEventMapper events;
    private final AuditSanitizer sanitizer;
    private final Clock clock;

    public AuditWriter(AuditEventMapper events, ObjectMapper json, Clock clock) {
        this.events = events;
        this.sanitizer = new AuditSanitizer(json);
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID actorId, String resourceType, UUID resourceId, String event, Map<String, ?> detail) {
        var group = ACTIVE.get();
        if (group != null) {
            group.counts.merge(event, 1, Integer::sum);
            return;
        }
        String target = resourceId == null ? null : resourceId.toString();
        for (String key : new String[]{"targetLabel", "projectNo", "contractNo", "mergeNo", "loginName"}) {
            if (detail.get(key) instanceof String value && !value.isBlank()) {
                target = value;
                break;
            }
        }
        String summary = event;
        if (detail.get("summary") instanceof String value && !value.isBlank()) summary = value;
        else if (detail.get("importedRows") instanceof Number count) summary = "批量导入 " + count + " 条";
        else if (detail.get("deleted") instanceof Number count) summary = "批量删除 " + count + " 条";
        else if (detail.get("count") instanceof Number count) summary = event + " " + count + " 条";
        events.insert(actorId, resourceType, resourceId, event, sanitizer.detail(detail), clock.instant(),
                AuditClassification.of(resourceType, event), summary, target, AuditClientIp.current(),
                RequestCorrelationFilter.currentRequestId().orElse(null));
    }

    /** 仅包裹本命令同步调用的行处理。独立事务挂起外层标记，异常也必须恢复。 */
    private static final ThreadLocal<Aggregation> ACTIVE = new ThreadLocal<>();

    private static final class Aggregation implements TransactionSynchronization {
        private final Map<String, Integer> counts = new java.util.LinkedHashMap<>();
        private boolean suspended;
        @Override public void suspend() { suspended = ACTIVE.get() == this; if (suspended) ACTIVE.remove(); }
        @Override public void resume() { if (suspended) ACTIVE.set(this); }
        @Override public void afterCompletion(int status) { ACTIVE.remove(); }
    }

    public static Map<String, Integer> aggregate(Runnable rows) {
        return aggregate(() -> {
            rows.run();
            return Map.copyOf(ACTIVE.get().counts);
        });
    }

    public static <T> T aggregate(Supplier<T> rows) {
        if (ACTIVE.get() != null) return rows.get();
        var marker = new Aggregation();
        if (TransactionSynchronizationManager.isSynchronizationActive())
            TransactionSynchronizationManager.registerSynchronization(marker);
        ACTIVE.set(marker);
        try {
            return rows.get();
        } finally {
            ACTIVE.remove();
        }
    }

    /** 离线恢复可能面向未迁移的旧库，只生成安全摘要，不使用当前应用的数据源。 */
    public static String restoreDetail(String operator, String checksum, int sessions, int backups) {
        return new AuditSanitizer(new ObjectMapper()).detail(Map.of(
                "operator", java.util.Objects.toString(operator, ""), "sha256", checksum,
                "invalidatedLoginCount", sessions, "interruptedBackups", backups));
    }

    public enum LoginFailure { INVALID_CREDENTIALS, ACCOUNT_DISABLED, PASSWORD_NOT_SET }

    /** 身份服务经 Spring 代理调用，不关联账号表，也不继承请求标识。 */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void loginFailed(String attemptedLogin, LoginFailure reason) {
        events.insert(null, "IDENTITY_ACCOUNT", null, "IDENTITY_LOGIN_FAILED",
                sanitizer.detail(Map.of("reason", reason.name())), clock.instant(),
                AuditClassification.of("IDENTITY_ACCOUNT", "IDENTITY_LOGIN_FAILED"), reason.name(),
                AuditSanitizer.text(attemptedLogin, 100), AuditClientIp.current(), null);
    }
}
