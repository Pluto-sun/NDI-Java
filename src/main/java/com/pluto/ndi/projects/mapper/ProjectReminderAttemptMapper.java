package com.pluto.ndi.projects.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.time.Instant;
import java.util.*;

/** 尝试记录与站内通知共用事务，保留失败层级和每次真实接收人。 */
@Repository
public class ProjectReminderAttemptMapper {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public ProjectReminderAttemptMapper(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }
    public boolean attempted(UUID id, String audience) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM project_reminder_attempt WHERE case_id=UUID_TO_BIN(?) AND audience=?", Long.class, id.toString(), audience) > 0;
    }
    public boolean failed(UUID id, String audience) {
        var reasons = jdbc.query("SELECT failure_reason FROM project_reminder_attempt WHERE case_id=UUID_TO_BIN(?) AND audience=? ORDER BY id DESC LIMIT 1",
                (rs, row) -> rs.getString(1) != null, id.toString(), audience);
        return !reasons.isEmpty() && reasons.getFirst();
    }
    public void record(UUID id, String audience, UUID actor, List<UUID> targets, List<UUID> sent, String reason, Instant at) {
        try {
            jdbc.update("INSERT INTO project_reminder_attempt(case_id,audience,actor_id,target_ids,successful_ids,failure_reason,attempted_at) VALUES(UUID_TO_BIN(?),?,UUID_TO_BIN(?),CAST(? AS JSON),CAST(? AS JSON),?,?)",
                    id.toString(), audience, actor == null ? null : actor.toString(), json.writeValueAsString(targets),
                    json.writeValueAsString(sent), reason, java.sql.Timestamp.from(at));
        } catch (java.io.IOException failure) { throw new IllegalStateException("督办尝试无法保存", failure); }
    }
    public record Failure(UUID caseId, UUID projectId, String projectName, String audience, String reason, String attemptedAt) {}
    private static final String SELECT_FAILURES = """
            SELECT BIN_TO_UUID(a.case_id),BIN_TO_UUID(c.project_id),p.project_name,a.audience,a.failure_reason,a.attempted_at
            FROM project_reminder_attempt a JOIN project_inactivity_case c ON c.id=a.case_id
            JOIN project_project p ON p.id=c.project_id
            WHERE a.failure_reason IS NOT NULL
            """;
    private List<Failure> queryFailures(String condition, Object... args) {
        return jdbc.query(SELECT_FAILURES + condition,
                (rs, row) -> new Failure(UUID.fromString(rs.getString(1)), UUID.fromString(rs.getString(2)),
                        rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)), args);
    }
    public List<Failure> failures() {
        return queryFailures("""
                AND NOT EXISTS(SELECT 1 FROM project_reminder_attempt newer
                    WHERE newer.case_id=a.case_id AND newer.audience=a.audience AND newer.id>a.id)
                ORDER BY a.id DESC
                """);
    }
    public List<Failure> history(UUID id) {
        return queryFailures(" AND a.case_id=UUID_TO_BIN(?) ORDER BY a.id", id.toString());
    }
}
