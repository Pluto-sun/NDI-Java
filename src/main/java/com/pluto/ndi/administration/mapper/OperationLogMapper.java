package com.pluto.ndi.administration.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.administration.dto.OperationLogFilter;
import com.pluto.ndi.administration.dto.OperationLogRow;
import com.pluto.ndi.shared.audit.AuditClassification;
import com.pluto.ndi.shared.audit.AuditLabels;
import com.pluto.ndi.shared.audit.AuditSanitizer;
import com.pluto.ndi.shared.web.PageResponse;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class OperationLogMapper {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AuditSanitizer sanitizer;

    public OperationLogMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
        this.sanitizer = new AuditSanitizer(json);
    }

    // occurred_at 为 MySQL TIMESTAMP，超出该类型时间范围的开放侧不依赖 FROM_UNIXTIME 转换。
    private static final String PERIOD = """
            WHERE (:start IS NULL OR :start <= 0 OR e.occurred_at >= FROM_UNIXTIME(:start))
              AND (:end IS NULL OR :end > 2147483647 OR e.occurred_at < FROM_UNIXTIME(:end))
            """;
    private static final String FIELDS = """
            BIN_TO_UUID(e.id) log_id, UNIX_TIMESTAMP(e.occurred_at) epoch,
            COALESCE(e.actor_name_snapshot,u.display_name) actor_name,
            COALESCE(e.actor_login_snapshot,u.login_name) actor_login, e.actor_roles_snapshot,
            BIN_TO_UUID(e.resource_id) resource_uuid, e.resource_type, e.event_type, e.module, e.action_type, e.result,
            COALESCE(e.target_label,BIN_TO_UUID(e.resource_id)) target, COALESCE(e.summary,e.event_type) summary,
            e.client_ip
            """;
    private static final String SOURCE = """
            FROM system_audit_event e LEFT JOIN identity_user_account u ON u.id=e.actor_id
            """;
    // 只对旧埋点的不同资源码/事件码分类，避免为筛选读取每行日志或在 SQL 复制分类规则。
    private static final String FILTERED = SOURCE + """
            LEFT JOIN JSON_TABLE(:legacy, '$[*]' COLUMNS (
                resource_code VARCHAR(100) PATH '$[0]', event_code VARCHAR(100) PATH '$[1]',
                old_module VARCHAR(48) PATH '$[2]', old_action VARCHAR(48) PATH '$[3]',
                old_result VARCHAR(16) PATH '$[4]'
            )) legacy ON legacy.resource_code=e.resource_type AND legacy.event_code=e.event_type
            """ + PERIOD + """
              AND (:module IS NULL OR COALESCE(e.module,legacy.old_module)=:module)
              AND (:action IS NULL OR COALESCE(e.action_type,legacy.old_action)=:action)
              AND (:result IS NULL OR COALESCE(e.result,legacy.old_result)=:result)
              AND (:actor IS NULL OR LOCATE(:actor,COALESCE(e.actor_name_snapshot,u.display_name))>0
                   OR LOCATE(:actor,COALESCE(e.actor_login_snapshot,u.login_name))>0)
              AND (:keyword IS NULL OR LOCATE(:keyword,e.target_label)>0 OR LOCATE(:keyword,BIN_TO_UUID(e.resource_id))>0
                   OR LOCATE(:keyword,e.summary)>0 OR LOCATE(:keyword,e.event_type)>0 OR LOCATE(:keyword,e.client_ip)>0
                   OR LOCATE(:keyword,e.resource_type)>0 OR BINARY e.resource_type IN (:resources)
                   OR BINARY e.event_type IN (:events))
            """;
    private static final String PAGE = "SELECT " + FIELDS + FILTERED + """
            ORDER BY e.occurred_at DESC,e.id DESC LIMIT :limit OFFSET :offset
            """;
    private static final String COUNT = "SELECT COUNT(*) " + FILTERED;
    private static final String DETAIL = "SELECT " + FIELDS + """
            , BIN_TO_UUID(e.actor_id) actor_uuid, e.request_id,
              IF(JSON_STORAGE_SIZE(e.detail)<=65536,e.detail,JSON_OBJECT('truncated',TRUE)) payload
            """ + SOURCE + " WHERE e.id=UUID_TO_BIN(:id)";
    private static final String LEGACY = """
            SELECT DISTINCT e.resource_type,e.event_type FROM system_audit_event e
            """ + PERIOD + """
              AND ((:module IS NOT NULL AND e.module IS NULL)
                OR (:action IS NOT NULL AND e.action_type IS NULL)
                OR (:result IS NOT NULL AND e.result IS NULL))
            """;

    private MapSqlParameterSource parameters(OperationLogFilter filter) {
        var params = new MapSqlParameterSource()
                .addValue("start", filter.start() == null ? null : filter.start().getEpochSecond())
                .addValue("end", filter.end() == null ? null : filter.end().getEpochSecond())
                .addValue("module", filter.module()).addValue("action", filter.actionType())
                .addValue("result", filter.result()).addValue("actor", filter.actor()).addValue("keyword", filter.keyword());
        var resources = AuditLabels.resourcesMatching(filter.keyword());
        var events = AuditLabels.eventsMatching(filter.keyword());
        params.addValue("resources", resources.isEmpty() ? null : resources)
                .addValue("events", events.isEmpty() ? null : events);
        var codes = json.createArrayNode();
        if (filter.module() != null || filter.actionType() != null || filter.result() != null) {
            jdbc.query(LEGACY, params, rs -> {
                String resource = rs.getString(1);
                String event = rs.getString(2);
                var value = AuditClassification.of(resource, event);
                codes.addArray().add(resource).add(event).add(value.module()).add(value.actionType()).add(value.result());
            });
        }
        return params.addValue("legacy", codes.toString());
    }

    public PageResponse<OperationLogRow> page(OperationLogFilter filter, int page, int size) {
        var params = parameters(filter);
        long count = jdbc.queryForObject(COUNT, params, Long.class);
        long offset = (long) page * size;
        return new PageResponse<>(offset >= count ? List.of() : rows(params, size, offset), page, size,
                count, (int) Math.ceil((double) count / size));
    }

    public List<OperationLogRow> rows(OperationLogFilter filter, int limit, long offset) {
        return rows(parameters(filter), limit, offset);
    }

    private List<OperationLogRow> rows(MapSqlParameterSource params, int limit, long offset) {
        params.addValue("limit", limit).addValue("offset", offset);
        return jdbc.query(PAGE, params, (rs, i) -> row(rs));
    }

    public Optional<OperationLogRow.Detail> detail(UUID id) {
        return jdbc.query(DETAIL, new MapSqlParameterSource("id", id.toString()),
                (rs, i) -> new OperationLogRow.Detail(row(rs), clean(rs, "request_id", 128),
                        uuid(rs, "actor_uuid"), payload(rs.getString("payload"))))
                .stream().findFirst();
    }

    private JsonNode payload(String raw) {
        try {
            return json.readTree(sanitizer.detail(json.readTree(raw)));
        } catch (JsonProcessingException | IllegalStateException invalid) {
            return json.createObjectNode().put("truncated", true);
        }
    }

    private static OperationLogRow row(ResultSet rs) throws SQLException {
        var epoch = rs.getBigDecimal("epoch");
        var instant = Instant.ofEpochSecond(epoch.longValue(), epoch.remainder(java.math.BigDecimal.ONE)
                .movePointRight(9).longValue());
        var legacy = AuditClassification.of(rs.getString("resource_type"), rs.getString("event_type"));
        return new OperationLogRow(uuid(rs, "log_id"), instant, clean(rs, "actor_name", 128),
                clean(rs, "actor_login", 100), clean(rs, "actor_roles_snapshot", 1024),
                fallback(rs, "module", legacy.module()), fallback(rs, "action_type", legacy.actionType()),
                clean(rs, "target", 256), fallback(rs, "result", legacy.result()), clean(rs, "summary", 512),
                clean(rs, "client_ip", 45), clean(rs, "resource_type", 100), uuid(rs, "resource_uuid"),
                clean(rs, "event_type", 100));
    }

    private static String fallback(ResultSet rs, String column, String legacy) throws SQLException {
        String value = clean(rs, column, 48);
        return value == null ? legacy : value;
    }

    private static String clean(ResultSet rs, String column, int max) throws SQLException {
        return AuditSanitizer.text(rs.getString(column), max);
    }

    private static UUID uuid(ResultSet rs, String column) throws SQLException {
        String value = rs.getString(column);
        return value == null ? null : UUID.fromString(value);
    }
}
