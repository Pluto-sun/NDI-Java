package com.pluto.ndi.shared.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.audit.mapper.AuditEventMapper;
import com.pluto.ndi.shared.web.RequestCorrelationFilter;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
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
        events.insert(actorId, resourceType, resourceId, event, sanitizer.detail(detail), clock.instant(),
                AuditClassification.of(resourceType, event), summary, target, AuditClientIp.current(),
                RequestCorrelationFilter.currentRequestId().orElse(null));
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
