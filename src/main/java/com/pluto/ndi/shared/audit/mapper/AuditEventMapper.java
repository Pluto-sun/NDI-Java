package com.pluto.ndi.shared.audit.mapper;

import com.pluto.ndi.shared.audit.AuditClassification;
import com.pluto.ndi.shared.audit.AuditSanitizer;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class AuditEventMapper {
    private final JdbcTemplate jdbc;

    public AuditEventMapper(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    private record Snapshot(String name, String login, String roles) {}
    private static final Snapshot EMPTY = new Snapshot(null, null, null);

    private Snapshot snapshot(UUID actor) {
        if (actor == null) return EMPTY;
        return jdbc.query("""
                SELECT u.display_name, u.login_name,
                       GROUP_CONCAT(r.role_code ORDER BY r.role_code SEPARATOR ',') AS roles
                FROM identity_user_account u LEFT JOIN identity_user_role r ON r.user_id=u.id
                WHERE u.id=UUID_TO_BIN(?) GROUP BY u.id, u.display_name, u.login_name
                """, (rs, index) -> new Snapshot(rs.getString(1), rs.getString(2), rs.getString(3)),
                actor.toString()).stream().findFirst().orElse(EMPTY);
    }

    public void insert(UUID actor, String resource, UUID id, String event, String detail, Instant now,
            AuditClassification category, String summary, String target, String ip, String requestId) {
        var user = snapshot(actor);
        jdbc.update("""
                INSERT INTO system_audit_event (id, actor_id, resource_type, resource_id, event_type, detail,
                    occurred_at, module, action_type, result, summary, target_label, client_ip,
                    actor_name_snapshot, actor_login_snapshot, actor_roles_snapshot, request_id)
                VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, UUID_TO_BIN(?), ?, CAST(? AS JSON),
                    FROM_UNIXTIME(?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID().toString(), actor == null ? null : actor.toString(), resource,
                id == null ? null : id.toString(), event, detail,
                BigDecimal.valueOf(now.getEpochSecond()).add(BigDecimal.valueOf(now.getNano(), 9)),
                category.module(), category.actionType(), category.result(), AuditSanitizer.text(summary, 512),
                AuditSanitizer.text(target, 256), ip, AuditSanitizer.text(user.name(), 128),
                AuditSanitizer.text(user.login(), 100), AuditSanitizer.text(user.roles(), 1024), requestId);
    }
}
