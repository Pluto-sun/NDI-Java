package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalRegion;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.dto.Decision;
import com.pluto.ndi.formal.mapper.FormalApprovalMapper;
import com.pluto.ndi.formal.dto.FormalMerge.*;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.formal.mapper.FormalMapper;
import com.pluto.ndi.formal.mapper.FormalMergeMapper;
import com.pluto.ndi.formal.mapper.FormalReferenceMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import org.springframework.transaction.annotation.Isolation;
import com.pluto.ndi.formal.mapper.FormalRevenueSyncMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.pluto.ndi.identity.dto.ApprovalOperationType.FORMAL_PROJECT;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@Transactional(readOnly = true)
public class FormalMergeService {
    private final ApprovalPolicyService policies;
    private final FormalApprovalMapper approvals;
    private final ObjectMapper json;
    private final FormalMapper projects;
    private final FormalRevenueSyncMapper revenues;
    private final IdentityDirectory identity;
    private final FormalRevenueVisibility visibility;

    private final FormalMergeMapper merges;
    private final FormalReferenceMapper refs;
    private final AuditWriter audit;

    public FormalMergeService(FormalMapper projects, FormalRevenueSyncMapper revenues,
                              IdentityDirectory identity, FormalRevenueVisibility visibility,
                              FormalMergeMapper merges, FormalReferenceMapper refs, AuditWriter audit,
                              FormalApprovalMapper approvals, ObjectMapper json, ApprovalPolicyService policies) {
        this.policies = policies;
        this.approvals = approvals;
        this.json = json;
        this.merges = merges;
        this.refs = refs;
        this.audit = audit;
        this.projects = projects;
        this.revenues = revenues;
        this.identity = identity;
        this.visibility = visibility;
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Submitted submit(UUID actor, Submit request) {
        identity.findPermissionScope(actor,"projects.merges:edit").orElseThrow(DENIED::error);
        var sources=sources(request);
        try {
            var locked = lock(request,null);
            var policy=policies.formalMergePolicy(actor,locked.values().stream()
                    .map(row->new ApprovalPolicyService.MergeLocation((UUID)row.get("provinceId"),(UUID)row.get("cityId")))
                    .toList());
            boolean direct=policy.isEmpty();
            authorize(actor,locked,!direct);
            if (direct) return apply(actor,null,null,request,locked);

            var pair = new Pair(request.targetId(),null,sources,request.adoptSourceName());
            var payload = new Payload(request,approvals.revision(pair.targetId()),approvals.revision(sources.getFirst()),
                    preview(actor,pair,locked,true),sources.stream().flatMap(id->projects.mergeOpportunities(id).stream()).toList(),
                    revisions(locked),merges.ownership(locked.keySet()),aliases(locked));
            var changes = members(request).stream().map(locked::get).map(row -> new Change((UUID)row.get("id"),
                    (Long)row.get("version"),FormalService.before(json,row),null)).toList();
            UUID id = approvals.reserve(actor,"MERGE",changes,false,payload,
                    policies.toJson(policy.orElseThrow()));
            audit.record(actor,"FORMAL_APPROVAL",id,"SUBMIT",details(request,actor,id));
            return new Submitted("PENDING",null,id);
        } catch (org.springframework.dao.DuplicateKeyException | org.springframework.dao.PessimisticLockingFailureException ex) {
            throw CONFLICT.error();
        }
    }

    private static List<UUID> sources(Submit request) {
        return FormalMergeRules.selection(request.targetId(),request.sourceId(),request.sourceIds(),request.adoptSourceName());
    }

    private static List<UUID> members(Submit request) {
        var ids=new ArrayList<UUID>();
        ids.add(request.targetId());
        ids.addAll(sources(request));
        return ids;
    }

    private Map<UUID,Long> revisions(Map<UUID,Map<String,Object>> locked) {
        return locked.keySet().stream().collect(Collectors.toMap(id->id,approvals::revision));
    }

    private List<Alias> aliases(Map<UUID,Map<String,Object>> locked) {
        return locked.keySet().stream().flatMap(id->merges.aliases(id).stream()).toList();
    }

    private Map<UUID,Map<String,Object>> lock(Submit request, UUID approval) {
        var ids = members(request).stream().sorted().toList();
        var numbers = ids.stream().map(id -> Ref.of(projects.detail(id,false))).toList();
        refs.lock(numbers);
        var locked = new LinkedHashMap<UUID,Map<String,Object>>();
        for (UUID id : ids) {
            var row = projects.detail(id,true);
            var ref = Ref.of(row);
            if (approval == null) {
                if (refs.occupied(ref) || Boolean.TRUE.equals(row.get("pendingApproval"))) throw CONFLICT.error();
            } else {
                if (refs.isAlias(ref) || !approvals.owns(approval,id)) throw CONFLICT.error();
                row.put("pendingApproval",false);
            }
            locked.put(id,row);
        }
        if (!numbers.equals(ids.stream().map(id -> Ref.of(locked.get(id))).toList())) throw CONFLICT.error();
        return locked;
    }

    private void checkScope(UUID actor,String key,Collection<Map<String,Object>> rows) {
        var scope = identity.findPermissionScope(actor,key).orElseThrow(DENIED::error);
        for (var row : rows)
            if (!scope.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"))) throw DENIED.error();
    }

    private void authorize(UUID actor,Map<UUID,Map<String,Object>> locked,boolean pending) {
        checkScope(actor,"projects.merges:edit",locked.values());
        if (pending) {
            if (!identity.hasPermission(actor,"approvals:view")) throw DENIED.error();
        }
        for (var id : locked.keySet()) {
            var links = projects.mergeOpportunities(id,true);
            if (!links.isEmpty()) {
                var scope = identity.findPermissionScope(actor,"opportunities:view").orElseThrow(DENIED::error);
                if (links.stream().anyMatch(o -> !scope.contains(o.provinceId(),o.cityId()))) throw DENIED.error();
            }
        }
    }

    private Map<String,Object> details(Submit request,UUID actor,UUID approval) {
        var details = new LinkedHashMap<String,Object>();
        details.put("kind","MERGE");
        details.put("targetId",request.targetId());
        details.put("sourceIds",sources(request));
        details.put("count",sources(request).size());
        details.put("reason",request.mergeReason());
        details.put("applicant",actor);
        if (approval!=null) {
            details.put("approvalId",approval);
            details.put("batchId",approval);
        }
        return details;
    }

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    Result decide(UUID actor,Ticket ticket,Decision decision) {
        var payload = ticket.merge();
        var request = payload.request();
        var locked = lock(request,ticket.id());
        checkScope(actor,"approvals:view",locked.values());
        var snapshot = policies.fromJson(ticket.policyJson());
        var reviewer=policies.reviewer(actor,FORMAL_PROJECT);
        for (var row : locked.values()) {
            if (!reviewer.canApprove(snapshot,(UUID)row.get("provinceId"),
                    (UUID)row.get("cityId"),ticket.applicantId())) throw DENIED.error();
        }
        var summary = details(request, ticket.applicantId(), ticket.id());
        boolean approve = "APPROVED".equals(decision.decision());
        if (approve) {
            authorize(ticket.applicantId(),locked,true);
            if (payload.revisions()==null) {
                FormalMergeRules.checkRevisions(payload.targetRevision(),payload.sourceRevision(),
                        approvals.revision(request.targetId()),approvals.revision(request.sourceId()));
            } else if (!payload.revisions().equals(revisions(locked))
                    || !payload.ownership().equals(merges.ownership(locked.keySet()))
                    || !payload.aliases().equals(aliases(locked))) throw CONFLICT.error();
            var applied = apply(ticket.applicantId(),actor,ticket.id(),request,locked);
            summary.put("mergeNo", applied.mergeNo());
        }
        approvals.finish(actor,ticket.id(),decision);
        audit.record(actor,"FORMAL_APPROVAL",ticket.id(),decision.decision(),summary);
        return new Result(approve ? "APPLIED":"REJECTED",approve ? request.targetId():null,ticket.id(),approve ? 1:0,0);
    }

    Approval summary(UUID actor,Ticket ticket,boolean reviewer,boolean detail) {
        var payload = ticket.merge();
        var frozen = payload.preview();
        var target = ticket.changes().getFirst().before();
        Preview preview = null;
        if (detail) {
            var scope = identity.findPermissionScope(actor,"opportunities:view");
            var links = payload.links().stream().filter(o -> scope.isPresent()
                    && scope.get().contains(o.provinceId(),o.cityId())).map(ScopedOpportunity::opportunity).toList();
            var visible = visibility.readableEntryIds(actor,frozen.recalculatedRevenues().stream()
                    .map(Entry::entryId).collect(Collectors.toSet()));
            preview = new Preview(frozen.target(),frozen.sources(),frozen.blockingErrors(),frozen.warnings(),
                    frozen.canAdoptSourceName(),frozen.mergedPreview(),links,
                    frozen.recalculatedRevenues().stream().filter(e -> visible.contains(e.entryId())).toList());
        }
        return new Approval(ticket.id(),ticket.version(),ticket.type(),target.data().unifiedName(),
                frozen.sources().stream().map(r->r.get("refNo").toString()).collect(Collectors.joining("、"))+" → "+target.data().refNo(),target.province(),ticket.applicant(),
                ticket.submittedAt(),ticket.status(),payload.request().mergeReason(),frozen.sources().size()>1,List.of(),List.of(),
                reviewer && "PENDING".equals(ticket.status()),payload.request().mergeReason(),preview);
    }

    private Map<String,Object> combine(Map<String,Object> target,List<Map<String,Object>> sources,boolean adopt) {
        var merged=target;
        for (var source:sources) merged=FormalMergeRules.combine(merged,source,adopt);
        if (target.get("contractAmount")==null && merged.get("contractAmount")!=null)
            merged.put("contractAmountRule","INHERIT_SOURCE");
        return merged;
    }

    private Submitted apply(UUID actor, UUID reviewer, UUID approval, Submit request,
                            Map<UUID,Map<String,Object>> locked) {
        var from=sources(request);
        var merged=combine(locked.get(request.targetId()),from.stream().map(locked::get).toList(),request.adoptSourceName());
        UUID id = UUID.randomUUID();
        String number = "M-" + id;
        UUID to = request.targetId();
        var rows = revenues.findMergeRevenue(locked.keySet());
        var sync = FormalMergeRules.recalculate(merged,rows.stream().map(FormalRevenueSyncService::toRevenueItem).toList(),
                revenues.findEnabledDigitalMappings());
        var entries = rows.stream().map(r -> new SnapshotEntry(entry(r),r.syncRefType(),r.syncRefNo(),
                r.productName(),r.projectName(),r.recognizedAt(),r.effectiveAt())).toList();
        var before = merges.image(to,from,entries);
        var details = details(request,actor,approval);
        details.put("mergeNo",number);
        details.put("batchId",id);
        details.put("entryIds",rows.stream().map(RevenueSyncSourceRow::entryId).toList());
        merges.apply(id,number,actor,reviewer,approval,request.mergeReason(),from,merged);
        if (revenues.updateSyncedFields(to,reviewer==null?actor:reviewer,(String)merged.get("unifiedName"),
                (String)merged.get("revenueName"),(UUID)merged.get("provinceId"),(String)merged.get("sourceProvince"),(String)merged.get("sourceOrg"),
                sync.revenueTotal(),sync.revenueNet5g(),sync.revenueGewu(),sync.revenueBigData(),sync.revenueWangwu(),
                sync.revenueStatus(),merges.encode(sync.revenueYears()),AttributionBaseline.conflict(revenues,to,(UUID)merged.get("provinceId"),rows,
                        sync.attributionConflict(),true),sync.effectiveEntryCount())!=1)
            throw CONFLICT.error();
        merges.snapshot(id,before,merges.image(to,from,entries));
        if (approval == null) audit.record(actor,"FORMAL_PROJECT_MERGE",id,"APPLY",details);
        return new Submitted("APPLIED",number,null);
    }

    static Entry entry(RevenueSyncSourceRow r) {
        return new Entry(r.entryId(),r.feeMonth(),r.category(),r.contractNo(),r.bizNo(),
                r.attributionProvinceId(),r.attributionProvinceName(),r.recognizedAmountYuan().toPlainString());
    }

    public Preview preview(UUID actor, Pair pair) {
        var scope = identity.findPermissionScope(actor, "projects.merges:view").orElseThrow(DENIED::error);
        var ids=FormalMergeRules.selection(pair.targetId(),pair.sourceId(),pair.sourceIds(),pair.adoptSourceName());
        var rows=new LinkedHashMap<UUID,Map<String,Object>>();
        rows.put(pair.targetId(),projects.detail(pair.targetId(),false));
        for (var id:ids) rows.put(id,projects.detail(id,false));
        for (var row : rows.values()) {
            if (!FormalRegion.visible(scope,row)) throw DENIED.error();
            if (refs.occupied(Ref.of(row))) throw CONFLICT.error();
        }
        return preview(actor,pair,rows,false);
    }

    private Map<String,Object> sourceSummary(Map<String,Object> source) {
        var result=snapshot(source);
        result.put("aliases",merges.aliases((UUID)source.get("id")).stream()
                .map(a->Map.of("refNo",a.refNo(),"targetId",a.targetId())).toList());
        return result;
    }

    private Preview preview(UUID actor,Pair pair,Map<UUID,Map<String,Object>> projectsById,boolean freeze) {
        var target=projectsById.get(pair.targetId());
        var ids=FormalMergeRules.selection(pair.targetId(),pair.sourceId(),pair.sourceIds(),pair.adoptSourceName());
        var sources=ids.stream().map(projectsById::get).toList();
        var source=sources.getFirst();
        var merged=combine(target,sources,pair.adoptSourceName());
        var rows = revenues.findMergeRevenue(projectsById.keySet());
        var sync = FormalMergeRules.recalculate(merged, rows.stream()
                .map(FormalRevenueSyncService::toRevenueItem).toList(), revenues.findEnabledDigitalMappings());
        merged.put("revenueTotal", sync.revenueTotal());
        merged.put("revenueProducts", new Products(sync.revenueNet5g(), sync.revenueGewu(),
                sync.revenueBigData(), sync.revenueWangwu()));
        merged.put("revenueYears", sync.revenueYears());
        merged.put("revenueEntryCount", sync.effectiveEntryCount());
        merged.put("revenueStatus", sync.revenueStatus());
        boolean conflict = AttributionBaseline.conflict(revenues,pair.targetId(),(UUID)merged.get("provinceId"),
                rows,sync.attributionConflict(),false);
        merged.put("attributionConflict", conflict);
        if (ids.size()==1) merged.put("aliasRoute", new AliasRoute((String)source.get("refType"), (String)source.get("refNo"), pair.targetId()));

        var warnings = new ArrayList<String>();
        if (projectsById.values().stream().filter(r->r.get("contractAmount")!=null).count()>1)
            warnings.add(ids.size()==1 ? "双方均有签约额，仅保留主项目签约额及四类产品金额，不相加。"
                    : "多个项目有签约额，优先保留主项目金额，主项目无金额时沿用排序首个有金额的源项目，不相加。");
        if (conflict) warnings.add("计收明细涉及多个省分，请核对归属。");
        return new Preview(snapshot(target), sources.stream().map(this::sourceSummary).toList(), List.of(), warnings,
                ids.size()==1 && FormalMergeRules.canAdopt(target, source), snapshot(merged),
                ids.stream().flatMap(id->opportunities(actor,id).stream()).toList(), freeze ? rows.stream().map(FormalMergeService::entry).toList()
                        : entries(actor, rows));
    }

    private List<Opportunity> opportunities(UUID actor, UUID source) {
        return identity.findPermissionScope(actor, "opportunities:view")
                .map(scope -> projects.mergeOpportunities(source).stream()
                        .filter(o -> scope.contains(o.provinceId(), o.cityId()))
                        .map(ScopedOpportunity::opportunity).toList()).orElse(List.of());
    }

    private List<Entry> entries(UUID actor, List<RevenueSyncSourceRow> rows) {
        var visible = visibility.readableEntryIds(actor, rows.stream()
                .map(RevenueSyncSourceRow::entryId).collect(Collectors.toSet()));
        return rows.stream().filter(r -> visible.contains(r.entryId()))
                .map(FormalMergeService::entry)
                .toList();
    }

    static Map<String,Object> snapshot(Map<String,Object> row) {
        var out = new LinkedHashMap<String,Object>();
        for (var field : List.of("id", "refType", "refNo", "bizNoFallback", "unifiedName", "nameLocked", "autoCreated",
                "opportunityName", "contractName", "revenueName", "reportName", "provinceId", "province",
                "cityId", "city", "benchmark", "revenueYears", "revenueEntryCount", "revenueStatus",
                "attributionConflict", "contractAmountRule", "aliasRoute")) {
            if (row.get(field) != null) out.put(field, row.get(field));
        }
        if (row.get("contractAmount") instanceof BigDecimal amount) {
            out.put("contractAmount", amount.toPlainString());
            out.put("products", ProductAmounts.from((Products)row.get("products")));
        }
        out.put("revenueTotal", ((BigDecimal)row.get("revenueTotal")).toPlainString());
        out.put("revenueProducts", ProductAmounts.from((Products)row.get("revenueProducts")));
        return out;
    }
}
