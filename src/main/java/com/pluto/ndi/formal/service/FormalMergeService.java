package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.databind.ObjectMapper;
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
        identity.findPermissionScope(actor,"projects:edit").orElseThrow(DENIED::error);
        if (request.targetId().equals(request.sourceId())) throw INVALID.error();
        try {
            var locked = lock(request,null);
            var target = locked.get(request.targetId());
            var source = locked.get(request.sourceId());
            boolean direct = policies.isExempt(actor,FORMAL_PROJECT);
            authorize(actor,locked,!direct);
            if (direct) return apply(actor,null,null,request,target,source);

            var pair = new Pair(request.targetId(),request.sourceId(),request.adoptSourceName());
            var payload = new Payload(request,approvals.revision(pair.targetId()),approvals.revision(pair.sourceId()),
                    preview(actor,pair,target,source,true),projects.mergeOpportunities(pair.sourceId()));
            var changes = List.of(target,source).stream().map(row -> new Change((UUID)row.get("id"),
                    (Long)row.get("version"),FormalService.before(json,row),null)).toList();
            UUID id = approvals.reserve(actor,"MERGE",changes,false,payload,
                    policies.toJson(policies.resolvePolicySnapshot(actor,FORMAL_PROJECT)));
            audit.record(actor,"FORMAL_APPROVAL",id,"SUBMIT",details(request,actor,id));
            return new Submitted("PENDING",null,id);
        } catch (org.springframework.dao.DuplicateKeyException | org.springframework.dao.PessimisticLockingFailureException ex) {
            throw CONFLICT.error();
        }
    }

    private Map<UUID,Map<String,Object>> lock(Submit request, UUID approval) {
        var ids = List.of(request.targetId(),request.sourceId()).stream().sorted().toList();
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
        checkScope(actor,"projects:edit",locked.values());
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
        details.put("sourceId",request.sourceId());
        details.put("reason",request.mergeReason());
        details.put("applicant",actor);
        if (approval!=null) details.put("approvalId",approval);
        return details;
    }

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    Result decide(UUID actor,Ticket ticket,Decision decision) {
        var payload = ticket.merge();
        var request = payload.request();
        var locked = lock(request,ticket.id());
        if (!identity.hasPermission(actor,"approvals:view")) throw DENIED.error();
        var snapshot = policies.fromJson(ticket.policyJson());
        for (var row : locked.values()) {
            if (!policies.canApprove(actor,FORMAL_PROJECT,snapshot,(UUID)row.get("provinceId"),
                    (UUID)row.get("cityId"),ticket.applicantId())) throw DENIED.error();
        }
        boolean approve = "APPROVED".equals(decision.decision());
        if (approve) {
            authorize(ticket.applicantId(),locked,true);
            FormalMergeRules.checkRevisions(payload.targetRevision(),payload.sourceRevision(),
                    approvals.revision(request.targetId()),approvals.revision(request.sourceId()));
            apply(ticket.applicantId(),actor,ticket.id(),request,locked.get(request.targetId()),locked.get(request.sourceId()));
        }
        approvals.finish(actor,ticket.id(),decision);
        audit.record(actor,"FORMAL_APPROVAL",ticket.id(),decision.decision(),
                details(request,ticket.applicantId(),ticket.id()));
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
            preview = new Preview(frozen.target(),frozen.source(),frozen.blockingErrors(),frozen.warnings(),
                    frozen.canAdoptSourceName(),frozen.mergedPreview(),links,
                    frozen.recalculatedRevenues().stream().filter(e -> visible.contains(e.entryId())).toList());
        }
        return new Approval(ticket.id(),ticket.version(),ticket.type(),target.data().unifiedName(),
                frozen.source().get("refNo")+" → "+target.data().refNo(),target.province(),ticket.applicant(),
                ticket.submittedAt(),ticket.status(),payload.request().mergeReason(),false,List.of(),List.of(),
                reviewer && "PENDING".equals(ticket.status()),payload.request().mergeReason(),preview);
    }

    Submitted apply(UUID actor, UUID reviewer, UUID approval, Submit request,
                    Map<String,Object> target, Map<String,Object> source) {
        var merged = FormalMergeRules.combine(target,source,request.adoptSourceName());
        UUID id = UUID.randomUUID();
        String number = "M-" + id;
        UUID to = request.targetId(), from = request.sourceId();
        var rows = revenues.findMergeRevenue(to,from);
        var sync = FormalMergeRules.recalculate(merged,rows.stream().map(FormalRevenueSyncService::toRevenueItem).toList(),
                revenues.findEnabledDigitalMappings());
        var entries = rows.stream().map(r -> new SnapshotEntry(entry(r),r.syncRefType(),r.syncRefNo(),
                r.productName(),r.projectName(),r.recognizedAt(),r.effectiveAt())).toList();
        var before = merges.image(to,from,entries);
        var details = details(request,actor,approval);
        details.put("mergeNo",number);
        details.put("entryIds",rows.stream().map(RevenueSyncSourceRow::entryId).toList());
        if (approval==null) audit.record(actor,"FORMAL_PROJECT_MERGE",id,"SUBMIT",details);
        merges.apply(id,number,actor,reviewer,approval,request.mergeReason(),from,merged);
        if (revenues.updateSyncedFields(to,reviewer==null?actor:reviewer,(String)merged.get("unifiedName"),
                (String)merged.get("revenueName"),(UUID)merged.get("provinceId"),(String)merged.get("sourceProvince"),
                sync.revenueTotal(),sync.revenueNet5g(),sync.revenueGewu(),sync.revenueBigData(),sync.revenueWangwu(),
                sync.revenueStatus(),merges.encode(sync.revenueYears()),AttributionBaseline.conflict(revenues,to,(UUID)merged.get("provinceId"),rows,
                        sync.attributionConflict(),true),sync.effectiveEntryCount())!=1)
            throw CONFLICT.error();
        merges.snapshot(id,before,merges.image(to,from,entries));
        audit.record(reviewer==null?actor:reviewer,"FORMAL_PROJECT_MERGE",id,"APPLY",details);
        return new Submitted("APPLIED",number,null);
    }

    static Entry entry(RevenueSyncSourceRow r) {
        return new Entry(r.entryId(),r.feeMonth(),r.category(),r.contractNo(),r.bizNo(),
                r.attributionProvinceId(),r.attributionProvinceName(),r.recognizedAmountYuan().toPlainString());
    }

    public Preview preview(UUID actor, Pair pair) {
        var edit = identity.findPermissionScope(actor, "projects:edit").orElseThrow(DENIED::error);
        if (pair.targetId().equals(pair.sourceId())) throw INVALID.error();
        var target = projects.detail(pair.targetId(), false);
        var source = projects.detail(pair.sourceId(), false);
        for (var row : List.of(target, source)) {
            if (!edit.contains((UUID)row.get("provinceId"), (UUID)row.get("cityId"))) throw DENIED.error();
        }
        return preview(actor,pair,target,source,false);
    }

    private Preview preview(UUID actor,Pair pair,Map<String,Object> target,Map<String,Object> source,boolean freeze) {
        var merged = FormalMergeRules.combine(target, source, pair.adoptSourceName());
        var rows = revenues.findMergeRevenue(pair.targetId(), pair.sourceId());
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
        merged.put("aliasRoute", new AliasRoute((String)source.get("refType"), (String)source.get("refNo"), pair.targetId()));

        var warnings = new ArrayList<String>();
        if (source.get("contractAmount") != null && target.get("contractAmount") != null)
            warnings.add("双方均有签约额，仅保留主项目签约额及四类产品金额，不相加。");
        if (conflict) warnings.add("计收明细涉及多个省分，请核对归属。");
        return new Preview(snapshot(target), snapshot(source), List.of(), warnings,
                FormalMergeRules.canAdopt(target, source), snapshot(merged),
                opportunities(actor, pair.sourceId()), freeze ? rows.stream().map(FormalMergeService::entry).toList()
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
        for (var field : List.of("id", "refType", "refNo", "unifiedName", "nameLocked", "autoCreated",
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
