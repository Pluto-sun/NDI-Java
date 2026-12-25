package com.pluto.ndi.projects.mapper;

import com.pluto.ndi.projects.dto.Allocation.*;
import com.pluto.ndi.shared.filter.ListSorting;
import com.pluto.ndi.shared.web.PageResponse;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class BenchmarkMapper {
    private final NamedParameterJdbcTemplate jdbc;
    private final ListSorting sorting;

    @Autowired
    public BenchmarkMapper(NamedParameterJdbcTemplate jdbc, ListSorting sorting) {
        this.jdbc = jdbc;
        this.sorting = sorting;
    }

    public BenchmarkMapper(NamedParameterJdbcTemplate jdbc) {
        this(jdbc, null);
    }

    private static final String LEDGERS = """
            FROM (
                SELECT 'FORMAL' kind,'FORMAL_PROJECT' resource_type,id,version_no,province_id,city_id,
                       unified_name title,ref_no ref,ref_no code,customer_name,benchmark,updated_at
                FROM formal_project WHERE active_key=1
                UNION ALL
                SELECT 'OPPORTUNITY','PROJECT',id,version_no,province_id,city_id,project_name,
                       current_stage_code,project_code,customer_name,co_creation_benchmark,updated_at
                FROM project_project WHERE deleted_at IS NULL
            ) b
            """;

    public PageResponse<Row> list(Scope scope, Filter f, int page, int size) {
        return list(scope, f, page, size, null, null);
    }

    public PageResponse<Row> list(Scope scope, Filter f, int page, int size,
            String sortField, String sortDirection) {
        var params = new MapSqlParameterSource("kind",Objects.toString(f.entityType(),null))
                .addValue("province",Objects.toString(f.provinceId(),null))
                .addValue("flag",f.benchmark()).addValue("word",f.keyword());
        String source = LEDGERS + """
                JOIN organization_province v ON v.id=b.province_id
                WHERE (:kind IS NULL OR b.kind=:kind)
                  AND (:province IS NULL OR b.province_id=UUID_TO_BIN(:province))
                  AND (:flag IS NULL OR b.benchmark=:flag)
                  AND (:word IS NULL OR LOCATE(:word,CONCAT_WS(' ',b.title,b.code,b.customer_name))>0)
                """;
        String order = sorting == null ? "b.kind,b.id"
                : sorting.sql("BENCHMARKS", sortField, sortDirection, "b.kind,b.id", "b.id");
        return query(scope,params,page,size,"SELECT b.*,BIN_TO_UUID(b.id) uid,v.province_name ",source,
                " ORDER BY " + order + " ",(r,n) -> {
                    var updatedAt = r.getTimestamp("updated_at");
                    return new Row(Kind.valueOf(r.getString("kind")),
                            UUID.fromString(r.getString("uid")),r.getLong("version_no"),r.getString("title"),
                            r.getString("ref"),r.getString("province_name"),r.getString("customer_name"),
                            r.getBoolean("benchmark"), updatedAt == null ? null : updatedAt.toInstant());
                });
    }

    public PageResponse<Audit> audit(Scope scope, int page, int size) {
        String source = LEDGERS + """
                JOIN system_audit_event e ON e.resource_id=b.id AND e.resource_type=b.resource_type
                LEFT JOIN identity_user_account u ON u.id=e.actor_id
                WHERE e.event_type='BENCHMARK'
                """;
        return query(scope,new MapSqlParameterSource(),page,size,"""
                SELECT BIN_TO_UUID(e.id) uid,e.occurred_at,u.display_name,b.title,b.kind,b.code,
                       JSON_UNQUOTE(JSON_EXTRACT(e.detail,'$.after')) flag
                """,source," ORDER BY e.occurred_at DESC,e.id ",(r,n) -> new Audit(
                UUID.fromString(r.getString("uid")),r.getTimestamp("occurred_at").toInstant(),r.getString("display_name"),
                ("FORMAL".equals(r.getString("kind")) ? "正式项目 " : "商机 ") + r.getString("title")+" "+r.getString("code"),
                Boolean.parseBoolean(r.getString("flag")) ? "否 → 是" : "是 → 否"));
    }

    private <T> PageResponse<T> query(Scope scope, MapSqlParameterSource params, int page, int size,
            String select, String source, String order, RowMapper<T> mapper) {
        var provinces = new ArrayList<>(scope.provinces().stream().map(UUID::toString).toList());
        if (provinces.isEmpty()) provinces.add("");
        params.addValue("national",scope.national()).addValue("provinces",provinces)
                .addValue("city",Objects.toString(scope.city(),null))
                .addValue("parent",Objects.toString(scope.cityProvince(),null));
        String filtered = source + """
                AND (:national OR BIN_TO_UUID(b.province_id) IN (:provinces)
                    OR (b.city_id=UUID_TO_BIN(:city) AND (:parent IS NULL OR b.province_id=UUID_TO_BIN(:parent))))
                """;
        long count = jdbc.queryForObject("SELECT COUNT(*) "+filtered,params,Long.class);
        params.addValue("offset",(long)page*size).addValue("size",size);
        var items = jdbc.query(select+filtered+order+" LIMIT :size OFFSET :offset",params,mapper);
        return new PageResponse<>(items,page,size,count,(int)((count+size-1)/size));
    }
}
