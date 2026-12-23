package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.PageResponse;
import java.time.*;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@Transactional(readOnly=true)
public class FormalService {
    private static final String START = "approval.formal_project:initiate";
    private static final String REVIEW = "approval.formal_project:approve";
    private final FormalMapper rows;
    private final FormalApprovalMapper approvals;
    private final IdentityDirectory identity;
    private final OrganizationDirectory org;
    private final AuditWriter audit;
    private final ObjectMapper json;
    private final Clock clock;

    public FormalService(FormalMapper rows, FormalApprovalMapper approvals, IdentityDirectory identity,
                         OrganizationDirectory org, AuditWriter audit, ObjectMapper json, Clock clock) {
        this.rows=rows; this.approvals=approvals; this.identity=identity; this.org=org;
        this.audit=audit; this.json=json; this.clock=clock;
    }

    private void require(UUID actor, String key) {
        if (!identity.hasPermission(actor,key)) throw DENIED.error();
    }

    private ProjectDataScope scope(UUID actor, String key) {
        return identity.findPermissionScope(actor,key).orElseThrow(DENIED::error);
    }

    private Scope filterScope(UUID actor, String key) {
        require(actor,"projects:view");
        var s=scope(actor,key);
        return new Scope(s.level()==ProjectDataScope.Level.NATIONAL,s.provinceIds(),
                s.level()==ProjectDataScope.Level.CITY ? s.organizationId() : s.additionalCity());
    }

    public Reference reference(UUID actor) {
        require(actor,"projects:view");
        return new Reference(org.findEnabledProvinces(),org.findEnabledCities(),rows.industries());
    }

    public Kpi kpi(UUID actor) {
        require(actor,"projects:view");
        return rows.kpi(Year.now(clock.withZone(ZoneId.of("Asia/Shanghai"))).getValue());
    }

    public PageResponse<Map<String,Object>> list(UUID actor, Filter filter, int page, int size) {
        var scope=filterScope(actor,"projects:view");
        var total=rows.count(filter,scope);
        var items=rows.list(filter,scope,(long)page*size,size);
        items.forEach(editAccess(actor));
        return new PageResponse<>(items,page,size,total,(int)((total+size-1)/size));
    }

    public byte[] export(UUID actor, Filter filter) {
        return FormalExport.write(rows.list(filter,filterScope(actor,"projects:export"),0,Integer.MAX_VALUE));
    }

    private boolean contains(ProjectDataScope s, Map<String,Object> row) {
        return s.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"));
    }

    private java.util.function.Consumer<Map<String,Object>> editAccess(UUID actor) {
        var edit = identity.findPermissionScope(actor,"projects:edit");
        boolean bypass = direct(actor);
        var initiate = identity.findPermissionScope(actor,START);
        boolean inbox = identity.hasPermission(actor,"approvals:view");
        return item -> item.put("canEdit", !Boolean.TRUE.equals(item.get("pendingApproval"))
                && edit.filter(s -> contains(s,item)).isPresent()
                && (bypass || inbox && initiate.filter(s -> contains(s,item)).isPresent()));
    }

    public Map<String,Object> detail(UUID actor, UUID id) {
        var s=scope(actor,"projects:view");
        var item=rows.detail(id,false);
        if (!contains(s,item)) throw DENIED.error();
        editAccess(actor).accept(item);
        return item;
    }

    public Map<String,Object> conflict(UUID actor, NumberCheck ref) {
        var s=scope(actor,"projects:view");
        var id=rows.existing(ref.refType(),ref.refNo());
        if (id.isEmpty()) return Map.of();
        var item=rows.detail(id.get(),false);
        if (!contains(s,item)) throw CONFLICT.error();
        return Map.of("existing",detail(actor,id.get()));
    }

    private boolean direct(UUID actor) {
        return identity.findProjectUser(actor).orElseThrow(DENIED::error).roleCodes().stream()
                .anyMatch(r->r.equals("SYSTEM_ADMIN") || r.equals("GROUP_REVIEWER"));
    }

    private boolean covers(ProjectDataScope s, Snapshot snap) {
        return snap==null || s.contains(snap.data().provinceId(),snap.data().cityId());
    }

    private boolean covers(ProjectDataScope s, Change c) {
        return covers(s,c.before()) && covers(s,c.after());
    }

    private void authorize(UUID actor, Change change, boolean pending) {
        var action=change.projectId()==null ? "projects:create" : "projects:edit";
        if (!covers(scope(actor,action),change)) throw DENIED.error();
        if ("OVERWRITE".equals(change.after().data().action())
                && !covers(scope(actor,"projects:create"),change)) throw DENIED.error();
        if (pending) {
            require(actor,"approvals:view");
            if (!covers(scope(actor,START),change)) throw DENIED.error();
        }
    }

    private Snapshot before(Map<String,Object> row) {
        if (row==null) return null;
        var data=json.convertValue(row,FormalWrite.class);
        return new Snapshot(data.normalized(data.sourceProvince(),data.unifiedName(),data.contractName(),
                Boolean.TRUE.equals(row.get("nameLocked"))),(String)row.get("province"),(String)row.get("city"));
    }

    private String source(FormalWrite w) {
        w.products().checkedTotal(w.contractAmount());
        org.findOptionalCityLocation(w.provinceId(),w.cityId()).orElseThrow(INVALID::error);
        if (w.industryCode()!=null && !rows.industries().containsKey(w.industryCode())) throw INVALID.error();
        return org.findEnabledProvinceByName(w.sourceProvince().strip()).orElseThrow(INVALID::error).name();
    }

    private Snapshot proposal(FormalWrite w, Map<String,Object> row) {
        String source=source(w);
        var old=row==null ? Map.<String,Object>of() : row;
        boolean locked=Boolean.TRUE.equals(old.get("nameLocked"));
        String contract=w.contractName();
        if (contract==null || contract.isBlank()) contract=(String)old.get("contractName");

        String name=w.unifiedName();
        if (!w.confirmName()) {
            if (locked) name=(String)old.get("unifiedName");
            else for (Object candidate:new Object[]{old.get("reportName"),old.get("revenueName"),contract,
                    old.get("opportunityName"),old.get("unifiedName")}) {
                if (candidate instanceof String text && !text.isBlank()) { name=text; break; }
            }
        }
        return new Snapshot(w.normalized(source,name,contract,locked || w.confirmName()),
                org.findProvinceNames(List.of(w.provinceId())).get(w.provinceId()),
                w.cityId()==null ? null : org.findCityNames(List.of(w.cityId())).get(w.cityId()));
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result rename(UUID actor, UUID id, Rename name) {
        var row=target(actor,id,name.version());
        var old=before(row).data();
        return submit(actor,id,row,old.normalized(old.sourceProvince(),name.unifiedName(),old.contractName(),true));
    }

    private Map<String,Object> target(UUID actor, UUID id, Long version) {
        var edit=scope(actor,"projects:edit");
        var row=rows.detail(id,true);
        if (!contains(edit,row)) throw DENIED.error();
        if (!Objects.equals(row.get("version"),version) || Boolean.TRUE.equals(row.get("pendingApproval")))
            throw CONFLICT.error();
        return row;
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result save(UUID actor, UUID id, FormalWrite w) {
        if (id!=null) {
            if (w.version()==null) throw INVALID.error();
            return submit(actor,id,target(actor,id,w.version()),w);
        }
        require(actor,"projects:create");
        if ("SKIP".equals(w.action())) return new Result("SKIPPED",null,null,0,1);
        if ("OVERWRITE".equals(w.action()) && w.existing()!=null) {
            var key=w.existing();
            var row=target(actor,key.id(),key.version());
            if (!rows.existing(w.refType(),w.refNo()).filter(key.id()::equals).isPresent()) throw CONFLICT.error();
            return submit(actor,key.id(),row,w);
        }
        if (!"CREATE".equals(w.action()) || w.existing()!=null) throw INVALID.error();
        return submit(actor,null,null,w);
    }

    private Result submit(UUID actor, UUID id, Map<String,Object> row, FormalWrite write) {
        var change=new Change(id,row==null ? null : (Long)row.get("version"),before(row),proposal(write,row));
        boolean bypass=direct(actor);
        authorize(actor,change,!bypass);
        String kind=id==null ? "CREATE" : "EDIT";
        try {
            // Even immediate writes acquire the same unique reservation until transaction commit.
            var ticket=approvals.reserve(actor,kind,List.of(change),bypass);
            checkNumber(change);
            if (!bypass) {
                audit.record(actor,"FORMAL_APPROVAL",ticket,"SUBMIT",Map.of("kind",kind));
                return new Result("PENDING",id,ticket,0,0);
            }
            var applied=apply(actor,change);
            approvals.finish(actor,ticket,null);
            return new Result("APPLIED",applied,null,1,0);
        } catch (DuplicateKeyException | PessimisticLockingFailureException ex) { throw CONFLICT.error(); }
    }

    private void checkNumber(Change c) {
        var d=c.after().data();
        if (rows.existing(d.refType(),d.refNo()).filter(id->!id.equals(c.projectId())).isPresent())
            throw CONFLICT.error();
    }

    private UUID apply(UUID actor, Change c) {
        var id=rows.apply(actor,c);
        audit.record(actor,"FORMAL_PROJECT",id,c.projectId()==null ? "CREATE" : "EDIT",Map.of("change",c));
        return id;
    }

    private Optional<ProjectDataScope> reviewer(UUID actor) {
        require(actor,"approvals:view");
        return identity.findPermissionScope(actor,REVIEW);
    }

    private boolean canReview(Optional<ProjectDataScope> s, Ticket t) {
        return s.filter(scope->t.changes().stream().allMatch(c->covers(scope,c))).isPresent();
    }

    public PageResponse<Approval> tickets(UUID actor,String view,int page,int size) {
        var s=reviewer(actor);
        require(actor,view.equals("submitted") ? START : REVIEW);
        var items=approvals.tickets(actor,view,null,false).stream()
                .filter(t->view.equals("submitted") || canReview(s,t)).toList();
        var result=items.stream().skip((long)page*size).limit(size)
                .map(t->FormalDiff.summary(t,canReview(s,t),false)).toList();
        return new PageResponse<>(result,page,size,items.size(),(items.size()+size-1)/size);
    }

    private Ticket ticket(UUID actor,UUID id,boolean lock) {
        return approvals.tickets(actor,null,id,lock).stream().findFirst().orElseThrow(MISSING::error);
    }

    public Approval approval(UUID actor,UUID id) {
        var s=reviewer(actor);
        var t=ticket(actor,id,false);
        boolean allowed=canReview(s,t);
        if (!allowed && !(actor.equals(t.applicantId()) && identity.hasPermission(actor,START))) throw DENIED.error();
        return FormalDiff.summary(t,allowed,true);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result decide(UUID actor,UUID id,Decision decision) {
        try { return decideLocked(actor,id,decision); }
        catch (DuplicateKeyException | PessimisticLockingFailureException ex) { throw CONFLICT.error(); }
    }

    private Result decideLocked(UUID actor,UUID id,Decision decision) {
        var t=ticket(actor,id,true);
        if (!canReview(reviewer(actor),t)) throw DENIED.error();
        if (!"PENDING".equals(t.status()) || !Objects.equals(t.version(),decision.version())) throw CONFLICT.error();
        boolean approve="APPROVED".equals(decision.decision());
        UUID project=null;
        if (approve) {
            var changes=t.changes().stream().sorted(Comparator.comparing(Change::projectId,
                    Comparator.nullsLast(Comparator.naturalOrder()))).toList();
            for (var c:changes) {
                authorize(t.applicantId(),c,true);
                if (c.projectId()!=null && !Objects.equals(rows.detail(c.projectId(),true).get("version"),c.baseVersion()))
                    throw CONFLICT.error();
                source(c.after().data());
                checkNumber(c);
                project=apply(actor,c);
            }
        }
        approvals.finish(actor,id,decision);
        audit.record(actor,"FORMAL_APPROVAL",id,decision.decision(),Map.of("applicant",t.applicantId()));
        return new Result(approve ? "APPLIED" : "REJECTED",project,id,approve ? t.changes().size() : 0,0);
    }
}
