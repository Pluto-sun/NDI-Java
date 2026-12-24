package com.pluto.ndi.formal.mapper;

import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import java.util.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class FormalReferenceMapper {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public FormalReferenceMapper(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void lock(Collection<Ref> refs) {
        if (refs.isEmpty()) return;
        if (refs.size()==1) {
            lockOne(refs.iterator().next());
            return;
        }
        String encoded;
        try { encoded = json.writeValueAsString(refs); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
        var sorted = jdbc.query("""
                SELECT DISTINCT t,n FROM JSON_TABLE(?, '$[*]' COLUMNS(
                    t VARCHAR(12) COLLATE utf8mb4_0900_ai_ci PATH '$.type',
                    n VARCHAR(100) COLLATE utf8mb4_0900_ai_ci PATH '$.number')) j ORDER BY t,n
                """,(r,i) -> new Ref(r.getString(1),r.getString(2)),encoded);
        sorted.forEach(this::lockOne);
    }

    private void lockOne(Ref ref) {
        // Upsert takes an exclusive record lock and keeps it until the business transaction ends.
        jdbc.update("""
                    INSERT INTO formal_ref_mutex(ref_type,ref_no) VALUES(?,?)
                    ON DUPLICATE KEY UPDATE ref_no=formal_ref_mutex.ref_no
                    """,ref.type(),ref.number());
    }

    public boolean isAlias(Ref ref) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_project_merge WHERE active_key=1 AND ref_type=? AND ref_no=?)
                """,Boolean.class,ref.type(),ref.number()));
    }

    public boolean occupied(Ref ref) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_project_merge WHERE active_key=1 AND ref_type=? AND ref_no=?)
                    OR EXISTS(SELECT 1 FROM formal_pending_reference WHERE ref_type=? AND ref_no=?)
                """,Boolean.class,ref.type(),ref.number(),ref.type(),ref.number()));
    }

    public void rejectAlias(Ref ref) {
        if (!alias(ref).isEmpty()) throw FormalError.CONFLICT.error();
    }

    private List<String> alias(Ref ref) {
        return jdbc.queryForList("""
                SELECT BIN_TO_UUID(target_id) FROM formal_project_merge
                WHERE ref_type=? AND ref_no=? AND active_key=1 FOR SHARE
                """,String.class,ref.type(),ref.number());
    }

    private List<String> successor(String id) {
        return jdbc.queryForList("""
                SELECT BIN_TO_UUID(target_id) FROM formal_project_merge
                WHERE source_id=UUID_TO_BIN(?) AND active_key=1 FOR SHARE
                """,String.class,id);
    }

    // Current reads also work when the calling revenue transaction already holds an older consistent snapshot.
    public Ref route(Ref ref) {
        lock(List.of(ref));
        var next = alias(ref);
        if (next.isEmpty()) return ref;
        var visited = new HashSet<String>();
        while (visited.add(next.getFirst())) {
            String id = next.getFirst();
            next = successor(id);
            if (next.isEmpty()) {
                var root = jdbc.query("""
                        SELECT ref_type,ref_no FROM formal_project WHERE id=UUID_TO_BIN(?) AND active_key=1 FOR UPDATE
                        """,(r,i) -> new Ref(r.getString(1),r.getString(2)),id)
                        .stream().findFirst();
                if (root.isPresent()) return root.get();
                // A concurrent merge can retire the candidate between the edge read and the project lock.
                next = successor(id);
                if (next.isEmpty()) throw FormalError.CONFLICT.error();
            }
        }
        throw FormalError.CONFLICT.error();
    }
}
