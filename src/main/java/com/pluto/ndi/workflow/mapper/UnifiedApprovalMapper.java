package com.pluto.ndi.workflow.mapper;

import com.pluto.ndi.workflow.dto.ApprovalRows.*;
import com.pluto.ndi.workflow.dto.UnifiedApproval.View;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class UnifiedApprovalMapper {
    private final NamedParameterJdbcTemplate jdbc;

    public UnifiedApprovalMapper(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Project> projects(UUID actor, View view, Collection<UUID> pending) {
        if (view == View.inbox && pending.isEmpty()) return List.of();
        String condition = switch (view) {
            case submitted -> "r.initiator_id=UUID_TO_BIN(:actor)";
            case processed -> "r.status<>'PENDING'";
            case inbox -> "r.status='PENDING' AND BIN_TO_UUID(r.id) IN (:ids)";
        };
        return jdbc.query("""
                SELECT BIN_TO_UUID(r.id) rid,BIN_TO_UUID(r.initiator_id) owner_id,BIN_TO_UUID(p.province_id) province,BIN_TO_UUID(p.city_id) city,
                       o.province_name,r.request_type,r.initiator_level,r.status,r.original_project_name,
                       u.display_name applicant,a.display_name approver,r.approver_policy_json,r.change_reason,
                       r.from_stage_code,r.target_stage_code,r.proposed_project_name,r.proposed_total_amount,
                       r.submitted_at,r.decided_at,r.review_opinion,
                       (SELECT d.display_name FROM project_approval_action x JOIN identity_user_account d ON d.id=x.actor_id
                        WHERE x.request_id=r.id AND x.action_code=r.status ORDER BY x.action_at DESC LIMIT 1) decider
                FROM project_approval_request r JOIN project_project p ON p.id=r.project_id AND p.deleted_at IS NULL
                JOIN organization_province o ON o.id=p.province_id
                JOIN identity_user_account u ON u.id=r.initiator_id JOIN identity_user_account a ON a.id=r.approver_id
                WHERE %s
                """.formatted(condition), Map.of("actor",actor.toString(),"ids",ids(pending)), (r,n) ->
                new Project(uuid(r,"rid"),uuid(r,"owner_id"),uuid(r,"province"),uuid(r,"city"),r.getString("province_name"),
                        r.getString("request_type"),r.getString("initiator_level"),r.getString("status"),
                        r.getString("original_project_name"),r.getString("applicant"),r.getString("approver"),
                        r.getString("approver_policy_json"),r.getString("change_reason"),r.getString("from_stage_code"),
                        r.getString("target_stage_code"),r.getString("proposed_project_name"),r.getString("proposed_total_amount"),
                        instant(r,"submitted_at"),instant(r,"decided_at"),r.getString("decider"),r.getString("review_opinion")));
    }

    public List<Agent> agents(UUID actor, View view, Collection<UUID> pending, String scope, List<Object> args) {
        if (view == View.inbox && pending.isEmpty()) return List.of();
        String condition = switch (view) {
            case inbox -> "status='PENDING_REVIEW' AND BIN_TO_UUID(id) IN ("
                    + String.join(",", Collections.nCopies(pending.size(), "?")) + ")";
            case submitted -> "submitted_by=UUID_TO_BIN(?) AND (" + scope + ")";
            case processed -> "status IN ('RETURNED','REVIEWED') AND (" + scope + ")";
        };
        var params = new ArrayList<Object>();
        if (view == View.submitted) params.add(actor.toString());
        if (view == View.inbox) params.addAll(ids(pending));
        params.addAll(args);
        return jdbc.getJdbcTemplate().query("""
                SELECT BIN_TO_UUID(r.id) rid,BIN_TO_UUID(r.submitted_by) owner_id,r.contract_no,r.approver_policy_json,
                       r.application->>'$."智能体应用项目名称"' title,r.application->>'$."申请认定金额（万元）"' amount,
                       o.province_name,u.display_name applicant,d.display_name decider,
                       CASE WHEN r.status='PENDING_REVIEW' THEN 'PENDING'
                            WHEN r.status='WITHDRAWN' THEN 'WITHDRAWN'
                            WHEN r.status='RETURNED' OR r.review_result->>'$."是否通过评阅"'='否'
                            THEN 'REJECTED' ELSE 'APPROVED' END state,
                       COALESCE((SELECT MAX(created_at) FROM capability_review_event WHERE review_id=r.id
                                 AND action='SUBMITTED'),r.created_at) submitted,
                       CASE WHEN r.status<>'PENDING_REVIEW' THEN COALESCE(e.created_at,r.updated_at) END decided,
                       CASE WHEN r.status='RETURNED' THEN e.detail->>'$.reason'
                            WHEN r.status='REVIEWED' THEN r.review_result->>'$."评审说明"' END opinion
                FROM (SELECT * FROM capability_agent_review WHERE deleted_at IS NULL AND submitted_by IS NOT NULL
                      AND status IN ('PENDING_REVIEW','RETURNED','REVIEWED','WITHDRAWN') AND %s) r
                JOIN identity_user_account u ON u.id=r.submitted_by
                LEFT JOIN organization_province o ON o.id=r.province_id
                LEFT JOIN capability_review_event e ON e.id=(SELECT x.id FROM capability_review_event x
                    WHERE x.review_id=r.id AND x.action=r.status ORDER BY x.created_at DESC,x.id LIMIT 1)
                LEFT JOIN identity_user_account d ON d.id=e.actor_id
                """.formatted(condition),(r,n) -> new Agent(uuid(r,"rid"),uuid(r,"owner_id"),r.getString("title"),
                r.getString("province_name"),r.getString("applicant"),r.getString("approver_policy_json"),
                r.getString("state"),r.getString("contract_no"),r.getString("amount"),instant(r,"submitted"),
                instant(r,"decided"),r.getString("decider"),r.getString("opinion")), params.toArray());
    }

    public Map<UUID,Metadata> metadata(Collection<UUID> keys, boolean formal) {
        var result = new HashMap<UUID,Metadata>();
        if (keys.isEmpty()) return result;
        String sql = formal ? """
                SELECT BIN_TO_UUID(a.id) rid,BIN_TO_UUID(a.applicant_id) owner_id,a.approver_policy_json,NULL province,NULL ref,
                       d.display_name decider,a.decided_at,a.opinion
                FROM formal_approval a LEFT JOIN identity_user_account d ON d.id=a.reviewer_id
                WHERE BIN_TO_UUID(a.id) IN (:ids)
                """ : """
                SELECT BIN_TO_UUID(a.id) rid,a.approver_policy_json,p.province_name province,e.contract_no ref,
                       d.display_name decider,a.decided_at,a.opinion
                FROM revenue_recognition_request a JOIN revenue_entry e ON e.id=a.entry_id
                LEFT JOIN revenue_organization_province m ON e.specific_organization AND m.organization_key=e.source_organization_key
                LEFT JOIN organization_province p ON p.id=IF(e.specific_organization,m.province_id,e.province_id)
                LEFT JOIN identity_user_account d ON d.id=IF(a.status='WITHDRAWN',a.initiator_id,a.approver_id)
                WHERE BIN_TO_UUID(a.id) IN (:ids)
                """;
        jdbc.query(sql, Map.of("ids",ids(keys)), r -> {
            result.put(uuid(r,"rid"),new Metadata(formal ? uuid(r,"owner_id") : null,r.getString("approver_policy_json"),r.getString("province"),
                    r.getString("ref"),r.getString("decider"),instant(r,"decided_at"),r.getString("opinion")));
        });
        return result;
    }

    private static List<String> ids(Collection<UUID> keys) { return keys.stream().map(UUID::toString).toList(); }
    private static UUID uuid(ResultSet r, String key) throws SQLException {
        var value = r.getString(key);
        return value == null ? null : UUID.fromString(value);
    }
    private static Instant instant(ResultSet r, String key) throws SQLException {
        Timestamp value = r.getTimestamp(key);
        return value == null ? null : value.toInstant();
    }
}
