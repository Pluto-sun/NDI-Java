package com.pluto.ndi.capabilities.review.mapper;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class AgentReviewMapper {
  private final JdbcTemplate jdbc;

  public JdbcTemplate jdbc() {
    return jdbc;
  }

  private final ObjectMapper json;

  public AgentReviewMapper(JdbcTemplate jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  public record Entry(
      UUID id,
      UUID provinceId,
      String contractNo,
      String status,
      Map<String, String> fields,
      Map<String, String> result,
      long version,
      UUID createdBy,
      UUID submittedBy,
      @com.fasterxml.jackson.annotation.JsonIgnore String policyJson,
      Instant createdAt,
      Instant updatedAt,
      boolean historicalImport,
      UUID importTaskId,
      boolean materialSubmitted,
      boolean canDeleteDraft) {
    public Entry withCanDeleteDraft(boolean allowed) {
      return new Entry(
          id,
          provinceId,
          contractNo,
          status,
          fields,
          result,
          version,
          createdBy,
          submittedBy,
          policyJson,
          createdAt,
          updatedAt,
          historicalImport,
          importTaskId,
          materialSubmitted,
          allowed);
    }
  }

  public static final String SELECT =
      "SELECT BIN_TO_UUID(id) id,BIN_TO_UUID(province_id)"
          + " province,contract_no,status,application,review_result,version_no,BIN_TO_UUID(created_by)"
          + " creator,BIN_TO_UUID(submitted_by)"
          + " submitter,approver_policy_json,created_at,updated_at,historical_import,BIN_TO_UUID(import_task_id)"
          + " task,EXISTS(SELECT 1 FROM document_object doc WHERE"
          + " doc.scope_id=capability_agent_review.id AND doc.scope_type='AGENT_REVIEW_MATERIAL'"
          + " AND doc.status='AVAILABLE') material_submitted FROM capability_agent_review";

  public String encode(Object value) {
    try {
      return json.writeValueAsString(value);
    } catch (java.io.IOException e) {
      throw new IllegalStateException(e);
    }
  }

  private Map<String, String> decode(String value) {
    try {
      return json.readValue(value, new TypeReference<Map<String, String>>() {});
    } catch (java.io.IOException e) {
      throw new IllegalStateException(e);
    }
  }

  public static UUID uuid(String value) {
    return value == null ? null : UUID.fromString(value);
  }

  public Entry row(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
    return new Entry(
        uuid(rs.getString("id")),
        uuid(rs.getString("province")),
        rs.getString("contract_no"),
        rs.getString("status"),
        decode(rs.getString("application")),
        decode(rs.getString("review_result")),
        rs.getLong("version_no"),
        uuid(rs.getString("creator")),
        uuid(rs.getString("submitter")),
        rs.getString("approver_policy_json"),
        rs.getTimestamp("created_at").toInstant(),
        rs.getTimestamp("updated_at").toInstant(),
        rs.getBoolean("historical_import"),
        uuid(rs.getString("task")),
        rs.getBoolean("material_submitted"),
        false);
  }

  public Optional<Entry> find(UUID id, boolean lock) {
    return jdbc
        .query(
            SELECT
                + " WHERE deleted_at IS NULL AND id=UUID_TO_BIN(?)"
                + (lock ? " FOR UPDATE" : ""),
            this::row,
            id.toString())
        .stream()
        .findFirst();
  }

  public boolean duplicate(String contract, UUID except) {
    return contract != null
        && jdbc.queryForObject(
                "SELECT COUNT(*) FROM capability_agent_review WHERE deleted_at IS NULL AND"
                    + " contract_no=? AND (? IS NULL OR id<>UUID_TO_BIN(?))",
                Long.class,
                contract,
                except == null ? null : except.toString(),
                except == null ? null : except.toString())
            > 0;
  }

  public void deleteDraft(UUID id, UUID actor, Instant at) {
    jdbc.update(
        "UPDATE capability_agent_review SET"
            + " deleted_at=?,deleted_by=UUID_TO_BIN(?),updated_at=?,version_no=version_no+1 WHERE"
            + " id=UUID_TO_BIN(?)",
        java.sql.Timestamp.from(at),
        actor.toString(),
        java.sql.Timestamp.from(at),
        id.toString());
  }

  public void event(UUID id, UUID actor, String action, Object detail, Instant at) {
    jdbc.update(
        "INSERT INTO capability_review_event(id,review_id,actor_id,action,detail,created_at)"
            + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),?,CAST(? AS JSON),?)",
        UUID.randomUUID().toString(),
        id.toString(),
        actor.toString(),
        action,
        encode(detail),
        java.sql.Timestamp.from(at));
  }

  public boolean withdraw(UUID id, long version, Instant at) {
    if (jdbc.update("""
        UPDATE capability_agent_review SET status='WITHDRAWN',version_no=version_no+1,updated_at=?
        WHERE id=UUID_TO_BIN(?) AND status='PENDING_REVIEW' AND version_no=?
        """, java.sql.Timestamp.from(at), id.toString(), version) != 1) return false;
    jdbc.update("""
        UPDATE capability_review_notice SET kind='WITHDRAWN',read_at=?
        WHERE review_id=UUID_TO_BIN(?) AND kind='SUBMITTED' AND read_at IS NULL
          AND created_at >= COALESCE((SELECT MAX(created_at) FROM capability_review_event
              WHERE review_id=UUID_TO_BIN(?) AND action='SUBMITTED'), created_at)
        """, java.sql.Timestamp.from(at), id.toString(), id.toString());
    return true;
  }

  public void notice(UUID id, UUID recipient, String kind, Instant at) {
    jdbc.update(
        "INSERT INTO capability_review_notice(id,review_id,recipient_id,kind,created_at)"
            + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),?,?)",
        UUID.randomUUID().toString(),
        id.toString(),
        recipient.toString(),
        kind,
        java.sql.Timestamp.from(at));
  }
}
