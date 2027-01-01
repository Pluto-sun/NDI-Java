package com.pluto.ndi.capabilities.cockpit.service;

import com.pluto.ndi.identity.service.CockpitProvinces;
import com.pluto.ndi.capabilities.cockpit.domain.WangwuOverview;
import com.pluto.ndi.capabilities.cockpit.domain.WangwuOverview.*;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper.Row;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.Clock;
import java.util.*;

@Service
public class WangwuCockpitService {
    private final CockpitProvinces cockpit;
    private final IdentityDirectory identities;
    private final WangwuCockpitMapper mapper;
    private final RegionAdcodeCatalog codes;
    private final Clock clock;
    public WangwuCockpitService(IdentityDirectory identities, WangwuCockpitMapper mapper,
            RegionAdcodeCatalog codes, Clock clock,
            CockpitProvinces cockpit) {
        this.cockpit = cockpit;
        this.identities=identities; this.mapper=mapper; this.codes=codes; this.clock=clock;
    }
    @Transactional(readOnly=true)
    public WangwuOverview overview(UUID actor) {
        var scope=identities.findProjectActor(actor).flatMap(account -> identities.findPermissionScope(account.id(), "cockpit.wangwu:view"))
                .orElseThrow(() -> com.pluto.ndi.capabilities.util.CapabilityErrors.forbidden());
        var view = cockpit.view(scope);
        return aggregate(scope.level().name(), mapper.read(view.apply(scope)), view.names());
    }
    private static String value(Row row, String field) {
        return Objects.toString(row.fields().get(field), "").strip();
    }
    public WangwuOverview aggregate(String scope, List<Row> rows) {
        return aggregate(scope, rows, List.of());
    }

    private WangwuOverview aggregate(String scope, List<Row> rows, List<String> names) {
        var states=new LinkedHashMap<String,Long>();
        for(var name:List.of("已上线","已完成","开发中","未填写")) states.put(name,0L);
        var stages=new LinkedHashMap<String,long[]>();
        for(var name:List.of("研发设计","生产制造","营销服务","运营管理","未分类")) stages.put(name,new long[4]);
        var provinces=new LinkedHashMap<UUID,List<Row>>();
        var customers=new HashSet<String>();
        var liveCustomers=new LinkedHashMap<String,List<Row>>();
        long agents=0, missingStatus=0, missingStage=0, missingCustomer=0, pending=0, noToken=0;
        BigDecimal total=BigDecimal.ZERO;
        for(var row:rows) {
            if(row.kind().equals("WANGWU")) {
                if(value(row,"部署进度").equals("已部署")) provinces.computeIfAbsent(row.province(), k->new ArrayList<>());
                continue;
            }
            agents++;
            provinces.computeIfAbsent(row.province(), k->new ArrayList<>()).add(row);
            String customer=value(row,"最终客户名称");
            if(customer.isEmpty()) missingCustomer++; else customers.add(customer);
            String stage=value(row,"环节");
            if(!stages.containsKey(stage) || stage.equals("未分类")) {stage="未分类"; missingStage++;}
            boolean live=row.kind().equals("AGENTS_LIVE");
            String status=live?"已上线":value(row,"状态");
            if(status.equals("待开发")) {status="开发中"; pending++;}
            if(!states.containsKey(status) || (!live && status.equals("已上线"))) status="未填写";
            if(status.equals("未填写")) missingStatus++;
            states.merge(status,1L,Long::sum);
            int index=switch(status) {case "已上线"->0;case "已完成"->1;case "开发中"->2;default->3;};
            stages.get(stage)[index]++;
            if(live) {
                total=total.add(row.tokens());
                if(row.tokenRecords()==0) noToken++;
                liveCustomers.computeIfAbsent(customer,k->new ArrayList<>()).add(row);
            }
        }
        var regions=provinces.entrySet().stream().map(entry->{
            var source=rows.stream().filter(r->r.province().equals(entry.getKey())).findFirst().orElseThrow();
            var live=entry.getValue().stream().filter(r->r.kind().equals("AGENTS_LIVE")).toList();
            return new Province(entry.getKey(),source.provinceName(),codes.province(source.provinceName()),
                    live.stream().map(Row::tokens).reduce(BigDecimal.ZERO,BigDecimal::add),
                    live.stream().mapToLong(Row::tokenRecords).sum());
        }).sorted(Comparator.comparing(Province::amount).reversed().thenComparing(Province::name)).toList();
        var tokenCustomers=liveCustomers.entrySet().stream().map(entry->{
            var children=entry.getValue().stream().map(r->new Agent(r.id(),
                    value(r,"智能体名称").isEmpty()?"智能体名称未填写":value(r,"智能体名称"),
                    stages.containsKey(value(r,"环节"))?value(r,"环节"):"未分类",r.tokens(),r.tokenRecords()))
                    .sorted(Comparator.comparing(Agent::amount).reversed().thenComparing(Agent::id)).toList();
            return new Customer(entry.getKey().isEmpty()?"客户未填写":entry.getKey(),children.size(),
                    children.stream().map(Agent::amount).reduce(BigDecimal.ZERO,BigDecimal::add),children);
        }).sorted(Comparator.comparing(Customer::amount).reversed().thenComparing(Customer::name)).toList();
        // 客户未填写的记录保留在用量分析，客户排行和服务客户数仅包含真实名称。
        var ranking=liveCustomers.entrySet().stream().filter(e->!e.getKey().isEmpty())
                .map(e->new Ranking(e.getKey(),e.getValue().size()))
                .sorted(Comparator.comparing(Ranking::count).reversed().thenComparing(Ranking::name)).toList();
        return new WangwuOverview(scope,clock.instant(),agents,0,total,customers.size(),provinces.size(),
                states.entrySet().stream().map(e->new Status(e.getKey(),e.getValue())).toList(),
                stages.entrySet().stream().map(e->new Stage(e.getKey(),e.getValue()[0],e.getValue()[1],e.getValue()[2],e.getValue()[3])).toList(),
                regions,tokenCustomers,ranking,new Quality(missingStatus,missingStage,missingCustomer,pending,noToken), names);
    }
}
