package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.databind.*;
import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.FormalMerge.*;
import com.pluto.ndi.formal.dto.FormalData.ProductAmounts;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.PageResponse;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@Transactional(readOnly=true)
public class FormalHistoryService {
    private final FormalHistoryMapper history;
    private final FormalReferenceMapper refs;
    private final FormalMapper projects;
    private final FormalRevenueSyncMapper revenues;
    private final FormalMergeMapper merges;
    private final FormalRevenueVisibility visibility;
    private final IdentityDirectory identity;
    private final AuditWriter audit;
    private final ObjectMapper json;

    public FormalHistoryService(FormalHistoryMapper history,FormalReferenceMapper refs,FormalMapper projects,
            FormalRevenueSyncMapper revenues,FormalMergeMapper merges,FormalRevenueVisibility visibility,
            IdentityDirectory identity,AuditWriter audit,ObjectMapper json) {
        this.history=history;
        this.refs=refs;
        this.projects=projects;
        this.revenues=revenues;
        this.merges=merges;
        this.visibility=visibility;
        this.identity=identity;
        this.audit=audit;
        this.json=json;
    }

    private boolean allowed(ProjectDataScope scope,Edge e) {
        return e.locations().stream().allMatch(l -> scope.contains(l.province(),l.city()));
    }

    private FormalError block(Edge e) {
        return e.active()?FormalMergeRules.block(e.later(),e.original(),e.current()):null;
    }

    public PageResponse<History> list(UUID actor,HistoryFilter filter,int page,int size) {
        var scope=identity.findPermissionScope(actor,"projects.merges:view").orElseThrow(DENIED::error);
        var matches=history.headers(filter,null).stream().filter(e -> e.locations().stream()
                .allMatch(l -> l.source().readable(scope,l.province(),l.city())))
                .filter(e -> filter.rollbackable()==null || filter.rollbackable()==(e.active() && block(e)==null)).toList();
        var opportunities=identity.findPermissionScope(actor,"opportunities:view");
        var items=matches.stream().skip((long)page*size).limit(size).map(e -> item(actor,e,opportunities)).toList();
        return new PageResponse<>(items,page,size,matches.size(),Math.ceilDiv(matches.size(),size));
    }

    private History item(UUID actor,Edge e,Optional<ProjectDataScope> scope) {
        var frozen=history.frozen(e.id());
        var ids=new HashSet<String>();
        var entries=new HashSet<UUID>();
        for (var row : frozen.before().path("opportunities")) ids.add(row.get("opportunityId").asText());
        for (var row : frozen.before().path("revenues")) entries.add(UUID.fromString(row.get("entryId").asText()));
        var links=history.opportunityScope(ids).stream().filter(o -> scope.isPresent()
                && scope.get().contains(o.provinceId(),o.cityId())).collect(Collectors.toMap(
                        o -> o.opportunity().opportunityId(),o -> o.opportunity().name()));
        var readable=visibility.readableEntryIds(actor,entries);
        var before=image(frozen.before(),links,readable);
        var after=image(frozen.after(),links,readable);
        var error=block(e);
        int added=e.active()?history.routed(e):0;
        return new History(e.id(),e.mergeNo(),before.target(),before.sources(),before.sources().size(),e.reason(),e.operator(),e.reviewer(),
                e.applied(),e.status(),e.rolled(),e.by(),e.rollbackReason(),e.active(),added,added,
                e.active() && error==null,error==null?null:error.code(),error==null?null:error.message(),new Snapshot(before,after));
    }

    private Image image(JsonNode raw,Map<UUID,String> links,Set<UUID> readable) {
        var opportunities=new ArrayList<Opportunity>();
        for (var row : raw.path("opportunities")) {
            UUID id=UUID.fromString(row.get("opportunityId").asText());
            if (links.containsKey(id)) opportunities.add(new Opportunity(id,row.path("name").asText(links.get(id)),
                    UUID.fromString(row.get("projectId").asText())));
        }
        var entries=new ArrayList<Entry>();
        for (var row : raw.path("revenues")) {
            if (readable.contains(UUID.fromString(row.get("entryId").asText()))) entries.add(json.convertValue(row,Entry.class));
        }
        return new Image(project(raw.get("target")),FormalHistoryMapper.sources(raw).stream().map(this::project).toList(),opportunities,entries);
    }

    private ProductAmounts products(JsonNode raw,String prefix) {
        return new ProductAmounts(raw.path(prefix+"net5g").asText(),raw.path(prefix+"gewu").asText(),
                raw.path(prefix+"big_data").asText(),raw.path(prefix+"wangwu").asText());
    }

    private Map<String,Object> project(JsonNode raw) {
        var result=new LinkedHashMap<String,Object>();
        for (String key : List.of("id","ref_type","ref_no","unified_name","opportunity_name","contract_name",
                "revenue_name","report_name","province_id","city_id","contract_amount","revenue_total","revenue_status")) {
            int i=key.indexOf('_');
            String field=i<0?key:key.substring(0,i)+Character.toUpperCase(key.charAt(i+1))+key.substring(i+2);
            if (raw.hasNonNull(key)) result.put(field,raw.get(key).asText());
        }
        if (raw.hasNonNull("province_name")) result.put("province",raw.get("province_name").asText());
        if (raw.hasNonNull("city_name")) result.put("city",raw.get("city_name").asText());
        if (raw.hasNonNull("deleted_at")) {
            String time=raw.get("deleted_at").asText();
            result.put("deletedAt",time.endsWith("Z")?time:time+"Z");
        }
        var aliases=new ArrayList<Map<String,String>>();
        for (var alias:raw.path("aliases")) aliases.add(Map.of("refNo",alias.get("refNo").asText(),
                "targetId",alias.get("targetId").asText()));
        result.put("aliases",aliases);
        result.put("bizNoFallback",raw.path("biz_no_fallback").asBoolean());
        result.put("nameLocked",raw.path("name_locked").asBoolean());
        result.put("autoCreated",raw.path("auto_created").asBoolean());
        result.put("benchmark",raw.path("benchmark").asBoolean());
        result.put("attributionConflict",raw.path("attribution_conflict").asBoolean());
        result.put("revenueEntryCount",raw.path("revenue_entry_count").asInt());
        var years=raw.path("revenue_years");
        try { result.put("revenueYears",years.isTextual()?json.readTree(years.asText()):years.isArray()?years:List.of()); }
        catch (com.fasterxml.jackson.core.JsonProcessingException ex) { throw new IllegalStateException(ex); }
        if (raw.hasNonNull("contract_amount")) result.put("products",products(raw,""));
        result.put("revenueProducts",products(raw,"revenue_"));
        return result;
    }

    private ProjectDataScope editScope(UUID actor) {
        if (identity.findProjectUser(actor).orElseThrow(DENIED::error).roleCodes().stream()
                .noneMatch(r -> r.equals("SYSTEM_ADMIN") || r.equals("GROUP_REVIEWER"))) throw DENIED.error();
        return identity.findPermissionScope(actor,"projects.merges:edit").orElseThrow(DENIED::error);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Restored rollback(UUID actor,UUID id,Rollback request) {
        var scope=editScope(actor);
        var initial=history.edge(id);
        if (!allowed(scope,initial)) throw DENIED.error();
        if (!initial.active()) throw CONFLICT.error();
        try {
            var numbers=history.references(initial);
            refs.lock(numbers);
            history.lock(initial);
            var e=history.edge(id);
            if (!allowed(editScope(actor),e)) throw DENIED.error();
            var error=block(e);
            if (error!=null) throw error.error();
            if (!numbers.equals(history.references(e)) || history.pending(e)) throw CONFLICT.error();
            int count=history.routed(e);
            history.restore(e,actor,request.reason(),history.frozen(id).before());
            var ids=new ArrayList<UUID>();
            var mappings=revenues.findEnabledDigitalMappings();
            var target=recompute(actor,e.target(),ids,mappings);
            var sources=e.sources().stream().sorted().map(source->recompute(actor,source,ids,mappings)).toList();
            audit.record(actor,"FORMAL_PROJECT_MERGE",id,"ROLLBACK",Map.of("targetId",e.target(),"sourceIds",e.sources(),
                    "reason",request.reason(),"mergeNo",e.mergeNo(),"entryIds",ids,"returnedEntryCount",count,"status","ROLLED_BACK"));
            return new Restored("ROLLED_BACK",target,sources,count);
        } catch (org.springframework.dao.DuplicateKeyException | org.springframework.dao.PessimisticLockingFailureException ex) {
            throw CONFLICT.error();
        }
    }

    private Map<String,Object> recompute(UUID actor,UUID id,List<UUID> ids,Map<String,String> mappings) {
        var row=projects.detail(id,false);
        var rows=revenues.findMergeRevenue(id,id);
        rows.forEach(r -> ids.add(r.entryId()));
        var sync=FormalMergeRules.recalculate(row,rows.stream().map(FormalRevenueSyncService::toRevenueItem).toList(),mappings);
        if (revenues.updateSyncedFields(id,actor,(String)row.get("unifiedName"),(String)row.get("revenueName"),
                (UUID)row.get("provinceId"),(String)row.get("sourceProvince"),(String)row.get("sourceOrg"),sync.revenueTotal(),sync.revenueNet5g(),
                sync.revenueGewu(),sync.revenueBigData(),sync.revenueWangwu(),sync.revenueStatus(),
                merges.encode(sync.revenueYears()),AttributionBaseline.conflict(revenues,id,(UUID)row.get("provinceId"),rows,
                        sync.attributionConflict(),true),sync.effectiveEntryCount())!=1) throw CONFLICT.error();
        return FormalMergeService.snapshot(projects.detail(id,false));
    }
}
