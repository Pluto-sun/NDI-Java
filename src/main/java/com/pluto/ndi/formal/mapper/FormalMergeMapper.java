package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.Products;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.util.*;
import com.pluto.ndi.formal.dto.FormalMerge.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class FormalMergeMapper {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;

    public FormalMergeMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public List<Alias> aliases(UUID root) {
        return jdbc.query("""
                WITH RECURSIVE tree(id) AS (
                    SELECT id FROM formal_project WHERE id=UUID_TO_BIN(:root)
                    UNION DISTINCT SELECT a.source_id FROM formal_ref_alias a JOIN tree t ON t.id=a.owner_id
                     WHERE a.active_key=1 AND a.source_id IS NOT NULL
                )
                SELECT a.ref_no,BIN_TO_UUID(a.owner_id),BIN_TO_UUID(a.source_id),BIN_TO_UUID(a.merge_id)
                  FROM tree t JOIN formal_ref_alias a ON a.owner_id=t.id WHERE a.active_key=1 ORDER BY a.ref_no
                """,Map.of("root",root.toString()),(r,n)->new Alias(r.getString(1),UUID.fromString(r.getString(2)),
                        r.getString(3)==null?null:UUID.fromString(r.getString(3)),
                        r.getString(4)==null?null:UUID.fromString(r.getString(4))));
    }

    public List<Ownership> ownership(Collection<UUID> ids) {
        return jdbc.query("""
                SELECT BIN_TO_UUID(origin_id) origin,BIN_TO_UUID(project_id),BIN_TO_UUID(opportunity_id)
                  FROM formal_merge_opportunity WHERE BIN_TO_UUID(project_id) IN (:ids)
                UNION ALL
                SELECT BIN_TO_UUID(id),BIN_TO_UUID(id),BIN_TO_UUID(opportunity_id)
                  FROM formal_project WHERE BIN_TO_UUID(id) IN (:ids) AND opportunity_id IS NOT NULL ORDER BY origin
                """,Map.of("ids",ids.stream().map(UUID::toString).toList()),(r,n)->new Ownership(
                        UUID.fromString(r.getString(1)),UUID.fromString(r.getString(2)),UUID.fromString(r.getString(3))));
    }

    public Map<String,Object> image(UUID target, List<UUID> sources, List<?> revenues) {
        var ids=new ArrayList<>(sources);
        ids.add(target);
        var links = jdbc.queryForList("""
                SELECT BIN_TO_UUID(l.origin_id) originId,BIN_TO_UUID(l.project_id) projectId,
                       BIN_TO_UUID(l.opportunity_id) opportunityId,p.project_name name
                FROM (
                    SELECT origin_id,project_id,opportunity_id FROM formal_merge_opportunity
                    WHERE BIN_TO_UUID(project_id) IN (:ids)
                    UNION ALL
                    SELECT id,id,opportunity_id FROM formal_project
                    WHERE BIN_TO_UUID(id) IN (:ids) AND opportunity_id IS NOT NULL
                ) l JOIN project_project p ON p.id=l.opportunity_id ORDER BY l.origin_id
                """, Map.of("ids",ids.stream().map(UUID::toString).toList()));
        return Map.of("target", raw(target), "sources", sources.stream().map(this::raw).toList(), "opportunities", links, "revenues", revenues);
    }

    private Map<String,Object> raw(UUID id) {
        var row = jdbc.queryForMap("""
                SELECT f.*,v.province_name,c.city_name FROM formal_project f
                JOIN organization_province v ON v.id=f.province_id
                LEFT JOIN organization_city c ON c.id=f.city_id WHERE f.id=UUID_TO_BIN(:id)
                """,Map.of("id",id.toString()));
        row.replaceAll((key,value) -> {
            if (value instanceof BigDecimal amount) return amount.toPlainString();
            if (value instanceof byte[] bytes && bytes.length == 16) {
                var buffer = ByteBuffer.wrap(bytes);
                return new UUID(buffer.getLong(),buffer.getLong());
            }
            return value;
        });
        row.put("aliases",aliases(id));
        return row;
    }

    public void apply(UUID id, String number, UUID actor, UUID reviewer, UUID approval, String reason,
                      List<UUID> sources, Map<String,Object> merged) {
        var args = new MapSqlParameterSource("id",id.toString()).addValue("number",number)
                .addValue("actor",actor.toString()).addValue("reviewer",Objects.toString(reviewer,null))
                .addValue("approval",Objects.toString(approval,null)).addValue("reason",reason)
                .addValue("target",merged.get("id").toString()).addValue("source",sources.getFirst().toString());
        check(jdbc.update("""
                INSERT INTO formal_project_merge(id,merge_no,target_id,source_id,ref_type,ref_no,
                    target_manual_revision,operator_id,reviewer_id,approval_id,merge_reason,applied_at)
                SELECT UUID_TO_BIN(:id),:number,t.id,s.id,s.ref_type,s.ref_no,t.manual_revision,
                    UUID_TO_BIN(:actor),UUID_TO_BIN(:reviewer),UUID_TO_BIN(:approval),:reason,UTC_TIMESTAMP(6)
                FROM formal_project t CROSS JOIN formal_project s
                WHERE t.id=UUID_TO_BIN(:target) AND s.id=UUID_TO_BIN(:source) AND t.active_key=1 AND s.active_key=1
                """,args));
        for (var source:sources) move(args.addValue("source",source.toString()));
        var p = (Products)merged.get("products");
        args.addValue("city",Objects.toString(merged.get("cityId"),null))
                .addValue("net",p==null?null:p.net5g()).addValue("gewu",p==null?null:p.gewu())
                .addValue("big",p==null?null:p.bigData()).addValue("wangwu",p==null?null:p.wangwu());
        for (String key : List.of("nameLocked","opportunityName","contractName","reportName","benchmark","contractAmount"))
            args.addValue(key,merged.get(key));
        check(jdbc.update("""
                UPDATE formal_project SET manually_edited=TRUE,city_id=UUID_TO_BIN(:city),name_locked=:nameLocked,
                    opportunity_name=:opportunityName,contract_name=:contractName,report_name=:reportName,
                    benchmark=:benchmark,contract_amount=:contractAmount,net5g=:net,gewu=:gewu,big_data=:big,wangwu=:wangwu
                WHERE id=UUID_TO_BIN(:target) AND active_key=1
                """,args));
    }

    private void move(MapSqlParameterSource args) {
        check(jdbc.update("""
                INSERT INTO formal_ref_alias(id,ref_no,owner_id,source_id,merge_id,created_at)
                SELECT UUID_TO_BIN(UUID()),p.ref_no,m.target_id,p.id,m.id,m.applied_at
                FROM formal_project_merge m JOIN formal_project p ON p.id=UUID_TO_BIN(:source)
                WHERE m.id=UUID_TO_BIN(:id) AND p.active_key=1
                """,args));
        jdbc.update("""
                UPDATE formal_merge_opportunity SET project_id=UUID_TO_BIN(:target) WHERE project_id=UUID_TO_BIN(:source)
                """,args);
        jdbc.update("""
                INSERT INTO formal_merge_opportunity(origin_id,project_id,opportunity_id)
                SELECT id,UUID_TO_BIN(:target),opportunity_id FROM formal_project
                WHERE id=UUID_TO_BIN(:source) AND opportunity_id IS NOT NULL
                """,args);
        check(jdbc.update("""
                UPDATE formal_project SET merged_by_id=UUID_TO_BIN(:id),deleted_at=UTC_TIMESTAMP(6),
                    opportunity_id=NULL,updated_at=UTC_TIMESTAMP(6),updated_by=UUID_TO_BIN(:actor),version_no=version_no+1
                WHERE id=UUID_TO_BIN(:source) AND active_key=1
                """,args));
    }

    private void check(int count) {
        if (count!=1) throw FormalError.CONFLICT.error();
    }

    public String encode(Object data) {
        try { return json.writeValueAsString(data); }
        catch (JsonProcessingException ex) { throw new IllegalStateException(ex); }
    }

    public void snapshot(UUID id, Map<String,Object> before, Map<String,Object> after) {
        check(jdbc.update("""
                INSERT INTO formal_merge_snapshot(merge_id,before_json,after_json,metadata_json)
                SELECT id,:before,:after,JSON_OBJECT('version',2,'mergeNo',merge_no,'operatorId',BIN_TO_UUID(operator_id),
                    'reviewerId',BIN_TO_UUID(reviewer_id),'approvalId',BIN_TO_UUID(approval_id),
                    'mergeReason',merge_reason,'appliedAt',applied_at,'targetManualRevision',target_manual_revision)
                FROM formal_project_merge WHERE id=UUID_TO_BIN(:id)
                """,Map.of("id",id.toString(),"before",encode(before),"after",encode(after))));
    }
}
