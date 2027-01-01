package com.pluto.ndi.capabilities.cockpit.mapper;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectDataScope;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import java.math.BigDecimal;
import java.util.*;

@Repository
public class WangwuCockpitMapper {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;
    public WangwuCockpitMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc; this.json = json;
    }
    public record Row(UUID id, String kind, UUID province, String provinceName,
            Map<String, String> fields, Map<String, BigDecimal> usage) {}

    public List<Row> read(ProjectDataScope scope) {
        var args = new MapSqlParameterSource();
        String restriction = switch (scope.level()) {
            case NATIONAL -> "";
            case CITY -> {
                args.addValue("city", scope.organizationId().toString());
                yield " AND e.city_id=UUID_TO_BIN(:city)";
            }
            case PROVINCE -> {
                args.addValue("provinces", scope.provinceIds().stream().map(UUID::toString).toList());
                if (scope.additionalCity() == null) yield " AND BIN_TO_UUID(e.province_id) IN (:provinces)";
                args.addValue("extraProvince", scope.additionalCityProvince().toString());
                args.addValue("extraCity", scope.additionalCity().toString());
                yield " AND (BIN_TO_UUID(e.province_id) IN (:provinces) OR "
                        + "(e.province_id=UUID_TO_BIN(:extraProvince) AND e.city_id=UUID_TO_BIN(:extraCity)))";
            }
        };
        if (scope.selectedProvince() != null) {
            args.addValue("selected", scope.selectedProvince().toString());
            restriction += " AND e.province_id=UUID_TO_BIN(:selected)";
        }
        // 年份选项需要全部获权月份。先应用同一组织范围，再由服务按月份独立筛选和求和。
        var usage = new HashMap<UUID, Map<String, BigDecimal>>();
        jdbc.query("""
            SELECT BIN_TO_UUID(e.id) id, t.metric_month, t.amount
            FROM intelligence_capability e JOIN intelligence_token t ON t.agent_id=e.id
            WHERE e.active_key=1 AND e.kind='AGENTS_LIVE'
            """ + restriction, args, rs -> {
                usage.computeIfAbsent(UUID.fromString(rs.getString("id")), ignored -> new HashMap<>())
                        .put(rs.getString("metric_month"), rs.getBigDecimal("amount"));
            });
        return jdbc.query("""
            SELECT BIN_TO_UUID(e.id) id, e.kind, BIN_TO_UUID(e.province_id) province,
                   p.province_name, e.details
            FROM intelligence_capability e JOIN organization_province p ON p.id=e.province_id
            WHERE e.active_key=1 AND e.kind IN ('WANGWU','AGENTS_LIVE','AGENTS_DEVELOPMENT')
            """ + restriction + " ORDER BY e.id", args, (rs, index) -> {
                try {
                    return new Row(UUID.fromString(rs.getString("id")), rs.getString("kind"),
                            UUID.fromString(rs.getString("province")), rs.getString("province_name"),
                            json.readValue(rs.getString("details"), new TypeReference<Map<String,String>>() {}),
                            usage.getOrDefault(UUID.fromString(rs.getString("id")), Map.of()));
                } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
                    throw new IllegalStateException("智能体记录内容无法读取", exception);
                }
            });
    }
}
