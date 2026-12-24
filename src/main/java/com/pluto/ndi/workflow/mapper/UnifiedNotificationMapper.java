package com.pluto.ndi.workflow.mapper;

import java.util.function.BiPredicate;
import com.pluto.ndi.workflow.dto.UnifiedNotification;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import static com.pluto.ndi.workflow.dto.UnifiedNotification.Source.*;

@Repository
public class UnifiedNotificationMapper {
    private final JdbcTemplate jdbc;

    public UnifiedNotificationMapper(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // One row per reminder cycle. A forwarded or resolved notice no longer contributes to unread.
    public List<UnifiedNotification> inactivity(UUID actor, BiPredicate<UUID, UUID> scope) {
        return jdbc.query("""
                SELECT BIN_TO_UUID(c.id),BIN_TO_UUID(p.id),p.project_name,
                       BIN_TO_UUID(p.province_id),BIN_TO_UUID(p.city_id),MAX(n.created_at),
                       CASE WHEN c.status='OPEN' AND SUM(n.handled_at IS NULL AND n.read_at IS NULL)>0
                            THEN NULL ELSE MAX(COALESCE(n.read_at,n.handled_at,c.closed_at,n.created_at)) END
                FROM project_inactivity_notice n JOIN project_inactivity_case c ON c.id=n.case_id
                JOIN project_project p ON p.id=c.project_id AND p.deleted_at IS NULL
                WHERE n.recipient_id=UUID_TO_BIN(?) GROUP BY c.id,p.id
                """, (r, i) -> scope.test(UUID.fromString(r.getString(4)),
                r.getString(5) == null ? null : UUID.fromString(r.getString(5)))
                ? new UnifiedNotification(UUID.fromString(r.getString(1)), INACTIVITY, "项目督办", r.getString(3),
                    "/opportunities/" + r.getString(2), instant(r.getTimestamp(7)), instant(r.getTimestamp(6)))
                : null, actor.toString()).stream().filter(Objects::nonNull).toList();
    }

    public List<UnifiedNotification> agent(String scope, List<Object> args) {
        return jdbc.query("""
                SELECT BIN_TO_UUID(n.id),BIN_TO_UUID(n.review_id),n.kind,n.read_at,n.created_at,
                       a.application->>'$."智能体应用项目名称"'
                FROM capability_review_notice n JOIN capability_agent_review a ON a.id=n.review_id
                WHERE n.recipient_id=UUID_TO_BIN(?) AND a.id IN (SELECT id FROM capability_agent_review WHERE %s)
                """.formatted(scope), (r, i) -> new UnifiedNotification(UUID.fromString(r.getString(1)),
                AGENT_REVIEW, "智能体评审 · " + Objects.toString(r.getString(6), "评审通知"),
                event(r.getString(3)), "/capability/agent-reviews/" + r.getString(2),
                instant(r.getTimestamp(4)), instant(r.getTimestamp(5))), args.toArray());
    }

    private static Instant instant(Timestamp time) {
        return time == null ? null : time.toInstant();
    }

    public static String event(String kind) {
        return switch (kind) {
            case "SUBMITTED" -> "已提交，请及时处理";
            case "APPROVED" -> "已通过";
            case "REJECTED", "RETURNED" -> "已退回";
            case "REVIEWED" -> "已评审";
            case "CONFLICT" -> "数据冲突";
            case "WITHDRAWN" -> "已撤销";
            case "REASSIGNED" -> "已转交";
            case "OVERDUE" -> "已逾期";
            default -> kind;
        };
    }
}
