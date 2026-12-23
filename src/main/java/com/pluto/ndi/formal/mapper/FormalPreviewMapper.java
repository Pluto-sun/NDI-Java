package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalBatch.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import static com.pluto.ndi.formal.dto.FormalError.CONFLICT;

@Repository
public class FormalPreviewMapper {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public FormalPreviewMapper(JdbcTemplate jdbc,ObjectMapper json) {
        this.jdbc=jdbc;
        this.json=json;
    }

    private String encode(Object value) {
        try { return json.writeValueAsString(value); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }

    public Set<Integer> duplicates(List<PreviewRow> rows) {
        return new HashSet<>(jdbc.queryForList("""
            SELECT n FROM (
              SELECT n, COUNT(*) OVER (PARTITION BY kind, num COLLATE utf8mb4_0900_ai_ci) cnt
              FROM JSON_TABLE(?, '$[*]' COLUMNS(
                n INT PATH '$.rowNo', kind VARCHAR(12) PATH '$.incoming.refType',
                num VARCHAR(100) CHARACTER SET utf8mb4 PATH '$.incoming.refNo'
              )) refs WHERE num IS NOT NULL
            ) duplicates WHERE cnt>1
            """,Integer.class,encode(rows)));
    }

    public Preview save(UUID actor,List<PreviewRow> rows) {
        var id=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO formal_import_preview(id,actor_id,rows_json,created_at,expires_at)
            VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 24 HOUR)
            """,id.toString(),actor.toString(),encode(rows));
        return new Preview(id,0,rows);
    }

    public Draft lock(UUID actor,UUID id,long version) {
        return jdbc.query("""
            SELECT rows_json,result_json FROM formal_import_preview
            WHERE id=UUID_TO_BIN(?) AND actor_id=UUID_TO_BIN(?) AND version_no=?
              AND deleted_at IS NULL AND expires_at>UTC_TIMESTAMP(6) FOR UPDATE
            """,(r,i)->{
                try {
                    String result=r.getString("result_json");
                    return new Draft(Arrays.asList(json.readValue(r.getString("rows_json"),PreviewRow[].class)),
                            result==null ? null : json.readValue(result,Receipt.class));
                } catch (JsonProcessingException e) { throw new IllegalStateException(e); }
            },id.toString(),actor.toString(),version).stream().findFirst().orElseThrow(CONFLICT::error);
    }

    public void complete(UUID id,Receipt receipt) {
        if (jdbc.update("UPDATE formal_import_preview SET result_json=? WHERE id=UUID_TO_BIN(?) AND result_json IS NULL",
                encode(receipt),id.toString())!=1) throw CONFLICT.error();
    }
}
