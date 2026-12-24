package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.FormalData.ProductAmounts;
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
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@Transactional(readOnly = true)
public class FormalMergeService {
    private final FormalMapper projects;
    private final FormalRevenueSyncMapper revenues;
    private final IdentityDirectory identity;
    private final FormalRevenueVisibility visibility;

    private final FormalMergeMapper merges;
    private final FormalReferenceMapper refs;
    private final AuditWriter audit;

    public FormalMergeService(FormalMapper projects, FormalRevenueSyncMapper revenues,
                              IdentityDirectory identity, FormalRevenueVisibility visibility,
                              FormalMergeMapper merges, FormalReferenceMapper refs, AuditWriter audit) {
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
        if (request.targetId().equals(request.sourceId())) throw INVALID.error();
        try {
            var ids = List.of(request.targetId(),request.sourceId()).stream().sorted().toList();
            var numbers = ids.stream().map(id -> Ref.of(projects.detail(id,false))).toList();
            refs.lock(numbers);
            var locked = new HashMap<UUID,Map<String,Object>>();
            for (UUID id : ids) locked.put(id,projects.detail(id,true));
            if (!numbers.equals(ids.stream().map(id -> Ref.of(locked.get(id))).toList())
                    || numbers.stream().anyMatch(refs::occupied)) throw CONFLICT.error();
            var edit = identity.findPermissionScope(actor,"projects:edit").orElseThrow(DENIED::error);
            if (identity.findProjectUser(actor).orElseThrow(DENIED::error).roleCodes().stream()
                    .noneMatch(role -> role.equals("SYSTEM_ADMIN") || role.equals("GROUP_REVIEWER"))) throw DENIED.error();
            for (var row : locked.values()) {
                if (!edit.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"))) throw DENIED.error();
                var links = projects.mergeOpportunities((UUID)row.get("id"),true);
                if (!links.isEmpty()) {
                    var scope = identity.findPermissionScope(actor,"opportunities:view").orElseThrow(DENIED::error);
                    if (links.stream().anyMatch(o -> !scope.contains(o.provinceId(),o.cityId()))) throw DENIED.error();
                }
            }
            return apply(actor,null,null,request,locked.get(request.targetId()),locked.get(request.sourceId()));
        } catch (org.springframework.dao.DuplicateKeyException | org.springframework.dao.PessimisticLockingFailureException ex) {
            throw CONFLICT.error();
        }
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
        var details = Map.of("mergeNo",number,"targetId",to,"sourceId",from,"reason",request.mergeReason());
        if (approval==null) audit.record(actor,"FORMAL_PROJECT_MERGE",id,"SUBMIT",details);
        merges.apply(id,number,actor,reviewer,approval,request.mergeReason(),from,merged);
        if (revenues.updateSyncedFields(to,reviewer==null?actor:reviewer,(String)merged.get("unifiedName"),
                (String)merged.get("revenueName"),(UUID)merged.get("provinceId"),(String)merged.get("sourceProvince"),
                sync.revenueTotal(),sync.revenueNet5g(),sync.revenueGewu(),sync.revenueBigData(),sync.revenueWangwu(),
                sync.revenueStatus(),merges.encode(sync.revenueYears()),sync.attributionConflict(),sync.effectiveEntryCount())!=1)
            throw CONFLICT.error();
        merges.snapshot(id,before,merges.image(to,from,entries));
        audit.record(reviewer==null?actor:reviewer,"FORMAL_PROJECT_MERGE",id,"APPLY",details);
        return new Submitted("APPLIED",number);
    }

    private static Entry entry(RevenueSyncSourceRow r) {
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
        merged.put("attributionConflict", sync.attributionConflict());
        merged.put("aliasRoute", new AliasRoute((String)source.get("refType"), (String)source.get("refNo"), pair.targetId()));

        var warnings = new ArrayList<String>();
        if (source.get("contractAmount") != null && target.get("contractAmount") != null)
            warnings.add("双方均有签约额，仅保留主项目签约额及四类产品金额，不相加。");
        if (sync.attributionConflict()) warnings.add("计收明细涉及多个省分，请核对归属。");
        return new Preview(snapshot(target), snapshot(source), List.of(), warnings,
                FormalMergeRules.canAdopt(target, source), snapshot(merged),
                opportunities(actor, pair.sourceId()), entries(actor, rows));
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

    private Map<String,Object> snapshot(Map<String,Object> row) {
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
