package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.jdbc.core.namedparam.*;
import com.pluto.ndi.shared.web.PageResponse;

@Repository
public class FormalApprovalMapper {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public FormalApprovalMapper(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    private String encode(Object snapshot) {
        try { return snapshot == null ? null : json.writeValueAsString(snapshot); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }

    private <T> T decode(String value, Class<T> type) {
        try { return value == null ? null : json.readValue(value, type); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }

    public void claim(UUID id, String type, String number) {
        jdbc.update("INSERT INTO formal_pending_reference(ref_type,ref_no,approval_id) VALUES(?,?,UUID_TO_BIN(?))",
                "CONTRACT", number, id.toString());
    }

    public void release(UUID id) {
        jdbc.update("DELETE FROM formal_pending_reference WHERE approval_id=UUID_TO_BIN(?)", id.toString());
    }

    public long revision(UUID project) {
        return jdbc.queryForObject("SELECT manual_revision FROM formal_project WHERE id=UUID_TO_BIN(?)",
                Long.class,project.toString());
    }

    // Both unique reservations must belong to this ticket before ignoring a pending flag.
    public boolean owns(UUID approval, UUID project) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_approval_item i
                    JOIN formal_project p ON p.id=i.project_id AND p.ref_type=i.ref_type AND p.ref_no=i.ref_no
                    JOIN formal_pending_reference r ON r.ref_type=i.ref_type AND r.ref_no=i.ref_no
                      AND r.approval_id=i.approval_id
                    WHERE i.approval_id=UUID_TO_BIN(?) AND i.project_id=UUID_TO_BIN(?) AND i.pending_key=1)
                """,Boolean.class,approval.toString(),project.toString()));
    }

    public UUID reserve(UUID actor,String type,List<Change> changes,boolean direct,FormalMerge.Payload payload, String policyJson) {
        var id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO formal_approval(id,kind,status,applicant_id,submitted_at,merge_payload,approver_policy_json)
            VALUES(UUID_TO_BIN(?),?,?,UUID_TO_BIN(?),UTC_TIMESTAMP(6),?,?)
            """,id.toString(),type,direct ? "DIRECT" : "PENDING",actor.toString(),encode(payload),policyJson);
        int index = 0;
        for (var change : changes) {
            var next = (change.after()==null ? change.before() : change.after()).data();
            claim(id, next.refType(), next.refNo());
            if (change.before()!=null && !change.before().data().refNo().equals(next.refNo()))
                claim(id,"CONTRACT",change.before().data().refNo());
            jdbc.update("""
                INSERT INTO formal_approval_item(approval_id,row_no,action_code,project_id,base_version,
                    ref_type,ref_no,before_json,after_json)
                VALUES(UUID_TO_BIN(?),?,?,UUID_TO_BIN(?),?,?,?,?,?)
                """,id.toString(),++index,payload!=null ? "MERGE" : change.after()==null ? "DELETE" : change.projectId()==null ? "CREATE" : "EDIT",
                    Objects.toString(change.projectId(),null),change.baseVersion(),"CONTRACT",next.refNo(),
                    encode(change.before()),encode(change.after()));
        }
        return id;
    }

    public void finish(UUID actor, UUID id, Decision decision) {
        if (decision != null && jdbc.update("""
                UPDATE formal_approval SET status=?,reviewer_id=UUID_TO_BIN(?),decided_at=UTC_TIMESTAMP(6),
                    opinion=?,version_no=version_no+1
                WHERE id=UUID_TO_BIN(?) AND status='PENDING' AND version_no=?
                """, decision.decision(),actor.toString(),decision.opinion(),id.toString(),decision.version())!=1)
            throw FormalError.CONFLICT.error();
        releaseReservations(id);
    }

    public void withdraw(UUID id, long version) {
        if (jdbc.update("""
                UPDATE formal_approval SET status='WITHDRAWN',decided_at=UTC_TIMESTAMP(6),version_no=version_no+1
                WHERE id=UUID_TO_BIN(?) AND status='PENDING' AND version_no=?
                """, id.toString(), version) != 1) throw FormalError.CONFLICT.error();
        releaseReservations(id);
    }

    private void releaseReservations(UUID id) {
        release(id);
        jdbc.update("UPDATE formal_approval_item SET released_at=UTC_TIMESTAMP(6) WHERE approval_id=UUID_TO_BIN(?)",
                id.toString());
    }

    // Filter both sides of every item before paging, loading full snapshots only for the page.
    public PageResponse<Ticket> page(UUID actor,String view,String type,
                                     java.util.function.Predicate<ApprovalScope> visible,int page,int size) {
        var args=new MapSqlParameterSource("actor",actor.toString()).addValue("view",view).addValue("kind",type);
        var allowed=new LinkedHashMap<UUID,Boolean>();
        new NamedParameterJdbcTemplate(jdbc).query("""
            SELECT BIN_TO_UUID(a.id),BIN_TO_UUID(a.applicant_id),a.approver_policy_json,
                   i.before_json->>'$.data.provinceId',i.before_json->>'$.data.cityId',
                   i.after_json->>'$.data.provinceId',i.after_json->>'$.data.cityId',
                   a.kind,i.before_json IS NOT NULL,i.after_json IS NOT NULL
            FROM formal_approval a JOIN formal_approval_item i ON i.approval_id=a.id
            WHERE a.status<>'DIRECT' AND (:kind IS NULL OR a.kind=:kind)
              AND ((:view='inbox' AND a.status='PENDING')
                OR (:view='submitted' AND a.applicant_id=UUID_TO_BIN(:actor))
                OR (:view='records' AND a.status IN ('APPROVED','REJECTED')))
            ORDER BY a.submitted_at DESC,a.id
            """,args,r -> {
                UUID id=UUID.fromString(r.getString(1));
                if (Boolean.FALSE.equals(allowed.get(id))) return;
                allowed.put(id,visible.test(new ApprovalScope(r.getString(8),UUID.fromString(r.getString(2)),
                        r.getString(3),r.getBoolean(9),uuid(r.getString(4)),uuid(r.getString(5)),
                        r.getBoolean(10),uuid(r.getString(6)),uuid(r.getString(7)))));
            });
        var ids=allowed.entrySet().stream().filter(Map.Entry::getValue).map(e->e.getKey().toString()).toList();
        var selected=ids.stream().skip((long)page*size).limit(size).toList();
        var tickets=selected.isEmpty() ? List.<Ticket>of() : read(
                "SELECT * FROM formal_approval WHERE BIN_TO_UUID(id) IN (:ids)",args.addValue("ids",selected));
        return new PageResponse<>(tickets,page,size,ids.size(),Math.ceilDiv(ids.size(), size));
    }

    private static UUID uuid(String value) {
        return value==null || "null".equals(value) ? null : UUID.fromString(value);
    }

    public Ticket ticket(UUID id,boolean lock) {
        if (lock) jdbc.queryForList("SELECT id FROM formal_approval WHERE id=UUID_TO_BIN(?) FOR UPDATE", id.toString());
        return read("SELECT * FROM formal_approval WHERE id=UUID_TO_BIN(:id) AND status<>'DIRECT'",
                new MapSqlParameterSource("id",id.toString())).stream().findFirst().orElseThrow(FormalError.MISSING::error);
    }

    private List<Ticket> read(String heads,MapSqlParameterSource args) {
        Map<UUID,Ticket> tickets = new LinkedHashMap<>();
        new NamedParameterJdbcTemplate(jdbc).query("""
            SELECT BIN_TO_UUID(a.id) aid,a.kind,a.merge_payload,a.approver_policy_json,a.status,a.version_no,a.submitted_at,
                   BIN_TO_UUID(a.applicant_id) applicant,u.display_name,BIN_TO_UUID(i.project_id) pid,
                   i.base_version,i.before_json,i.after_json
            FROM (
            """+heads+"""
            ) a JOIN formal_approval_item i ON i.approval_id=a.id
            JOIN identity_user_account u ON u.id=a.applicant_id
            ORDER BY a.submitted_at DESC,a.id,i.row_no
            """,args,r->{
                UUID aid = UUID.fromString(r.getString("aid"));
                if (!tickets.containsKey(aid)) tickets.put(aid,new Ticket(aid,r.getString("kind"),r.getString("status"),
                        UUID.fromString(r.getString("applicant")),r.getString("display_name"),
                        r.getTimestamp("submitted_at").toInstant(),r.getLong("version_no"),new ArrayList<>(),
                        decode(r.getString("merge_payload"),FormalMerge.Payload.class),r.getString("approver_policy_json")));
                var pid = r.getString("pid");
                tickets.get(aid).changes().add(new Change(pid==null ? null : UUID.fromString(pid),
                        r.getObject("base_version",Long.class),decode(r.getString("before_json"),Snapshot.class),decode(r.getString("after_json"),Snapshot.class)));
            });
        return List.copyOf(tickets.values());
    }
}
