package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.pluto.ndi.formal.dto.FormalMerge.*;
import com.pluto.ndi.formal.dto.FormalRegion;
import java.util.*;
import java.time.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Repository
public class FormalHistoryMapper {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;

    public FormalHistoryMapper(NamedParameterJdbcTemplate jdbc,ObjectMapper json) {
        this.jdbc=jdbc;
        this.json=json;
    }

    public List<ScopedOpportunity> opportunityScope(Set<String> ids) {
        if (ids.isEmpty()) return List.of();
        return jdbc.query("""
                SELECT BIN_TO_UUID(id),project_name,BIN_TO_UUID(province_id),BIN_TO_UUID(city_id)
                FROM project_project WHERE deleted_at IS NULL AND BIN_TO_UUID(id) IN (:ids)
                """,Map.of("ids",ids),(r,n) -> new ScopedOpportunity(
                new Opportunity(uuid(r.getString(1)),r.getString(2),null),uuid(r.getString(3)),uuid(r.getString(4))));
    }

    // 生效及撤销列由 UTC_TIMESTAMP(6) 写入 DATETIME，不走 JDBC 会话时区转换。
    private static LocalDateTime utc(Instant time) {
        return time==null?null:LocalDateTime.ofInstant(time,ZoneOffset.UTC);
    }

    private static Instant instant(ResultSet r,String name) throws SQLException {
        var value=r.getObject(name,LocalDateTime.class);
        return value==null?null:value.toInstant(ZoneOffset.UTC);
    }

    private static UUID uuid(String s) {
        return s==null || s.equals("null") ? null : UUID.fromString(s);
    }

    private static Location location(ResultSet r,String key,FormalRegion.Catalog catalog) throws SQLException {
        var source = key.length()==1 || r.getBoolean(key+"ids")
                ? new FormalRegion(uuid(r.getString(key+"sp")),uuid(r.getString(key+"sc")))
                : catalog.resolve(r.getString(key+"name"),r.getString(key+"org"));
        return new Location(uuid(r.getString(key+"p")),uuid(r.getString(key+"c")),source);
    }

    // 先筛选轻量表头，权限和可撤销性过滤后再加载本页大快照。
    public List<Edge> headers(HistoryFilter filter,UUID filterId) {
        var args = new MapSqlParameterSource("id",Objects.toString(filterId,null))
                .addValue("keyword",Objects.toString(filter.keyword(),"").strip())
                .addValue("province",Objects.toString(filter.province(),null))
                .addValue("status",filter.status()).addValue("start",utc(filter.appliedFrom())).addValue("end",utc(filter.appliedTo()));
        var headers=new LinkedHashMap<UUID,Edge>();
        var catalog=FormalRegionMapper.catalog(jdbc);
        jdbc.query("""
                SELECT BIN_TO_UUID(m.id) mid,m.merge_no,BIN_TO_UUID(m.target_id) tid,BIN_TO_UUID(a.source_id) sid,
                       m.merge_reason,u.display_name applicant,v.display_name reviewer,m.applied_at,m.status,
                       m.rolled_back_at,w.display_name rollback_user,m.rollback_reason,m.target_manual_revision,t.manual_revision,
                       EXISTS(SELECT 1 FROM formal_project_merge n WHERE n.seq>m.seq AND n.active_key=1
                              AND (n.target_id=m.target_id OR EXISTS(SELECT 1 FROM formal_ref_alias x
                                  WHERE x.merge_id=n.id AND x.source_id=m.target_id AND x.active_key=1))) later_edge,
                       BIN_TO_UUID(t.province_id) tp,BIN_TO_UUID(t.city_id) tc,
                       BIN_TO_UUID(s.province_id) sp,BIN_TO_UUID(s.city_id) sc,
                       BIN_TO_UUID(t.source_province_id) tsp,BIN_TO_UUID(t.source_city_id) tsc,
                       BIN_TO_UUID(s.source_province_id) ssp,BIN_TO_UUID(s.source_city_id) ssc,
                       bt.province btp,bt.city btc,bt.has_ids btids,bt.sp btsp,bt.sc btsc,bt.prov_name btname,bt.org btorg,
                       atg.province atp,atg.city atc,atg.has_ids atids,atg.sp atsp,atg.sc atsc,atg.prov_name atname,atg.org atorg,
                       bs.province bsp,bs.city bsc,bs.has_ids bsids,bs.sp bssp,bs.sc bssc,bs.prov_name bsname,bs.org bsorg,
                       asrc.province postp,asrc.city postc,asrc.has_ids postids,asrc.sp postsp,asrc.sc postsc,
                       asrc.prov_name postname,asrc.org postorg
                FROM formal_project_merge m JOIN formal_merge_snapshot i ON i.merge_id=m.id
                JOIN formal_project t ON t.id=m.target_id
                JOIN formal_ref_alias a ON a.merge_id=m.id JOIN formal_project s ON s.id=a.source_id
                JOIN JSON_TABLE(i.before_json->'$.target',
                     '$' COLUMNS(pid CHAR(36) PATH '$.id',province CHAR(36) PATH '$.province_id',
                         city CHAR(36) PATH '$.city_id',has_ids INT EXISTS PATH '$.source_province_id',
                         sp CHAR(36) PATH '$.source_province_id',sc CHAR(36) PATH '$.source_city_id',
                         prov_name VARCHAR(100) PATH '$.source_province',org VARCHAR(200) PATH '$.source_org')) bt ON TRUE
                JOIN JSON_TABLE(i.after_json->'$.target',
                     '$' COLUMNS(pid CHAR(36) PATH '$.id',province CHAR(36) PATH '$.province_id',
                         city CHAR(36) PATH '$.city_id',has_ids INT EXISTS PATH '$.source_province_id',
                         sp CHAR(36) PATH '$.source_province_id',sc CHAR(36) PATH '$.source_city_id',
                         prov_name VARCHAR(100) PATH '$.source_province',org VARCHAR(200) PATH '$.source_org')) atg ON TRUE
                JOIN JSON_TABLE(COALESCE(i.before_json->'$.sources',JSON_ARRAY(i.before_json->'$.source')),
                     '$[*]' COLUMNS(pid CHAR(36) PATH '$.id',province CHAR(36) PATH '$.province_id',
                         city CHAR(36) PATH '$.city_id',has_ids INT EXISTS PATH '$.source_province_id',
                         sp CHAR(36) PATH '$.source_province_id',sc CHAR(36) PATH '$.source_city_id',
                         prov_name VARCHAR(100) PATH '$.source_province',org VARCHAR(200) PATH '$.source_org')) bs ON UUID_TO_BIN(bs.pid)=s.id
                JOIN JSON_TABLE(COALESCE(i.after_json->'$.sources',JSON_ARRAY(i.after_json->'$.source')),
                     '$[*]' COLUMNS(pid CHAR(36) PATH '$.id',province CHAR(36) PATH '$.province_id',
                         city CHAR(36) PATH '$.city_id',has_ids INT EXISTS PATH '$.source_province_id',
                         sp CHAR(36) PATH '$.source_province_id',sc CHAR(36) PATH '$.source_city_id',
                         prov_name VARCHAR(100) PATH '$.source_province',org VARCHAR(200) PATH '$.source_org')) asrc ON UUID_TO_BIN(asrc.pid)=s.id
                JOIN identity_user_account u ON u.id=m.operator_id
                LEFT JOIN identity_user_account v ON v.id=m.reviewer_id
                LEFT JOIN identity_user_account w ON w.id=m.rolled_back_by
                WHERE (:id IS NULL OR m.id=UUID_TO_BIN(:id)) AND (:status IS NULL OR m.status=:status)
                  AND (:start IS NULL OR m.applied_at>=:start) AND (:end IS NULL OR m.applied_at<:end)
                  AND (:province IS NULL OR :province IN (i.before_json->>'$.target.province_id',i.before_json->>'$.source.province_id')
                       OR JSON_CONTAINS(i.before_json->'$.sources',JSON_OBJECT('province_id',:province)))
                  AND (:keyword='' OR LOCATE(LOWER(:keyword),LOWER(CONCAT_WS(' ',m.merge_no,m.merge_reason,
                       i.before_json->>'$.target.ref_no',i.before_json->>'$.source.ref_no',
                       i.before_json->>'$.target.unified_name',i.before_json->>'$.source.unified_name',
                       i.before_json->>'$.sources[*].ref_no',i.before_json->>'$.sources[*].unified_name')))>0)
                ORDER BY m.applied_at DESC,m.seq DESC
                """,args,r -> {
            var id=uuid(r.getString("mid"));
            var edge=headers.get(id);
            if (edge==null) {
                edge=new Edge(id,r.getString("merge_no"),uuid(r.getString("tid")),new ArrayList<>(),
                        r.getString("merge_reason"),r.getString("applicant"),r.getString("reviewer"),
                        instant(r,"applied_at"),r.getString("status"),instant(r,"rolled_back_at"),
                        r.getString("rollback_user"),r.getString("rollback_reason"),r.getLong("target_manual_revision"),
                        r.getLong("manual_revision"),r.getBoolean("later_edge"),
                        new ArrayList<>(List.of(location(r,"t",catalog),location(r,"bt",catalog),location(r,"at",catalog))));
                headers.put(id,edge);
            }
            edge.sources().add(uuid(r.getString("sid")));
            edge.locations().add(location(r,"s",catalog));
            edge.locations().add(location(r,"bs",catalog));
            edge.locations().add(location(r,"post",catalog));
        });
        return List.copyOf(headers.values());
    }

    public Edge edge(UUID id) {
        return headers(new HistoryFilter(null,null,null,null,null,null),id).stream().findFirst().orElseThrow(MISSING::error);
    }

    public Frozen frozen(UUID id) {
        return jdbc.queryForObject("SELECT before_json,after_json FROM formal_merge_snapshot WHERE merge_id=UUID_TO_BIN(:id)",
                Map.of("id",id.toString()),(r,n) -> {
                    try { return new Frozen(json.readTree(r.getString(1)),json.readTree(r.getString(2))); }
                    catch (JsonProcessingException ex) { throw new SQLException(ex); }
                });
    }

    private static final String TREE = """
            WITH RECURSIVE branch(id,ref_type,ref_no) AS (
                SELECT id,ref_type,ref_no FROM formal_project WHERE BIN_TO_UUID(id) IN (:ids)
                UNION DISTINCT
                SELECT m.source_id,'CONTRACT',m.ref_no FROM formal_ref_alias m
                JOIN branch b ON b.id=m.owner_id WHERE m.active_key=1
            )
            """;

    private List<String> members(Edge e) {
        var ids=new ArrayList<>(e.sources());
        ids.add(e.target());
        return ids.stream().sorted().map(UUID::toString).toList();
    }

    public Set<Ref> references(Edge e) {
        return new HashSet<>(jdbc.query(TREE+"SELECT ref_type,ref_no FROM branch",
                Map.of("ids",members(e)),(r,n)->new Ref(r.getString(1),r.getString(2))));
    }

    // 以源分支为边界，包含更早的别号；同一 ID 从主编号改入源编号也算新增。
    public int routed(Edge e) {
        return jdbc.queryForObject(TREE+"""
                SELECT COUNT(DISTINCT r.id) FROM revenue_entry r JOIN branch b
                    ON r.sync_ref_type=b.ref_type AND r.sync_ref_no COLLATE utf8mb4_0900_ai_ci=b.ref_no
                WHERE r.active_key=1 AND r.recognition IS NOT NULL AND r.recognized_amount<>0
                  AND NOT EXISTS (
                    SELECT 1 FROM formal_merge_snapshot s
                    JOIN JSON_TABLE(s.before_json,'$.revenues[*]' COLUMNS(
                        eid CHAR(36) PATH '$.entryId',rt VARCHAR(12) PATH '$.refType',
                        rn VARCHAR(100) COLLATE utf8mb4_0900_ai_ci PATH '$.refNo')) j
                    JOIN branch old ON j.rt IN ('BIZ','CONTRACT') AND old.ref_no=REGEXP_REPLACE(j.rn,'^[[:space:]　]+|[[:space:]　]+$','')
                    WHERE s.merge_id=UUID_TO_BIN(:id) AND UUID_TO_BIN(j.eid)=r.id)
                """,Map.of("ids",e.sources().stream().map(UUID::toString).toList(),"id",e.id().toString()),Integer.class);
    }

    public void lock(Edge e) {
        var args = new MapSqlParameterSource("id",e.id().toString());
        for (var id : members(e)) {
            jdbc.queryForList("SELECT id FROM formal_project WHERE id=UUID_TO_BIN(:pid) FOR UPDATE",
                    args.addValue("pid",id.toString()));
        }
        if (jdbc.queryForList("SELECT id FROM formal_project_merge WHERE id=UUID_TO_BIN(:id) AND active_key=1 FOR UPDATE",args)
                .isEmpty()) throw CONFLICT.error();
    }

    public boolean pending(Edge e) {
        return jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_project p WHERE BIN_TO_UUID(p.id) IN (:ids)
                  AND (EXISTS(SELECT 1 FROM formal_approval_item i WHERE i.project_id=p.id AND i.pending_key=1)
                    OR EXISTS(SELECT 1 FROM formal_pending_reference r WHERE r.ref_type=p.ref_type AND r.ref_no=p.ref_no)))
                """,Map.of("ids",members(e)),Boolean.class);
    }

    public void restore(Edge e,UUID actor,String reason,JsonNode before) {
        var args = new MapSqlParameterSource("id",e.id().toString()).addValue("actor",actor.toString())
                .addValue("reason",reason).addValue("target",e.target().toString());
        check(jdbc.update("""
                UPDATE formal_project_merge SET status='ROLLED_BACK',rolled_back_at=UTC_TIMESTAMP(6),
                    rolled_back_by=UUID_TO_BIN(:actor),rollback_reason=:reason WHERE id=UUID_TO_BIN(:id) AND active_key=1
                """,args));
        if (jdbc.update("""
                UPDATE formal_ref_alias SET deleted_at=UTC_TIMESTAMP(6) WHERE merge_id=UUID_TO_BIN(:id) AND active_key=1
                """,args)!=e.sources().size()) throw CONFLICT.error();
        for (var link : before.path("opportunities")) {
            String source=link.path("projectId").asText();
            if (e.target().toString().equals(source)) continue;
            if (!e.sources().contains(uuid(source))) throw CONFLICT.error();
            args.addValue("source",source);
            String origin=link.get("originId").asText();
            args.addValue("origin",origin).addValue("opp",link.get("opportunityId").asText());
            check(jdbc.update(origin.equals(source) ? """
                    DELETE FROM formal_merge_opportunity WHERE origin_id=UUID_TO_BIN(:origin)
                        AND project_id=UUID_TO_BIN(:target) AND opportunity_id=UUID_TO_BIN(:opp)
                    """ : """
                    UPDATE formal_merge_opportunity SET project_id=UUID_TO_BIN(:source) WHERE origin_id=UUID_TO_BIN(:origin)
                        AND project_id=UUID_TO_BIN(:target) AND opportunity_id=UUID_TO_BIN(:opp)
                    """,args));
        }
        var rows=new ArrayList<JsonNode>();
        rows.add(before.get("target"));
        rows.addAll(sources(before));
        if (!new HashSet<>(members(e)).equals(rows.stream().map(r->r.get("id").asText())
                .collect(java.util.stream.Collectors.toSet()))) throw CONFLICT.error();
        for (var row:rows) {
            for (String key : List.of("city_id","province_id","source_province","source_org","opportunity_id","unified_name",
                    "opportunity_name","contract_name","report_name","revenue_name","contract_amount","net5g",
                    "gewu","big_data","wangwu")) args.addValue(key,row.path(key).asText(null));
            FormalRegionMapper.bind(args,FormalRegionMapper.catalog(jdbc).resolve(
                    row.path("source_province").asText(null),row.path("source_org").asText(null)));
            args.addValue("edited",row.path("manually_edited").asBoolean()).addValue("locked",row.get("name_locked").asBoolean()).addValue("benchmark",row.get("benchmark").asBoolean())
                    .addValue("pid",row.get("id").asText());
            check(jdbc.update("""
                    UPDATE formal_project SET manually_edited=:edited,merged_by_id=NULL,deleted_at=NULL,city_id=UUID_TO_BIN(:city_id),
                        province_id=UUID_TO_BIN(:province_id),source_province=:source_province,source_org=:source_org,
                        source_province_id=:sourceProvinceId,source_city_id=:sourceCityId,
                        opportunity_id=UUID_TO_BIN(:opportunity_id),unified_name=:unified_name,name_locked=:locked,
                        opportunity_name=:opportunity_name,contract_name=:contract_name,report_name=:report_name,
                        revenue_name=:revenue_name,benchmark=:benchmark,contract_amount=:contract_amount,
                        net5g=:net5g,gewu=:gewu,big_data=:big_data,wangwu=:wangwu
                    WHERE id=UUID_TO_BIN(:pid) AND ((id=UUID_TO_BIN(:target) AND active_key=1)
                        OR merged_by_id=UUID_TO_BIN(:id))
                    """,args));
        }
    }

    public static List<JsonNode> sources(JsonNode image) {
        if (!image.has("sources")) return List.of(image.get("source"));
        var rows=new ArrayList<JsonNode>();
        image.get("sources").forEach(rows::add);
        return rows;
    }

    private void check(int count) {
        if (count!=1) throw CONFLICT.error();
    }
}
