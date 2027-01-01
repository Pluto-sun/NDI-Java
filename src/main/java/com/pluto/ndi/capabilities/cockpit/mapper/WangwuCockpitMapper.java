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
            Map<String, String> fields, BigDecimal tokens, long tokenRecords) {}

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
        // 先按智能体汇总月度用量，避免同一主记录因多个月份而重复计数。
        return jdbc.query("""
            SELECT BIN_TO_UUID(e.id) id, e.kind, BIN_TO_UUID(e.province_id) province,
                   p.province_name, e.details, COALESCE(t.amount,0) amount, COALESCE(t.records,0) records
            FROM intelligence_capability e JOIN organization_province p ON p.id=e.province_id
            LEFT JOIN (SELECT agent_id, SUM(amount) amount, COUNT(*) records
                       FROM intelligence_token GROUP BY agent_id) t ON t.agent_id=e.id
            WHERE e.active_key=1 AND e.kind IN ('WANGWU','AGENTS_LIVE','AGENTS_DEVELOPMENT')
            """ + restriction + " ORDER BY e.id", args, (rs, index) -> {
                try {
                    return new Row(UUID.fromString(rs.getString("id")), rs.getString("kind"),
                            UUID.fromString(rs.getString("province")), rs.getString("province_name"),
                            json.readValue(rs.getString("details"), new TypeReference<Map<String,String>>() {}),
                            rs.getBigDecimal("amount"), rs.getLong("records"));
                } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
                    throw new IllegalStateException("智能体记录内容无法读取", exception);
                }
            });
    }
}
