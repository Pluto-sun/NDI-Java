package com.pluto.ndi.capabilities.cockpit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper.Row;
import com.pluto.ndi.capabilities.cockpit.service.WangwuCockpitService;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.*;
import com.pluto.ndi.capabilities.cockpit.dto.AgentYear;
import static com.pluto.ndi.capabilities.IntelligenceKind.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class WangwuCockpitServiceTest {
    private final IdentityDirectory identities=mock(IdentityDirectory.class);
    private final WangwuCockpitMapper mapper=mock(WangwuCockpitMapper.class);
    private final WangwuCockpitService service=new WangwuCockpitService(identities,mapper,
            new RegionAdcodeCatalog(new ObjectMapper()),Clock.fixed(Instant.parse("2026-12-07T00:00:00Z"),ZoneOffset.UTC), mock(com.pluto.ndi.identity.service.CockpitProvinces.class));
    private final UUID gd=UUID.randomUUID(), hb=UUID.randomUUID(), jx=UUID.randomUUID();
    private Row row(String kind, UUID province, Map<String,String> fields, String token, long count) {
        var dated = new HashMap<>(fields);
        dated.put(kind.equals("AGENTS_LIVE") ? "上线月份" : "智能体开发开始时间", "2026-05");
        var usage = new HashMap<String, BigDecimal>();
        if (count > 0) usage.put("2026-01", new BigDecimal(token));
        if (count > 1) usage.put("2026-02", BigDecimal.ZERO);
        return new Row(UUID.randomUUID(),kind,province,province.equals(gd)?"广东省":province.equals(hb)?"湖北省":"江西省",dated,usage);
    }
    @Test void aggregatesIndependentRecordsAndAllMonthsWithExplicitMissingBuckets() {
        var result=service.aggregate("NATIONAL",List.of(
            row("AGENTS_LIVE",gd,Map.of("最终客户名称"," 客户甲 ","智能体名称","甲","环节","研发设计"),"12.3456",2),
            row("AGENTS_LIVE",gd,Map.of("最终客户名称","客户甲","智能体名称","乙"),"0",0),
            row("AGENTS_LIVE",gd,Map.of(),"7.6544",1),
            row("AGENTS_DEVELOPMENT",gd,Map.of("最终客户名称","客户甲","状态","待开发"),"999",1),
            row("AGENTS_DEVELOPMENT",gd,Map.of("最终客户名称","客户乙","状态","已完成"),"999",0),
            row("AGENTS_DEVELOPMENT",gd,Map.of(),"999",0),
            row("WANGWU",hb,Map.of("部署进度","已部署"),"999",0),
            row("WANGWU",jx,Map.of("部署进度","未部署"),"999",0)));
        assertThat(result.agents()).isEqualTo(6);
        assertThat(result.components()).isZero();
        assertThat(result.customers()).isEqualTo(2);
        assertThat(result.provinces()).isEqualTo(2);
        assertThat(result.tokenAmount()).isEqualByComparingTo("20");
        assertThat(result.statuses()).extracting(s->s.count()).containsExactly(3L,1L,1L,1L);
        assertThat(result.stages().stream().mapToLong(s->s.live()+s.completed()+s.developing()+s.unspecified()).sum()).isEqualTo(6);
        assertThat(result.customerRanking()).hasSize(1);
        assertThat(result.customerRanking().getFirst().count()).isEqualTo(2);
        assertThat(result.customerTokens()).extracting(c->c.name()).containsExactly("客户甲","客户未填写");
        assertThat(result.customerTokens().getFirst().agents()).hasSize(2);
        assertThat(result.regions()).extracting(p->p.adcode()).containsExactly("440000","420000");
        assertThat(result.quality().pending()).isEqualTo(1);
        assertThat(result.quality().agentsWithoutTokens()).isEqualTo(1);
        assertThat(result.quality().missingCustomer()).isEqualTo(2);
    }
    @Test void emptyScopeDoesNotFabricateDataAndDeniedActorNeverQueriesRows() {
        var result=service.aggregate("CITY",List.of());
        assertThat(result.agents()).isZero();
        assertThat(result.regions()).isEmpty();
        assertThat(result.customerTokens()).isEmpty();
        assertThatThrownBy(()->service.overview(UUID.randomUUID())).isInstanceOf(BusinessException.class);
        verifyNoInteractions(mapper);
    }

    @Test void priorLiveAndTokenOnlyYearsAreIndependentOfAdditions() {
        var rows = List.of(
            new Row(UUID.randomUUID(),"AGENTS_LIVE",gd,"广东省",Map.of("上线月份","2025-12"),
                Map.of("2026-02",new BigDecimal("100"),"2023-01",BigDecimal.TEN,"2026-13",BigDecimal.TEN)),
            new Row(UUID.randomUUID(),"AGENTS_LIVE",gd,"广东省",Map.of("上线月份","2026-01"),
                Map.of("2026-12",new BigDecimal("30"))),
            new Row(UUID.randomUUID(),"AGENTS_LIVE",gd,"广东省",Map.of("版本更新日期","2026-01"),
                Map.of("2024-01",BigDecimal.ONE)),
            new Row(UUID.randomUUID(),"AGENTS_DEVELOPMENT",gd,"广东省",
                Map.of("智能体开发开始时间","2025-10","上线月份","2026-05"),Map.of()),
            new Row(UUID.randomUUID(),"WANGWU",hb,"湖北省",Map.of("部署进度","已部署"),Map.of()));
        var result=service.aggregate("CITY",rows);
        assertThat(result.agents()).isOne();
        assertThat(result.tokenAmount()).isEqualByComparingTo("130");
        assertThat(result.availableYears()).containsExactly(2026,2025,2024,2023);
        assertThat(result.deployments()).isOne();
        var past=service.aggregate("CITY",rows,List.of("2024"));
        assertThat(past.agents()).isZero();
        assertThat(past.tokenAmount()).isEqualByComparingTo("1");
        assertThat(past.deployedProvinces()).isEqualTo(result.deployedProvinces());
        assertThat(service.aggregate("CITY",rows,List.of("2025")).agents()).isEqualTo(2);
    }

    @Test void drillRequiresCompatibleSingleBasisAndMonthCutoff() {
        var clock = Clock.fixed(Instant.parse("2026-02-28T16:00:00Z"), ZoneOffset.UTC);
        var years = List.of("2026");
        var token = AgentYear.parse(clock, AGENTS_LIVE, years, List.of("token"));
        assertThat(token.basis()).isEqualTo(AgentYear.Basis.TOKEN);
        assertThat(token.window().contains("2026-03")).isTrue();
        assertThat(token.window().contains("2026-04")).isFalse();
        assertThat(AgentYear.parse(clock, AGENTS_DEVELOPMENT, years, null).basis())
                .isEqualTo(AgentYear.Basis.DEVELOPMENT);
        assertThat(AgentYear.parse(clock, WANGWU, null, null)).isNull();
        assertThatThrownBy(() -> AgentYear.parse(clock, AGENTS_LIVE, null, List.of("token")))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> AgentYear.parse(clock, AGENTS_DEVELOPMENT, years, List.of("token")))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> AgentYear.parse(clock, AGENTS_LIVE, years, List.of("live", "live")))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> AgentYear.parse(clock, WANGWU, years, null)).isInstanceOf(BusinessException.class);
    }
}
