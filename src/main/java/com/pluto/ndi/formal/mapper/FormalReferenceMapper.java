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
        if (!lockStable(refs)) throw FormalError.CONFLICT.error();
    }

    public boolean lockStable(Collection<Ref> refs) {
        if (refs.isEmpty()) return true;
        if (refs.stream().anyMatch(ref -> com.pluto.ndi.formal.dto.RevenueReference.tooLong(ref.number())))
            throw FormalError.INVALID.error();
        var before = closure(refs);
        before.stream().map(Member::number).distinct().forEach(n -> lockOne(new Ref("CONTRACT",n)));
        var ids = before.stream().map(Member::id).filter(Objects::nonNull).distinct().sorted().toList();
        for (String id : ids) {
            jdbc.queryForObject("SELECT 1 FROM formal_project WHERE id=UUID_TO_BIN(?) FOR UPDATE",Integer.class,id);
        }
        for (String id : ids) {
            jdbc.queryForList("SELECT id FROM formal_ref_alias WHERE owner_id=UUID_TO_BIN(?) AND active_key=1 ORDER BY id FOR UPDATE",id);
        }
        return before.equals(closure(refs));
    }

    private record Member(String number,String id) {}

    // 收集直接编号、永久别名、上游和下游合并边。数据库按自身排序规则去重。
    private List<Member> closure(Collection<Ref> refs) {
        String encoded;
        try { encoded = json.writeValueAsString(refs); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
        return jdbc.query("""
                WITH RECURSIVE requested(n) AS (
                    SELECT DISTINCT n FROM JSON_TABLE(?, '$[*]' COLUMNS(
                        n VARCHAR(100) COLLATE utf8mb4_0900_ai_ci PATH '$.number')) j
                ), edges AS (
                    SELECT source_id a,owner_id b FROM formal_ref_alias WHERE active_key=1 AND source_id IS NOT NULL
                    UNION ALL SELECT owner_id,source_id FROM formal_ref_alias WHERE active_key=1 AND source_id IS NOT NULL
                ), seeds AS (
                    SELECT p.id FROM formal_project p JOIN requested q ON p.ref_no=q.n
                    WHERE p.active_key=1 OR (p.merged_by_id IS NULL AND p.auto_created AND NOT p.manually_edited
                        AND EXISTS(SELECT 1 FROM formal_ref_alias a WHERE a.owner_id=p.id AND a.active_key=1))
                    UNION SELECT a.owner_id FROM formal_ref_alias a JOIN requested q ON a.ref_no=q.n WHERE a.active_key=1
                ), tree(id) AS (
                    SELECT id FROM seeds UNION DISTINCT SELECT e.b FROM tree t JOIN edges e ON e.a=t.id
                )
                SELECT n,NULL pid FROM requested
                UNION SELECT p.ref_no,BIN_TO_UUID(p.id) FROM tree t JOIN formal_project p ON t.id=p.id
                UNION SELECT a.ref_no,NULL FROM tree t JOIN formal_ref_alias a ON a.owner_id=t.id WHERE a.active_key=1
                ORDER BY n,pid
                """,(rs,i)->new Member(rs.getString(1),rs.getString(2)),encoded);
    }

    private void lockOne(Ref ref) {
        // Upsert takes an exclusive record lock and keeps it until the business transaction ends.
        jdbc.update("""
                    INSERT INTO formal_ref_mutex(ref_type,ref_no) VALUES(?,?)
                    ON DUPLICATE KEY UPDATE ref_no=formal_ref_mutex.ref_no
                    """,ref.type(),ref.number());
    }

    public boolean isAlias(Ref ref) {
        return dormant(ref) || Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_ref_alias WHERE active_key=1 AND ref_no=?)
                """,Boolean.class,ref.number()));
    }

    public boolean occupied(Ref ref) {
        return dormant(ref) || Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_ref_alias WHERE active_key=1 AND ref_no=?)
                    OR EXISTS(SELECT 1 FROM formal_pending_reference WHERE ref_type=? AND ref_no=?)
                """,Boolean.class,ref.number(),ref.type(),ref.number()));
    }

    public void rejectAlias(Ref ref) {
        if (!alias(ref).isEmpty() || dormant(ref)) throw FormalError.ALIAS_LOCKED.error();
    }

    public void lockReservation(UUID request) {
        lock(jdbc.query("""
                SELECT ref_type,ref_no FROM formal_pending_reference WHERE approval_id=UUID_TO_BIN(?)
                """,(rs,i)->new Ref(rs.getString(1),rs.getString(2)),request.toString()));
    }

    public void checkReservation(Ref ref, UUID expected) {
        var owner=jdbc.queryForList("""
                SELECT BIN_TO_UUID(approval_id) FROM formal_pending_reference
                WHERE ref_type='CONTRACT' AND ref_no=?
                """,String.class,ref.number()).stream().findFirst().orElse(null);
        if (!Objects.equals(owner, Objects.toString(expected,null))) throw FormalError.NUMBER_PENDING.error();
    }

    public void remember(UUID project,String oldNumber) {
        jdbc.update("""
                INSERT INTO formal_ref_alias(id,ref_no,owner_id,created_at)
                VALUES(UUID_TO_BIN(UUID()),?,UUID_TO_BIN(?),UTC_TIMESTAMP(6))
                """,oldNumber,project.toString());
    }

    private boolean dormant(Ref ref) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_project p WHERE p.ref_no=? AND p.deleted_at IS NOT NULL
                    AND p.auto_created AND NOT p.manually_edited AND p.merged_by_id IS NULL
                    AND EXISTS(SELECT 1 FROM formal_ref_alias a WHERE a.owner_id=p.id AND a.active_key=1))
                """,Boolean.class,ref.number()));
    }

    private List<String> alias(Ref ref) {
        return jdbc.queryForList("""
                SELECT BIN_TO_UUID(owner_id) FROM formal_ref_alias
                WHERE ref_no=? AND active_key=1 FOR SHARE
                """,String.class,ref.number());
    }

    private List<String> successor(String id) {
        return jdbc.queryForList("""
                SELECT BIN_TO_UUID(owner_id) FROM formal_ref_alias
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
                        SELECT ref_type,ref_no FROM formal_project WHERE id=UUID_TO_BIN(?)
                          AND (active_key=1 OR (auto_created AND NOT manually_edited AND merged_by_id IS NULL))
                        FOR UPDATE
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
