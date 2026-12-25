package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.Products;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.util.*;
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

    public Map<String,Object> image(UUID target, UUID source, List<?> revenues) {
        var links = jdbc.queryForList("""
                SELECT BIN_TO_UUID(l.origin_id) originId,BIN_TO_UUID(l.project_id) projectId,
                       BIN_TO_UUID(l.opportunity_id) opportunityId,p.project_name name
                FROM (
                    SELECT origin_id,project_id,opportunity_id FROM formal_merge_opportunity
                    WHERE project_id IN (UUID_TO_BIN(:target),UUID_TO_BIN(:source))
                    UNION ALL
                    SELECT id,id,opportunity_id FROM formal_project
                    WHERE id IN (UUID_TO_BIN(:target),UUID_TO_BIN(:source)) AND opportunity_id IS NOT NULL
                ) l JOIN project_project p ON p.id=l.opportunity_id ORDER BY l.origin_id
                """, Map.of("target",target.toString(),"source",source.toString()));
        return Map.of("target", raw(target), "source", raw(source), "opportunities", links, "revenues", revenues);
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
        return row;
    }

    public void apply(UUID id, String number, UUID actor, UUID reviewer, UUID approval, String reason,
                      UUID source, Map<String,Object> merged) {
        var args = new MapSqlParameterSource("id",id.toString()).addValue("number",number)
                .addValue("actor",actor.toString()).addValue("reviewer",Objects.toString(reviewer,null))
                .addValue("approval",Objects.toString(approval,null)).addValue("reason",reason)
                .addValue("target",merged.get("id").toString()).addValue("source",source.toString());
        check(jdbc.update("""
                INSERT INTO formal_project_merge(id,merge_no,target_id,source_id,ref_type,ref_no,
                    target_manual_revision,operator_id,reviewer_id,approval_id,merge_reason,applied_at)
                SELECT UUID_TO_BIN(:id),:number,t.id,s.id,s.ref_type,s.ref_no,t.manual_revision,
                    UUID_TO_BIN(:actor),UUID_TO_BIN(:reviewer),UUID_TO_BIN(:approval),:reason,UTC_TIMESTAMP(6)
                FROM formal_project t CROSS JOIN formal_project s
                WHERE t.id=UUID_TO_BIN(:target) AND s.id=UUID_TO_BIN(:source) AND t.active_key=1 AND s.active_key=1
                """,args));
        check(jdbc.update("""
                INSERT INTO formal_ref_alias(id,ref_no,owner_id,source_id,merge_id,created_at)
                SELECT id,ref_no,target_id,source_id,id,applied_at FROM formal_project_merge WHERE id=UUID_TO_BIN(:id)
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
                SELECT id,:before,:after,JSON_OBJECT('mergeNo',merge_no,'operatorId',BIN_TO_UUID(operator_id),
                    'reviewerId',BIN_TO_UUID(reviewer_id),'approvalId',BIN_TO_UUID(approval_id),
                    'mergeReason',merge_reason,'appliedAt',applied_at,'targetManualRevision',target_manual_revision)
                FROM formal_project_merge WHERE id=UUID_TO_BIN(:id)
                """,Map.of("id",id.toString(),"before",encode(before),"after",encode(after))));
    }
}
