package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.RevenueReference;
import com.pluto.ndi.formal.dto.FormalRegion;

import com.pluto.ndi.formal.dto.FormalData.Filter;
import com.pluto.ndi.formal.dto.FormalGovernance.*;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@Transactional(readOnly=true)
public class FormalGovernanceService {
    private final FormalGovernanceMapper queries;
    private final FormalMapper projects;
    private final FormalRevenueSyncMapper revenues;
    private final FormalReferenceMapper refs;
    private final FormalService formal;
    private final FormalRevenueVisibility access;
    private final FormalRevenueSyncService sync;
    private final FormalRevenueBackfillService backfill;
    private final IdentityDirectory identity;
    private final OrganizationDirectory organizations;
    private final AuditWriter audit;
    private final FormalRevenueRepair repair;

    public FormalGovernanceService(FormalMapper projects, FormalRevenueSyncMapper revenues, FormalReferenceMapper refs,
            FormalService formal, FormalRevenueVisibility access, FormalRevenueSyncService sync,
            FormalRevenueBackfillService backfill, IdentityDirectory identity, OrganizationDirectory organizations,
            AuditWriter audit, FormalRevenueRepair repair, FormalGovernanceMapper queries) {
        this.queries=queries;
        this.repair=repair;
        this.projects=projects;
        this.revenues=revenues;
        this.refs=refs;
        this.formal=formal;
        this.access=access;
        this.sync=sync;
        this.backfill=backfill;
        this.identity=identity;
        this.organizations=organizations;
        this.audit=audit;
    }

    public Overview overview(UUID actor, String keyword, UUID province) {
        var scope=formal.scope(actor,"projects.governance:view");
        String search=Objects.toString(keyword,"").strip();
        var filter=new Filter(search,null,null,null,province,null,null,null,null);
        var invalid=new ArrayList<Skipped>();
        var missing=new ArrayList<Skipped>();
        var conflicts=new ArrayList<Issue>();
        var negative=new ArrayList<Issue>();
        var candidates=queries.skipped().stream()
                .filter(r -> r.attributionProvinceId()==null || scope.contains(r.attributionProvinceId(),null))
                .filter(r -> province==null || province.equals(r.attributionProvinceId()))
                .filter(r -> matches(r,search)).toList();
        for (var row : readable(actor,candidates)) {
            var entry=FormalMergeService.entry(row);
            if (row.syncRefNo()==null) {
                var reason=RevenueReference.of(row.contractNo(),row.bizNo()).reasonCode();
                invalid.add(new Skipped(entry,reason,"REFERENCE_TOO_LONG".equals(reason)
                        ? "合同或业务编号超过 100 字符" : "缺少合同及业务编号"));
            }
            else missing.add(new Skipped(entry,"MISSING_ATTRIBUTION_PROVINCE","缺失归属省分，无法自动建项"));
        }
        var anomalies=projects.anomalies(filter,formal.sqlScope(scope));
        var details=queries.details(anomalies.stream().map(p -> (UUID)p.get("id")).toList());
        var visible=readable(actor,details.values().stream().flatMap(List::stream).toList()).stream()
                .map(RevenueSyncSourceRow::entryId).collect(Collectors.toSet());
        for (var project : anomalies) {
            UUID id=(UUID)project.get("id");
            var entries=details.getOrDefault(id,List.of()).stream().filter(r -> visible.contains(r.entryId()))
                    .map(FormalMergeService::entry).toList();
            var issue=new Issue(FormalMergeService.snapshot(project),entries);
            if (Boolean.TRUE.equals(project.get("attributionConflict"))) conflicts.add(issue);
            if (negative(project)) negative.add(issue);
        }
        var counts=new Counts(invalid.size(),missing.size(),conflicts.size(),negative.size());
        return new Overview(counts,invalid,missing,conflicts,negative,
                identity.isSystemAdministrator(actor) ? backfill.latestForGovernance(actor) : null);
    }

    private static boolean matches(RevenueSyncSourceRow r,String search) {
        return java.util.stream.Stream.of(r.entryId().toString(),r.contractNo(),r.bizNo(),r.projectName(),
                        r.sourceOrgField(),r.productName(),r.feeMonth(),r.category())
                .filter(Objects::nonNull).anyMatch(s -> s.toLowerCase(Locale.ROOT).contains(search.toLowerCase(Locale.ROOT)));
    }

    private List<RevenueSyncSourceRow> readable(UUID actor,List<RevenueSyncSourceRow> rows) {
        var visible=new HashSet<UUID>();
        for (int i=0;i<rows.size();i+=1000) {
            visible.addAll(access.readableEntryIds(actor,rows.subList(i,Math.min(i+1000,rows.size())).stream()
                    .map(RevenueSyncSourceRow::entryId).collect(Collectors.toSet())));
        }
        return rows.stream().filter(r -> visible.contains(r.entryId())).toList();
    }

    private static boolean negative(Map<String,Object> row) {
        return ((BigDecimal)row.get("revenueTotal")).signum()<0;
    }

    private void enabled(UUID province) {
        if (organizations.findEnabledProvinces().stream().noneMatch(p -> p.id().equals(province))) throw INVALID.error();
    }

    private Map<String,Object> lock(UUID id, ProjectDataScope scope) {
        var ref=Ref.of(projects.detail(id,false));
        refs.lock(List.of(ref));
        var row=projects.detail(id,true);
        if (!scope.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"))) throw DENIED.error();
        if (!ref.equals(Ref.of(row)) || Boolean.TRUE.equals(row.get("pendingApproval"))) throw CONFLICT.error();
        return row;
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Sync resolve(UUID actor,UUID id,UUID province) {
        var scope=formal.scope(actor,"projects.governance:edit");
        var row=lock(id,scope);
        enabled(province);
        boolean same=province.equals(row.get("provinceId"));
        if (!scope.contains(province,same ? (UUID)row.get("cityId") : null)) throw DENIED.error();
        if (!Boolean.TRUE.equals(row.get("attributionConflict"))) {
            if (!same || !revenues.confirmations(id,false).containsKey(id)) throw CONFLICT.error();
            return new Sync(null,FormalMergeService.snapshot(row),true);
        }
        var pairs=AttributionBaseline.pairs(revenues.findMergeRevenue(id,id));
        revenues.confirm(id,actor,province,pairs);
        var ref=Ref.of(row);
        sync.syncLinked(actor,ref.type(),ref.number());
        var after=projects.detail(id,false);
        boolean cleared=!Boolean.TRUE.equals(after.get("attributionConflict"));
        audit.record(actor,"FORMAL_PROJECT",id,"RESOLVE_ATTRIBUTION",Map.of("before",row.get("provinceId"),
                "provinceId",province,"confirmed",pairs,"cleared",cleared));
        return new Sync(null,FormalMergeService.snapshot(after),cleared);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Sync recalculate(UUID actor,UUID id) {
        var scope=formal.scope(actor,"projects.governance:edit");
        var row=lock(id,scope);
        var ref=Ref.of(row);
        var execution=sync.syncLinked(actor,ref.type(),ref.number());
        boolean deleted=execution.outcome()==FormalRevenueSyncService.SyncOutcome.SOFT_DELETED;
        var after=deleted ? null : projects.detail(id,false);
        boolean cleared=deleted || !negative(after);
        audit.record(actor,"FORMAL_PROJECT",id,"RECALCULATE_NEGATIVE_NET",Map.of("before",row.get("revenueTotal"),
                "outcome",execution.outcome(),"cleared",cleared));
        return new Sync(null,deleted || !scope.contains((UUID)after.get("provinceId"),(UUID)after.get("cityId"))
                ? null : FormalMergeService.snapshot(after),cleared);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Sync business(UUID actor, UUID id, Business request) {
        var scope=formal.scope(actor,"projects.governance:edit");
        repair.checkRepairAccess(actor,id);
        var initial=queries.effective(id);
        String contract=RevenueReference.clean(Objects.requireNonNullElse(request.contractNo(),
                Objects.toString(initial.contractNo(),"")));
        String business=RevenueReference.clean(Objects.requireNonNullElse(request.businessNo(),
                Objects.toString(initial.bizNo(),"")));
        var ref=RevenueReference.of(contract,business);
        if (ref.candidate()==null || (request.contractNo()==null && request.businessNo()==null)) throw INVALID.error();
        refs.lock(List.of(new Ref("CONTRACT",ref.candidate())));
        repair.lockForRepair(actor,id);
        var before=queries.effective(id);
        if (!before.equals(initial)) throw CONFLICT.error();
        if (before.attributionProvinceId()!=null) {
            if (!scope.contains(before.attributionProvinceId(),null)) throw DENIED.error();
            requireProvince(actor,before.attributionProvinceId());
        }
        if (before.syncRefNo()==null) repair.fillNumbers(id,contract,business);
        else if (!contract.equals(before.contractNo()) || !business.equals(before.bizNo())) throw CONFLICT.error();
        var after=queries.effective(id);
        if (!ref.candidate().equals(after.syncRefNo())) throw CONFLICT.error();
        return synchronize(actor,before,after,"FIX_BUSINESS_NO");
    }

    private void requireProvince(UUID actor, UUID province) {
        var scope=formal.scope(actor,"revenue:edit");
        if (!scope.contains(province,null)) throw DENIED.error();
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Sync province(UUID actor, UUID id, UUID province) {
        var scope=formal.scope(actor,"projects.governance:edit");
        repair.checkRepairAccess(actor,id);
        var initial=queries.effective(id);
        if (initial.syncRefNo()==null) throw CONFLICT.error();
        refs.lock(List.of(new Ref("CONTRACT",initial.syncRefNo())));
        repair.lockForRepair(actor,id);
        if (!initial.equals(queries.effective(id))) throw CONFLICT.error();
        enabled(province);
        if (!scope.contains(province,null)) throw DENIED.error();
        requireProvince(actor,province);
        var before=queries.effective(id);
        if (before.syncRefType()==null || before.syncRefNo()==null || RevenueReference.tooLong(before.syncRefNo()))
            throw CONFLICT.error();
        if (before.attributionProvinceId()==null) repair.fillProvince(id,province);
        var after=queries.effective(id);
        if (!province.equals(after.attributionProvinceId())) throw CONFLICT.error();
        return synchronize(actor,before,after,"FIX_MISSING_PROVINCE");
    }

    private Sync synchronize(UUID actor, RevenueSyncSourceRow before, RevenueSyncSourceRow after, String action) {
        // 旧号只能为空或超长，仍交给同步入口统一判定跳过。
        if (!Objects.equals(before.syncRefNo(),after.syncRefNo()))
            sync.syncLinked(actor,before.syncRefType(),before.syncRefNo());
        var execution=sync.syncLinked(actor,after.syncRefType(),after.syncRefNo());
        Map<String,Object> project=null;
        if (execution.projectId()!=null) {
            var row=projects.detail(execution.projectId(),false);
            if (identity.findPermissionScope(actor,"projects.governance:view")
                    .filter(s -> FormalRegion.visible(s,row)).isPresent())
                project=FormalMergeService.snapshot(row);
        }
        var detail=new LinkedHashMap<String,Object>();
        detail.put("oldContractNo",before.contractNo());
        detail.put("contractNo",after.contractNo());
        detail.put("oldBusinessNo",before.bizNo());
        detail.put("businessNo",after.bizNo());
        detail.put("provinceId",after.attributionProvinceId());
        detail.put("projectId",execution.projectId());
        detail.put("outcome",execution.outcome());
        boolean cleared="FIX_BUSINESS_NO".equals(action)
                ? after.syncRefNo()!=null && after.syncRefNo().length()<=100
                : after.attributionProvinceId()!=null && execution.projectId()!=null;
        detail.put("cleared",cleared);
        audit.record(actor,"REVENUE_ENTRY",after.entryId(),action,detail);
        return new Sync(after.entryId(),project,cleared);
    }
}
