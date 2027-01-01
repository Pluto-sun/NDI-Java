package com.pluto.ndi.capabilities.cockpit.service;

import com.pluto.ndi.identity.service.CockpitProvinces;
import com.pluto.ndi.capabilities.cockpit.domain.WangwuOverview;
import com.pluto.ndi.capabilities.cockpit.domain.WangwuOverview.*;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper.Row;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.shared.reporting.CockpitYear;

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
        return overview(actor, null);
    }

    @Transactional(readOnly=true)
    public WangwuOverview overview(UUID actor, List<String> years) {
        var window = CockpitYear.resolve(clock, years);
        var scope=identities.findProjectActor(actor).flatMap(account -> identities.findPermissionScope(account.id(), "cockpit.wangwu:view"))
                .orElseThrow(() -> com.pluto.ndi.capabilities.util.CapabilityErrors.forbidden());
        var view = cockpit.view(scope);
        return aggregate(scope.level().name(), mapper.read(view.apply(scope)), view.names(), window);
    }
    private static String value(Row row, String field) {
        return Objects.toString(row.fields().get(field), "").strip();
    }
    public WangwuOverview aggregate(String scope, List<Row> rows) {
        return aggregate(scope, rows, null);
    }

    public WangwuOverview aggregate(String scope, List<Row> rows, List<String> years) {
        return aggregate(scope, rows, List.of(), CockpitYear.resolve(clock, years));
    }

    private record Usage(Row row, BigDecimal tokens, long tokenRecords) {}

    private static void include(Set<Integer> years, String month) {
        if (CockpitYear.validMonth(month)) years.add(Integer.parseInt(month.substring(0, 4)));
    }

    private WangwuOverview aggregate(String scope, List<Row> rows, List<String> names, CockpitYear window) {
        var years = new TreeSet<Integer>(Comparator.reverseOrder());
        years.add(window.currentYear());
        var deployed = new HashSet<UUID>();
        long deployments = 0;
        var provinceNames = new HashMap<UUID, String>();
        var additions = new HashMap<String, Long>();
        var states=new LinkedHashMap<String,Long>();
        for(var name:List.of("已上线","已完成","开发中","未填写")) states.put(name,0L);
        var stages=new LinkedHashMap<String,long[]>();
        for(var name:List.of("研发设计","生产制造","营销服务","运营管理","未分类")) stages.put(name,new long[4]);
        var provinces=new LinkedHashMap<UUID,List<Usage>>();
        var customers=new HashSet<String>();
        var liveCustomers=new LinkedHashMap<String,List<Usage>>();
        long agents=0, missingStatus=0, missingStage=0, missingCustomer=0, pending=0, noToken=0;
        BigDecimal total=BigDecimal.ZERO;
        for(var row:rows) {
            provinceNames.put(row.province(), row.provinceName());
            if(row.kind().equals("WANGWU")) {
                if(value(row,"部署进度").equals("已部署")) {
                    deployed.add(row.province());
                    deployments++;
                    provinces.computeIfAbsent(row.province(), k->new ArrayList<>());
                }
                continue;
            }
            boolean live=row.kind().equals("AGENTS_LIVE");
            String month=row.fields().get(live ? "上线月份" : "智能体开发开始时间");
            include(years, month);
            String customer=value(row,"最终客户名称");
            if(live) {
                BigDecimal amount = BigDecimal.ZERO;
                long count = 0;
                for (var entry : row.usage().entrySet()) {
                    include(years, entry.getKey());
                    if (!window.contains(entry.getKey())) continue;
                    amount = amount.add(entry.getValue());
                    count++;
                }
                if (count > 0 || window.contains(month)) {
                    var usage = new Usage(row, amount, count);
                    total = total.add(amount);
                    provinces.computeIfAbsent(row.province(), k->new ArrayList<>()).add(usage);
                    liveCustomers.computeIfAbsent(customer,k->new ArrayList<>()).add(usage);
                }
                if (window.contains(month)) {
                    if (count == 0) noToken++;
                    if (!customer.isEmpty()) additions.merge(customer, 1L, Long::sum);
                }
            }
            if (!window.contains(month)) continue;
            agents++;
            provinces.computeIfAbsent(row.province(), k->new ArrayList<>());
            if(customer.isEmpty()) missingCustomer++; else customers.add(customer);
            String stage=value(row,"环节");
            if(!stages.containsKey(stage) || stage.equals("未分类")) {stage="未分类"; missingStage++;}
            String status=live?"已上线":value(row,"状态");
            if(status.equals("待开发")) {status="开发中"; pending++;}
            if(!states.containsKey(status) || (!live && status.equals("已上线"))) status="未填写";
            if(status.equals("未填写")) missingStatus++;
            states.merge(status,1L,Long::sum);
            int index=switch(status) {case "已上线"->0;case "已完成"->1;case "开发中"->2;default->3;};
            stages.get(stage)[index]++;
        }
        var regions=provinces.entrySet().stream().map(entry->{
            var name=provinceNames.get(entry.getKey());
            var live=entry.getValue();
            return new Province(entry.getKey(),name,codes.province(name),
                    live.stream().map(Usage::tokens).reduce(BigDecimal.ZERO,BigDecimal::add),
                    live.stream().mapToLong(Usage::tokenRecords).sum());
        }).sorted(Comparator.comparing(Province::amount).reversed().thenComparing(Province::name)).toList();
        var tokenCustomers=liveCustomers.entrySet().stream().map(entry->{
            var children=entry.getValue().stream().map(r->new Agent(r.row().id(),
                    value(r.row(),"智能体名称").isEmpty()?"智能体名称未填写":value(r.row(),"智能体名称"),
                    stages.containsKey(value(r.row(),"环节"))?value(r.row(),"环节"):"未分类",r.tokens(),r.tokenRecords()))
                    .sorted(Comparator.comparing(Agent::amount).reversed().thenComparing(Agent::id)).toList();
            return new Customer(entry.getKey().isEmpty()?"客户未填写":entry.getKey(),children.size(),
                    children.stream().map(Agent::amount).reduce(BigDecimal.ZERO,BigDecimal::add),children);
        }).sorted(Comparator.comparing(Customer::amount).reversed().thenComparing(Customer::name)).toList();
        // 客户未填写的记录保留在用量分析，客户排行和服务客户数仅包含真实名称。
        var ranking=additions.entrySet().stream()
                .map(e->new Ranking(e.getKey(),e.getValue()))
                .sorted(Comparator.comparing(Ranking::count).reversed().thenComparing(Ranking::name)).toList();
        return new WangwuOverview(scope,clock.instant(),agents,0,total,customers.size(),provinces.size(),
                states.entrySet().stream().map(e->new Status(e.getKey(),e.getValue())).toList(),
                stages.entrySet().stream().map(e->new Stage(e.getKey(),e.getValue()[0],e.getValue()[1],e.getValue()[2],e.getValue()[3])).toList(),
                regions,tokenCustomers,ranking,new Quality(missingStatus,missingStage,missingCustomer,pending,noToken), names,
                window.end().getYear(), window.end().getMonthValue(), List.copyOf(years), deployments, deployed.size());
    }
}
