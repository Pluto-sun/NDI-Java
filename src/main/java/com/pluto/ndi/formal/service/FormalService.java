package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.excel.ExportFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import com.pluto.ndi.shared.excel.ListColumnHiddenProvider;
import com.pluto.ndi.shared.web.PageResponse;
import java.time.*;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.identity.dto.ApprovalOperationType.FORMAL_PROJECT;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@Transactional(readOnly=true)
public class FormalService {
    private final FormalNumbers numbers;

    FormalNumbers numbers() { return numbers; }
    private final ApprovalPolicyService policies;
    private final FormalMergeService merge;
    private final FormalMapper rows;
    private final FormalReferenceMapper refs;
    private final FormalRevenueSyncMapper revenueRows;

    @Transactional(readOnly = true)
    public FormalProductRules productRules() {
        return new FormalProductRules(revenueRows.findEnabledDigitalMappings());
    }

    private final FormalApprovalMapper approvals;
    private final IdentityDirectory identity;
    private final OrganizationDirectory org;
    private final AuditWriter audit;
    private final ObjectMapper json;
    private final Clock clock;
    private final FormalRevenueSyncService revenueSync;
    private ListColumnHiddenProvider hiddenProvider;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setHiddenProvider(ListColumnHiddenProvider hiddenProvider) {
        this.hiddenProvider = hiddenProvider;
    }

    public FormalService(FormalMapper rows, FormalApprovalMapper approvals, IdentityDirectory identity,
                         OrganizationDirectory org, AuditWriter audit, ObjectMapper json, Clock clock,
                         FormalRevenueSyncService revenueSync, FormalRevenueSyncMapper revenueRows, FormalReferenceMapper refs,
                         FormalMergeService merge, ApprovalPolicyService policies) {
        this.numbers=new FormalNumbers(rows,refs,identity,json);
        this.policies=policies;
        this.merge=merge;
        this.refs=refs; this.revenueRows=revenueRows;
        this.rows=rows; this.approvals=approvals; this.identity=identity; this.org=org;
        this.audit=audit; this.json=json; this.clock=clock; this.revenueSync=revenueSync;
    }

    static boolean isMergeableAutoCreated(Map<String,Object> row) {
        return row != null
                && Boolean.TRUE.equals(row.get("autoCreated"))
                && !Boolean.TRUE.equals(row.get("manuallyEdited"))
                && row.get("contractAmount") == null;
    }

    void require(UUID actor, String key) {
        if (!identity.hasPermission(actor,key)) throw DENIED.error();
    }

    ProjectDataScope scope(UUID actor, String key) {
        return identity.findPermissionScope(actor,key).orElseThrow(DENIED::error);
    }

    private Scope filterScope(UUID actor, String key) {
        require(actor,"projects:view");
        return sqlScope(scope(actor,key));
    }

    Scope sqlScope(ProjectDataScope s) {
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
        return list(actor, filter, page, size, null, null);
    }

    public PageResponse<Map<String,Object>> list(UUID actor, Filter filter, int page, int size,
            String sortField, String sortDirection) {
        var scope=filterScope(actor,"projects:view");
        var total=rows.count(filter,scope);
        var items=rows.list(filter,scope,(long)page*size,size,sortField,sortDirection);
        items.forEach(editAccess(actor).andThen(this::formatAmounts));
        return new PageResponse<>(items,page,size,total,(int)((total+size-1)/size));
    }

    @Transactional
    public byte[] export(UUID actor, Filter filter) {
        return download(actor, filter, new org.springframework.util.LinkedMultiValueMap<>()).getBody();
    }

    @Transactional
    public ResponseEntity<byte[]> download(UUID actor, Filter filter, MultiValueMap<String, String> query) {
        var format = ExportFormat.from(query, ExportFormat.XLSX);
        var requestedFields = ExportColumnSelector.parseQueryFields(query);
        var scope = sqlScope(scope(actor, "projects:export"));
        var hidden = hiddenProvider == null ? Set.<String>of() : hiddenProvider.hiddenFields("FORMAL_PROJECTS");
        var selected = ExportColumnSelector.select(FormalExport.SPEC, requestedFields, hidden);
        var items = rows.list(filter, scope, 0, Integer.MAX_VALUE, query.getFirst("sortField"), query.getFirst("sortDirection"));
        var bytes = FormalExport.write(items, selected, format);
        audit.record(actor, "FORMAL_PROJECT", null, "EXPORTED",
                Map.of("format", format.extension(), "count", items.size(), "fieldCount", selected.size()));
        return format.attachment("formal-projects", bytes);
    }

    private boolean contains(ProjectDataScope s, Map<String,Object> row) {
        return s.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"));
    }

    private java.util.function.Consumer<Map<String,Object>> editAccess(UUID actor) {
        var edit = identity.findPermissionScope(actor,"projects:edit");
        boolean allowed = direct(actor) || identity.hasPermission(actor,"approvals:view");
        boolean admin = identity.isSystemAdministrator(actor);
        return item -> {
            boolean editable=allowed && !Boolean.TRUE.equals(item.get("pendingApproval"))
                    && edit.filter(s->contains(s,item)).isPresent();
            item.put("canEdit",editable);
            item.put("canEditNumber",editable && (admin || Boolean.TRUE.equals(item.get("bizNoFallback"))));
        };
    }

    public Map<String,Object> detail(UUID actor, UUID id) {
        var s=scope(actor,"projects:view");
        var item=rows.detail(id,false);
        if (!FormalRegion.visible(s,item)) throw DENIED.error();
        editAccess(actor).accept(item);
        identity.findPermissionScope(actor,"opportunities:view").ifPresent(scope ->
                item.put("linkedOpportunities",rows.mergeOpportunities(id).stream()
                        .filter(o -> scope.contains(o.provinceId(),o.cityId()))
                        .map(FormalMerge.ScopedOpportunity::opportunity).toList()));
        formatAmounts(item);
        item.put("linkedRevenueSummary", linkedRevenue(id));
        return item;
    }

    private void formatAmounts(Map<String,Object> item) {
        item.put("revenueTotal", ((java.math.BigDecimal)item.get("revenueTotal")).toPlainString());
        item.put("products", ProductAmounts.from((Products)item.get("products")));
        item.put("revenueProducts", ProductAmounts.from((Products)item.get("revenueProducts")));
    }

    private LinkedRevenueSummary linkedRevenue(UUID id) {
        var sources = revenueRows.findMergeRevenue(id,id);
        if (sources.isEmpty()) return new LinkedRevenueSummary(0, false, List.of(), List.of());
        var mappings = revenueRows.findEnabledDigitalMappings();
        var entries = new ArrayList<LinkedRevenueEntryItem>();
        var provinces = new LinkedHashSet<String>();
        boolean negative = false;
        for (var row : sources) {
            var platform = switch (FormalRevenueSyncCalculator.resolveProductBucket(
                    row.category(), row.productName(), mappings)) {
                case NET5G -> "5G工业专网";
                case GEWU -> FormalRevenueSyncCalculator.PLATFORM_GEWU;
                case BIG_DATA -> FormalRevenueSyncCalculator.PLATFORM_BIG_DATA;
                case WANGWU -> "万悟工业智能体平台";
            };
            if (row.attributionProvinceName() != null) provinces.add(row.attributionProvinceName());
            negative |= row.recognizedAmountYuan().signum() < 0;
            entries.add(new LinkedRevenueEntryItem(row.entryId(), row.feeMonth(), row.category(),
                    row.productName(), platform, row.attributionProvinceName(),
                    row.recognizedAmountYuan().toPlainString(), row.recognizedAt()));
        }
        return new LinkedRevenueSummary(entries.size(), negative, List.copyOf(provinces), entries);
    }

    public Map<String,Object> conflict(UUID actor, NumberCheck ref) {
        var s=scope(actor,"projects:view");
        RevenueReference.validateNumber(ref.refType(),ref.refNo());
        var number=new Ref(ref.refType(),ref.refNo());
        if (refs.isAlias(number)) throw ALIAS_LOCKED.error();
        refs.checkReservation(number,null);
        var id=rows.existing(ref.refType(),ref.refNo());
        if (id.isEmpty()) return Map.of();
        var item=rows.detail(id.get(),false);
        if (!FormalRegion.visible(s,item)) throw numbers.collision(actor,item);
        return Map.of("existing",detail(actor,id.get()));
    }

    private boolean direct(UUID actor) {
        return policies.isExempt(actor, FORMAL_PROJECT);
    }

    private boolean covers(ProjectDataScope s, Snapshot snap) {
        return snap==null || s.contains(snap.data().provinceId(),snap.data().cityId());
    }

    private boolean covers(ProjectDataScope s, Change c) {
        return covers(s,c.before()) && covers(s,c.after());
    }

    private void authorize(UUID actor, Change change, boolean pending,String kind) {
        boolean mergeAutoCreate = false;
        if (("CREATE".equals(kind) || "IMPORT".equals(kind)) && change.projectId()!=null) {
            var live = rows.detail(change.projectId(),true);
            if (!FormalRegion.visible(scope(actor,"projects:view"),live)) throw DENIED.error();
            mergeAutoCreate = isMergeableAutoCreated(live);
            if ("CREATE".equals(kind) && !mergeAutoCreate) throw CONFLICT.error();
        }
        var action=(change.projectId()==null || mergeAutoCreate) ? "projects:create" : "projects:edit";
        if ("DELETE".equals(kind)) action="projects:delete";
        if ("IMPORT".equals(kind)) {
            if (change.projectId()!=null && !mergeAutoCreate && !covers(scope(actor,"projects:edit"),change))
                throw DENIED.error();
            action="projects:import";
        }
        if (mergeAutoCreate) {
            if (!covers(scope(actor,action),change.after())) throw DENIED.error();
        } else if (!covers(scope(actor,action),change)) {
            throw DENIED.error();
        }
        if (!mergeAutoCreate && change.after()!=null && "OVERWRITE".equals(change.after().data().action())
                && !covers(scope(actor,"projects:create"),change)) throw DENIED.error();
        numbers.authorize(actor,change,kind);
        if (pending) require(actor,"approvals:view");
    }

    Snapshot before(Map<String,Object> row) {
        return before(json,row);
    }

    static Snapshot before(ObjectMapper json,Map<String,Object> row) {
        if (row==null) return null;
        var data=json.convertValue(row,FormalWrite.class);
        return new Snapshot(data.normalized(data.sourceProvince(),data.unifiedName(),data.contractName(),
                Boolean.TRUE.equals(row.get("nameLocked"))),(String)row.get("province"),(String)row.get("city"));
    }

    private String source(FormalWrite w) {
        w.products().checkedTotal(w.contractAmount());
        org.findOptionalCityLocation(w.provinceId(),w.cityId()).orElseThrow(INVALID::error);
        if (w.industryCode()!=null && !rows.industries().containsKey(w.industryCode())) throw INVALID.error();
        return rows.regions().province(w.sourceProvince()).orElseThrow(INVALID::error).name();
    }

    Snapshot proposal(FormalWrite w, Map<String,Object> row) {
        w=numbers.normalize(w,row);
        String source=source(w);
        var old=row==null ? Map.<String,Object>of() : row;
        boolean locked=Boolean.TRUE.equals(old.get("nameLocked"));
        String contract=w.contractName();
        if (contract==null || contract.isBlank()) contract=(String)old.get("contractName");

        String name=w.unifiedName();
        if (!w.confirmName()) {
            if (locked) name=(String)old.get("unifiedName");
            else if (isMergeableAutoCreated(old)) {
                for (Object candidate:new Object[]{contract,old.get("opportunityName"),w.unifiedName(),
                        old.get("revenueName"),old.get("unifiedName")}) {
                    if (candidate instanceof String text && !text.isBlank()) { name=text; break; }
                }
            } else {
                for (Object candidate:new Object[]{old.get("reportName"),contract,
                        old.get("opportunityName"),old.get("revenueName"),old.get("unifiedName")}) {
                    if (candidate instanceof String text && !text.isBlank()) { name=text; break; }
                }
            }
        }
        return new Snapshot(w.normalized(source,name,contract,locked || w.confirmName()),
                org.findProvinceNames(List.of(w.provinceId())).get(w.provinceId()),
                w.cityId()==null ? null : org.findCityNames(List.of(w.cityId())).get(w.cityId()));
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result rename(UUID actor, UUID id, Rename name) {
        var ref=Ref.of(rows.detail(id,false));
        refs.lock(List.of(ref));
        var row=target(actor,id,name.version());
        if (!ref.equals(Ref.of(row))) throw CONFLICT.error();
        var prior=before(row);
        var old=prior.data();
        var renamed=old.normalized(old.sourceProvince(),name.unifiedName(),old.contractName(),true);
        // 自动建项可能无签约额。锁名只改变名称和锁标记，保留原始计收来源及空签约额。
        if (old.products()==null && Boolean.TRUE.equals(row.get("autoCreated"))) {
            var after=new Snapshot(renamed,prior.province(),prior.city());
            return submitAll(actor,"EDIT",List.of(new Change(id,name.version(),prior,after)),0);
        }
        return submit(actor,id,row,renamed);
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
        RevenueReference.validateNumber(w.refType(),w.refNo());
        var incoming = new Ref(w.refType(),w.refNo());
        if (id==null) require(actor,"projects:create");
        else require(actor,"projects:edit");
        numbers.lockNumbers(actor,id==null ? List.of(incoming) : List.of(incoming,Ref.of(rows.detail(id,false))));
        refs.rejectAlias(incoming);
        refs.checkReservation(incoming,null);
        if (id!=null) {
            if (w.version()==null) throw INVALID.error();
            var locked=target(actor,id,w.version());
            if (w.bizNoFallback()!=null && !w.bizNoFallback().equals(locked.get("bizNoFallback"))
                    && rows.existing("CONTRACT",w.refNo()).filter(id::equals).isPresent()) throw INVALID.error();
            return submit(actor,id,locked,w);
        }
        if ("SKIP".equals(w.action())) return new Result("SKIPPED",null,null,0,1);
        if ("OVERWRITE".equals(w.action()) && w.existing()!=null) {
            var key=w.existing();
            var row=target(actor,key.id(),key.version());
            if (!rows.existing(w.refType(),w.refNo()).filter(key.id()::equals).isPresent()) throw CONFLICT.error();
            return submit(actor,key.id(),row,w);
        }
        if (!"CREATE".equals(w.action()) || w.existing()!=null) throw INVALID.error();
        var existingId = rows.existing(w.refType(), w.refNo());
        if (existingId.isPresent()) {
            var existingRow = rows.detail(existingId.get(), true);
            if (isMergeableAutoCreated(existingRow)) {
                if (!FormalRegion.visible(scope(actor,"projects:view"),existingRow)) throw numbers.collision(actor,existingRow);
                if (Boolean.TRUE.equals(existingRow.get("pendingApproval"))) throw CONFLICT.error();
                var change = new Change(existingId.get(), (Long) existingRow.get("version"),
                        before(existingRow), proposal(w, existingRow));
                return submitAll(actor, "CREATE", List.of(change), 0);
            }
        }
        return submit(actor,null,null,w);
    }

    private Result submit(UUID actor, UUID id, Map<String,Object> row, FormalWrite write) {
        var change=new Change(id,row==null ? null : (Long)row.get("version"),before(row),proposal(write,row));
        return submitAll(actor,id==null?"CREATE":"EDIT",List.of(change),0);
    }

    Result submitAll(UUID actor,String kind,List<Change> changes,int skipped) {
        return submitAll(actor, kind, changes, skipped, null);
    }

    Result submitAll(UUID actor,String kind,List<Change> changes,int skipped,UUID importBatch) {
        if (changes.isEmpty()) {
            if (importBatch != null) audit.record(actor, "FORMAL_PROJECT", importBatch, "BATCH_IMPORT",
                    commandDetails(importBatch, kind, changes, skipped, actor));
            return new Result("SKIPPED",null,null,0,skipped);
        }
        boolean bypass=direct(actor);
        boolean batch=kind.equals("IMPORT") || kind.equals("DELETE");
        for (var change:changes) {
            authorize(actor,change,!bypass,kind);
            numbers.checkNumber(actor,change,null);
        }
        try {
            String policyJson=bypass ? null : policies.toJson(policies.resolvePolicySnapshot(actor,FORMAL_PROJECT));
            var ticket=approvals.reserve(actor,kind,changes,bypass,null,policyJson);
            UUID id=batch?null:changes.getFirst().projectId();
            for (var change:changes) {
                if (bypass) {
                    var applied=apply(actor,change,!batch);
                    if (!batch) id=applied;
                }
            }
            UUID command = importBatch == null ? ticket : importBatch;
            if (!bypass || batch)
                audit.record(actor,bypass ? "FORMAL_PROJECT" : "FORMAL_APPROVAL",bypass ? command : ticket,
                        bypass ? "BATCH_" + kind : "SUBMIT", commandDetails(command,kind,changes,skipped,actor));
            if (!bypass) return new Result("PENDING",id,ticket,0,skipped);
            approvals.finish(actor,ticket,null);
            return new Result("APPLIED",id,null,changes.size(),skipped);
        } catch (DuplicateKeyException | PessimisticLockingFailureException ex) { throw CONFLICT.error(); }
    }

    private Map<String,Object> commandDetails(UUID batch, String kind, List<Change> changes, int skipped, UUID applicant) {
        return Map.of("batchId", batch, "kind", kind, "count", changes.size(), "skipped", skipped,
                "applicant", applicant, "records", changes.stream().limit(10)
                        .map(c -> (c.after() == null ? c.before() : c.after()).data().refNo()).toList());
    }

    private UUID apply(UUID actor, Change c, boolean standalone) {
        var id=rows.apply(actor,c);
        if (standalone) audit.record(actor,"FORMAL_PROJECT",id,c.after()==null ? "DELETE" : c.projectId()==null ? "CREATE" : "EDIT",Map.of("change",c));
        if (c.after() != null) {
            var d = c.after().data();
            if (c.before()!=null && !c.before().data().refNo().equals(d.refNo()))
                refs.remember(id,c.before().data().refNo());
            revenueSync.syncLinked(actor, d.refType(), d.refNo());
        }
        return id;
    }

    private boolean canReview(UUID actor,ApprovalPolicyService.Reviewer reviewer, Ticket ticket) {
        if ("MERGE".equals(ticket.type())) {
            var scope=identity.findPermissionScope(actor,"approvals:view");
            if (scope.isEmpty() || !ticket.changes().stream().allMatch(c->covers(scope.get(),c))) return false;
        }
        var snapshot=policies.fromJson(ticket.policyJson());
        return ticket.changes().stream().flatMap(c -> java.util.stream.Stream.of(c.before(),c.after()))
                .filter(Objects::nonNull).map(Snapshot::data)
                .allMatch(d -> reviewer.canApprove(snapshot,
                        d.provinceId(),d.cityId(),ticket.applicantId()));
    }

    public PageResponse<Approval> tickets(UUID actor,String view,int page,int size) {
        return tickets(actor,view,null,page,size);
    }

    public PageResponse<Approval> tickets(UUID actor,String view,String type,int page,int size) {
        require(actor,"approvals:view");
        var reviewer=policies.reviewer(actor,FORMAL_PROJECT);
        var editScope=identity.findPermissionScope(actor,"projects.merges:edit");
        var reviewScope=identity.findPermissionScope(actor,"approvals:view");
        var tickets=approvals.page(actor,view,type,row -> {
            if ("submitted".equals(view)) {
                return !"MERGE".equals(row.kind()) || editScope.filter(scope ->
                        scope.contains(row.beforeProvince(),row.beforeCity())).isPresent();
            }
            if ("MERGE".equals(row.kind()) && reviewScope.filter(scope ->
                    scope.contains(row.beforeProvince(),row.beforeCity())).isEmpty()) return false;
            var snapshot=policies.fromJson(row.policyJson());
            return (!row.hasBefore() || reviewer.canApprove(snapshot,
                    row.beforeProvince(),row.beforeCity(),row.applicant()))
                && (!row.hasAfter() || reviewer.canApprove(snapshot,
                    row.afterProvince(),row.afterCity(),row.applicant()));
        },page,size);
        var result=tickets.items().stream().map(t->summary(actor,t,canReview(actor,reviewer,t),false)).toList();
        return new PageResponse<>(result,page,size,tickets.totalElements(),tickets.totalPages());
    }

    public Approval approval(UUID actor,UUID id) {
        require(actor,"approvals:view");
        var t=approvals.ticket(id,false);
        boolean allowed=canReview(actor,policies.reviewer(actor,FORMAL_PROJECT),t);
        if (!allowed) {
            if (!actor.equals(t.applicantId())) throw DENIED.error();
            if ("MERGE".equals(t.type())) {
                var edit=scope(actor,"projects.merges:edit");
                if (!t.changes().stream().allMatch(change -> covers(edit,change))) throw DENIED.error();
            }
        }
        return summary(actor,t,allowed,true);
    }

    private Approval summary(UUID actor,Ticket t,boolean allowed,boolean detail) {
        return "MERGE".equals(t.type()) ? merge.summary(actor,t,allowed,detail) : FormalDiff.summary(t,allowed,detail);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void withdraw(UUID actor, UUID id) {
        require(actor,"approvals:view");
        var ticket = approvals.ticket(id,true);
        if (!actor.equals(ticket.applicantId())) throw DENIED.error();
        if (!"PENDING".equals(ticket.status())) throw CONFLICT.error();
        if ("MERGE".equals(ticket.type())) {
            var edit = scope(actor,"projects.merges:edit");
            if (!ticket.changes().stream().allMatch(change -> covers(edit,change))) throw DENIED.error();
        }
        approvals.withdraw(id,ticket.version());
        audit.record(actor,"FORMAL_APPROVAL",id,"WITHDRAWN",
                commandDetails(id,ticket.type(),ticket.changes(),0,ticket.applicantId()));
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result decide(UUID actor,UUID id,Decision decision) {
        try { return decideLocked(actor,id,decision); }
        catch (DuplicateKeyException | PessimisticLockingFailureException ex) { throw CONFLICT.error(); }
    }

    private Result decideLocked(UUID actor,UUID id,Decision decision) {
        require(actor,"approvals:view");
        var t=approvals.ticket(id,true);
        if (!canReview(actor,policies.reviewer(actor,FORMAL_PROJECT),t)) throw DENIED.error();
        if (!"PENDING".equals(t.status()) || !Objects.equals(t.version(),decision.version())) throw CONFLICT.error();
        if ("MERGE".equals(t.type())) return merge.decide(actor,t,decision);
        boolean approve="APPROVED".equals(decision.decision());
        UUID project=null;
        if (approve) {
            var changes=t.changes().stream().sorted(Comparator.comparing(Change::projectId,
                    Comparator.nullsLast(Comparator.naturalOrder()))).toList();
            refs.lock(changes.stream().flatMap(c -> java.util.stream.Stream.of(c.before(),c.after()))
                    .filter(Objects::nonNull).map(s -> new Ref(s.data().refType(),s.data().refNo())).toList());
            for (var c:changes) {
                c=numbers.replay(c);
                authorize(t.applicantId(),c,true,t.type());
                if (c.after()!=null && c.after().data().products()!=null) source(c.after().data());
                numbers.checkNumber(actor,c,id);
                project=apply(actor,c,false);
            }
        }
        if ("IMPORT".equals(t.type()) || "DELETE".equals(t.type())) project=null;
        approvals.finish(actor,id,decision);
        audit.record(actor,"FORMAL_APPROVAL",id,decision.decision(),commandDetails(id,t.type(),t.changes(),0,t.applicantId()));
        return new Result(approve ? "APPLIED" : "REJECTED",project,id,approve ? t.changes().size() : 0,0);
    }
}
