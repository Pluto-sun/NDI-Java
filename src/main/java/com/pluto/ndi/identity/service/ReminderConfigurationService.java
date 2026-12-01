package com.pluto.ndi.identity.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

/** 发送时重新检查账号资格，配置本身不产生项目授权。 */
@Service
public class ReminderConfigurationService {
    private final JdbcTemplate jdbc;
    private final IdentityDirectory identity;
    private final ObjectMapper json;
    private final AuditWriter audit;
    private static final Set<String> PROVINCE = Set.of("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER", "PROVINCE_INTELLIGENT_LEADER");
    public ReminderConfigurationService(JdbcTemplate jdbc, IdentityDirectory identity, ObjectMapper json, AuditWriter audit) {
        this.jdbc = jdbc; this.identity = identity; this.json = json; this.audit = audit;
    }
    public record Candidate(UUID id, String loginName, String name, String provinceName, List<String> roles, boolean valid) {}
    public record Configuration(String key, long version, List<Candidate> recipients) {}
    public void requireAdmin(UUID actor) {
        if (!identity.isSystemAdministrator(actor)) throw new BusinessException(com.pluto.ndi.shared.security.SecurityErrorCode.FORBIDDEN);
    }
    private void validateKey(String key) {
        if (key.equals("GROUP")) return;
        var id = com.pluto.ndi.shared.filter.ListFilters.id(key);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM organization_province WHERE id=UUID_TO_BIN(?) AND enabled=TRUE", Long.class, id.toString()) != 1)
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
    }
    public boolean eligible(ProjectUser user, String key) {
        return !user.roleCodes().contains("SYSTEM_ADMIN") && (key.equals("GROUP")
                ? user.roleCodes().contains("GROUP_REVIEWER") : key.equals(String.valueOf(user.provinceId())) && user.roleCodes().stream().anyMatch(PROVINCE::contains));
    }
    private Candidate candidate(UUID id, String key) {
        var account = jdbc.query("SELECT a.login_name,a.display_name,p.province_name FROM identity_user_account a LEFT JOIN organization_province p ON p.id=a.province_id WHERE a.id=UUID_TO_BIN(?)",
                (rs, row) -> new String[]{rs.getString(1), rs.getString(2), rs.getString(3)}, id.toString());
        var user = identity.findProjectUser(id);
        var enabled = identity.findProjectActor(id).filter(ProjectActor::enabled).isPresent();
        return new Candidate(id, account.isEmpty() ? "已删除账号" : account.getFirst()[0],
                account.isEmpty() ? "已删除账号" : account.getFirst()[1], account.isEmpty() ? null : account.getFirst()[2],
                user.map(ProjectUser::roleCodes).orElse(List.of()), enabled && user.filter(value -> eligible(value, key)).isPresent());
    }
    public List<Candidate> candidates(UUID actor, String key, String search, int page, int size) {
        requireAdmin(actor); validateKey(key);
        if (search == null || search.length() > 100 || page < 0 || page > 100000 || size < 1 || size > 100)
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        String roles = key.equals("GROUP") ? "'GROUP_REVIEWER'" : "'PROVINCE_REPORTER','PROVINCE_DIGITAL_LEADER','PROVINCE_INTELLIGENT_LEADER'";
        var pattern = "%" + search.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        var arguments = new ArrayList<Object>();
        if (!key.equals("GROUP")) arguments.add(key);
        arguments.addAll(List.of(pattern, pattern, size, page * size));
        var ids = jdbc.query("SELECT BIN_TO_UUID(a.id) FROM identity_user_account a WHERE a.enabled=TRUE"
                + " AND EXISTS(SELECT 1 FROM identity_user_role r WHERE r.user_id=a.id AND r.role_code IN (" + roles + "))"
                + " AND NOT EXISTS(SELECT 1 FROM identity_user_role r WHERE r.user_id=a.id AND r.role_code='SYSTEM_ADMIN')"
                + (key.equals("GROUP") ? "" : " AND a.province_id=UUID_TO_BIN(?)")
                + " AND (a.login_name LIKE ? ESCAPE '!' OR a.display_name LIKE ? ESCAPE '!') ORDER BY a.login_name,a.id LIMIT ? OFFSET ?",
                (rs, row) -> UUID.fromString(rs.getString(1)), arguments.toArray());
        return ids.stream().map(id -> candidate(id, key)).toList();
    }
    public Configuration read(UUID actor, String key) { requireAdmin(actor); validateKey(key); return read(key); }
    public Configuration read(String key) {
        var values = jdbc.query("SELECT recipient_ids,version FROM identity_reminder_configuration WHERE scope_key=?",
                (rs, row) -> new AbstractMap.SimpleEntry<>(rs.getString(1), rs.getLong(2)), key);
        if (values.isEmpty()) return new Configuration(key, 0, List.of());
        try {
            var ids = json.readValue(values.getFirst().getKey(), new TypeReference<List<UUID>>() {});
            return new Configuration(key, values.getFirst().getValue(), ids.stream().map(id -> candidate(id, key)).toList());
        } catch (java.io.IOException failure) { throw new IllegalStateException("督办配置无法读取", failure); }
    }
    public List<UUID> recipients(String key) {
        return read(key).recipients().stream().filter(Candidate::valid).map(Candidate::id).toList();
    }
    @Transactional
    public Configuration save(UUID actor, String key, long version, List<UUID> ids) {
        requireAdmin(actor); validateKey(key);
        if (ids == null || ids.size() > 500 || new HashSet<>(ids).size() != ids.size()
                || ids.stream().anyMatch(id -> id == null || !candidate(id, key).valid()))
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        jdbc.update("INSERT INTO identity_reminder_configuration(scope_key,recipient_ids) VALUES(?,JSON_ARRAY()) ON DUPLICATE KEY UPDATE scope_key=scope_key", key);
        jdbc.queryForObject("SELECT version FROM identity_reminder_configuration WHERE scope_key=? FOR UPDATE", Long.class, key);
        var before = read(key);
        if (before.version() != version) throw new BusinessException(CommonErrorCode.CONFLICT);
        try { jdbc.update("UPDATE identity_reminder_configuration SET recipient_ids=CAST(? AS JSON),version=version+1 WHERE scope_key=?",
                json.writeValueAsString(ids), key); }
        catch (java.io.IOException failure) { throw new IllegalStateException("督办配置无法保存", failure); }
        var after = read(key);
        audit.record(actor, "REMINDER_CONFIGURATION", UUID.nameUUIDFromBytes(key.getBytes(java.nio.charset.StandardCharsets.UTF_8)),
                "REMINDER_RECIPIENTS_UPDATED", Map.of("before", before, "after", after));
        return after;
    }
}
