package com.pluto.ndi.identity.mapper;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads and updates the permission aggregate within the service transaction. */
@Repository
public class RolePermissionMapper {
    private final JdbcTemplate jdbc;

    public RolePermissionMapper(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Header(long version, Instant updatedAt, String updatedBy) {}

    public Header header(String role) {
        return jdbc.queryForObject("""
                SELECT c.version, c.updated_at, COALESCE(u.display_name, '系统初始化') AS updated_by
                FROM identity_role_permission_config c
                LEFT JOIN identity_user_account u ON u.id = c.updated_by
                WHERE c.role_code = ?
                """, (rs, row) -> new Header(rs.getLong("version"),
                rs.getTimestamp("updated_at").toInstant(), rs.getString("updated_by")), role);
    }

    public long lockVersion(String role) {
        return jdbc.queryForObject("""
                SELECT version FROM identity_role_permission_config WHERE role_code = ? FOR UPDATE
                """, Long.class, role);
    }

    public List<String> grants(String role) {
        return jdbc.queryForList("""
                SELECT permission_key FROM identity_role_permission_grant
                WHERE role_code = ? AND deleted_at IS NULL ORDER BY permission_key
                """, String.class, role);
    }

    public List<String> defaults(String role) {
        return jdbc.queryForList("""
                SELECT permission_key FROM identity_role_permission_default
                WHERE role_code = ? ORDER BY permission_key
                """, String.class, role);
    }

    public List<String> actorKeys(UUID actor) {
        return jdbc.queryForList("""
                SELECT DISTINCT g.permission_key
                FROM identity_user_role r
                JOIN identity_user_account a ON a.id = r.user_id AND a.enabled
                JOIN identity_role_permission_grant g ON g.role_code = r.role_code AND g.deleted_at IS NULL
                WHERE r.user_id = UUID_TO_BIN(?) ORDER BY g.permission_key
                """, String.class, actor.toString());
    }

    public List<String> grantingRoles(UUID actor, String key, String view) {
        return jdbc.queryForList("""
                SELECT g.role_code
                FROM identity_user_role r
                JOIN identity_user_account a ON a.id = r.user_id AND a.enabled
                JOIN identity_role_permission_grant g ON g.role_code = r.role_code AND g.deleted_at IS NULL
                JOIN identity_role_permission_grant v ON v.role_code = r.role_code AND v.deleted_at IS NULL
                WHERE r.user_id = UUID_TO_BIN(?) AND g.permission_key = ? AND v.permission_key = ?
                """, String.class, actor.toString(), key, view);
    }

    public boolean isCityOf(UUID city, UUID province) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM organization_city WHERE id = UUID_TO_BIN(?) AND province_id = UUID_TO_BIN(?))
                """, Boolean.class, city.toString(), province.toString()));
    }

    public void apply(String role, UUID actor, Instant at, Collection<String> added,
                      Collection<String> removed) {
        var timestamp = Timestamp.from(at);
        for (String key : removed) {
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at = ?
                    WHERE role_code = ? AND permission_key = ?
                    """, timestamp, role, key);
        }
        for (String key : added) {
            jdbc.update("""
                    INSERT INTO identity_role_permission_grant (role_code, permission_key, deleted_at)
                    VALUES (?, ?, NULL) ON DUPLICATE KEY UPDATE deleted_at = NULL
                    """, role, key);
        }
        jdbc.update("""
                UPDATE identity_role_permission_config
                SET version = version + 1, updated_at = ?, updated_by = UUID_TO_BIN(?)
                WHERE role_code = ?
                """, timestamp, actor.toString(), role);
    }
}
