package com.pluto.ndi.identity.mapper;

import com.pluto.ndi.identity.dto.ApprovalPolicySnapshot;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** 审批策略表（approval_policy_config / rule / target）数据访问。 */
@Repository
public class ApprovalPolicyMapper {

    private final JdbcTemplate jdbc;

    public ApprovalPolicyMapper(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Header(long version, Instant updatedAt, String updatedBy) {}

    public record RuleRow(
            String operationType,
            String initiatorRoleCode,
            String mode,
            String targetType) {}

    public record TargetRow(
            String operationType,
            String initiatorRoleCode,
            String targetType,
            String targetRoleCode,
            UUID targetAccountId) {}

    public record AccountRow(
            UUID id,
            String loginName,
            String displayName,
            String provinceName,
            String cityName,
            boolean enabled) {}

    public Header header() {
        return jdbc.queryForObject("""
                SELECT c.version, c.updated_at, COALESCE(u.display_name, '系统初始化') AS updated_by
                FROM approval_policy_config c
                LEFT JOIN identity_user_account u ON u.id = c.updated_by
                WHERE c.id = 1
                """, (rs, row) -> new Header(
                rs.getLong("version"),
                rs.getTimestamp("updated_at").toInstant(),
                rs.getString("updated_by")));
    }

    public long lockVersion() {
        Long version = jdbc.queryForObject(
                "SELECT version FROM approval_policy_config WHERE id = 1 FOR UPDATE",
                Long.class);
        if (version == null) {
            throw new IllegalStateException("approval_policy_config singleton row missing");
        }
        return version;
    }

    public List<RuleRow> findAllRules() {
        return jdbc.query("""
                SELECT operation_type, initiator_role_code, mode, target_type
                FROM approval_policy_rule
                """, (rs, row) -> new RuleRow(
                rs.getString("operation_type"),
                rs.getString("initiator_role_code"),
                rs.getString("mode"),
                rs.getString("target_type")));
    }

    public List<TargetRow> findAllTargets() {
        return jdbc.query("""
                SELECT operation_type, initiator_role_code, target_type, target_role_code,
                       BIN_TO_UUID(target_account_id) AS target_account_id
                FROM approval_policy_target
                ORDER BY operation_type, initiator_role_code, target_role_code, target_account_id
                """, (rs, row) -> {
            String accountId = rs.getString("target_account_id");
            return new TargetRow(
                    rs.getString("operation_type"),
                    rs.getString("initiator_role_code"),
                    rs.getString("target_type"),
                    rs.getString("target_role_code"),
                    accountId == null ? null : UUID.fromString(accountId));
        });
    }

    public List<RuleRow> findRulesByOperation(String operationType) {
        return jdbc.query("""
                SELECT operation_type, initiator_role_code, mode, target_type
                FROM approval_policy_rule
                WHERE operation_type = ?
                """, (rs, row) -> new RuleRow(
                rs.getString("operation_type"),
                rs.getString("initiator_role_code"),
                rs.getString("mode"),
                rs.getString("target_type")), operationType);
    }

    public List<TargetRow> findTargetsByOperation(String operationType) {
        return jdbc.query("""
                SELECT operation_type, initiator_role_code, target_type, target_role_code,
                       BIN_TO_UUID(target_account_id) AS target_account_id
                FROM approval_policy_target
                WHERE operation_type = ?
                ORDER BY initiator_role_code, target_role_code, target_account_id
                """, (rs, row) -> {
            String accountId = rs.getString("target_account_id");
            return new TargetRow(
                    rs.getString("operation_type"),
                    rs.getString("initiator_role_code"),
                    rs.getString("target_type"),
                    rs.getString("target_role_code"),
                    accountId == null ? null : UUID.fromString(accountId));
        }, operationType);
    }

    public List<AccountRow> listAccounts() {
        return jdbc.query("""
                SELECT BIN_TO_UUID(a.id) AS id, a.login_name, a.display_name, a.enabled,
                       p.province_name, c.city_name
                FROM identity_user_account a
                LEFT JOIN organization_province p ON p.id = a.province_id
                LEFT JOIN organization_city c ON c.id = a.city_id
                ORDER BY a.enabled DESC, a.display_name ASC, a.login_name ASC
                """, (rs, row) -> new AccountRow(
                UUID.fromString(rs.getString("id")),
                rs.getString("login_name"),
                rs.getString("display_name"),
                rs.getString("province_name"),
                rs.getString("city_name"),
                rs.getBoolean("enabled")));
    }

    public Map<UUID, List<String>> findAllUserRoles() {
        var result = new LinkedHashMap<UUID, List<String>>();
        jdbc.query("""
                SELECT BIN_TO_UUID(user_id) AS user_id, role_code
                FROM identity_user_role
                ORDER BY user_id, role_code
                """, rs -> {
            UUID userId = UUID.fromString(rs.getString("user_id"));
            result.computeIfAbsent(userId, ignored -> new ArrayList<>()).add(rs.getString("role_code"));
        });
        return result;
    }

    public Map<UUID, Boolean> findAccountEnabledStates(Collection<UUID> accountIds) {
        if (accountIds == null || accountIds.isEmpty()) {
            return Map.of();
        }
        var unique = accountIds.stream().distinct().toList();
        String placeholders = String.join(", ", Collections.nCopies(unique.size(), "UUID_TO_BIN(?)"));
        Object[] args = unique.stream().map(UUID::toString).toArray();
        var states = new LinkedHashMap<UUID, Boolean>();
        jdbc.query(
                "SELECT BIN_TO_UUID(id) AS id, enabled FROM identity_user_account WHERE id IN (" + placeholders + ")",
                rs -> {
                    states.put(UUID.fromString(rs.getString("id")), rs.getBoolean("enabled"));
                },
                args);
        return states;
    }

    public void replaceAll(List<ApprovalPolicySnapshot.Rule> rules, UUID actor, Instant at) {
        jdbc.update("DELETE FROM approval_policy_target");
        jdbc.update("DELETE FROM approval_policy_rule");
        jdbc.batchUpdate(
                """
                INSERT INTO approval_policy_rule (operation_type, initiator_role_code, mode, target_type)
                VALUES (?, ?, ?, ?)
                """,
                rules,
                rules.size(),
                (ps, rule) -> {
                    ps.setString(1, rule.operationType().name());
                    ps.setString(2, rule.initiatorRoleCode());
                    ps.setString(3, rule.mode().name());
                    ps.setString(4, rule.targetType() == null ? null : rule.targetType().name());
                });
        var targetParams = new ArrayList<Object[]>();
        for (var rule : rules) {
            if (rule.targetType() == null) {
                continue;
            }
            if (rule.targetType() == com.pluto.ndi.identity.dto.ApproverTargetType.ROLE) {
                for (String roleCode : rule.targetRoleCodes()) {
                    targetParams.add(new Object[]{
                            UUID.randomUUID().toString(),
                            rule.operationType().name(),
                            rule.initiatorRoleCode(),
                            "ROLE",
                            roleCode,
                            null
                    });
                }
            } else {
                for (UUID accountId : rule.targetAccountIds()) {
                    targetParams.add(new Object[]{
                            UUID.randomUUID().toString(),
                            rule.operationType().name(),
                            rule.initiatorRoleCode(),
                            "ACCOUNT",
                            null,
                            accountId.toString()
                    });
                }
            }
        }
        if (!targetParams.isEmpty()) {
            jdbc.batchUpdate(
                    """
                    INSERT INTO approval_policy_target
                        (id, operation_type, initiator_role_code, target_type, target_role_code, target_account_id)
                    VALUES (UUID_TO_BIN(?), ?, ?, ?, ?, UUID_TO_BIN(?))
                    """,
                    targetParams);
        }
        jdbc.update("""
                UPDATE approval_policy_config
                SET version = version + 1, updated_at = ?, updated_by = UUID_TO_BIN(?)
                WHERE id = 1
                """, Timestamp.from(at), actor.toString());
    }
}
