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
        return new Row(UUID.randomUUID(),kind,province,province.equals(gd)?"广东省":province.equals(hb)?"湖北省":"江西省",fields,new BigDecimal(token),count);
    }
    @Test void aggregatesIndependentRecordsAndAllMonthsWithExplicitMissingBuckets() {
        var result=service.aggregate("NATIONAL",List.of(
            row("AGENTS_LIVE",gd,Map.of("最终客户名称"," 客户甲 ","智能体名称","甲","环节","研发设计"),"12.3456",2),
            row("AGENTS_LIVE",gd,Map.of("最终客户名称","客户甲","智能体名称","乙"),"0",1),
            row("AGENTS_LIVE",gd,Map.of(),"7.6544",0),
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
}
