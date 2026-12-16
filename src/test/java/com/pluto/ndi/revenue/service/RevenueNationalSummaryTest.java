package com.pluto.ndi.revenue.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.projects.GewuContractReport;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.shared.web.BusinessException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class RevenueNationalSummaryTest {
  private final UUID actor = UUID.randomUUID();
  private final RevenueAccessService access = mock(RevenueAccessService.class);
  private final RevenueMapper mapper = mock(RevenueMapper.class);
  private final GewuContractReport contracts = mock(GewuContractReport.class);
  private final RevenueAnnualOverviewService service = new RevenueAnnualOverviewService(
      access, mapper, contracts, new RegionAdcodeCatalog(new ObjectMapper()),
      Clock.fixed(Instant.parse("2026-12-16T00:00:00Z"), ZoneOffset.UTC));

  @Test
  void listPermissionLoadsNationwideTotalsWithoutCockpitOrProjectPermission() {
    var local = new RevenueAccessService.Access(
        new ProjectUser(actor, "地市用户", UUID.randomUUID(), UUID.randomUUID(), List.of("CITY_REPORTER")),
        false, true, false, true);
    when(access.action(actor, "revenue:view")).thenReturn(local);
    when(mapper.annualRecognitions(any(), eq(2026))).thenAnswer(call -> {
      assertThat(((RevenueAccessService.Access) call.getArgument(0)).national()).isTrue();
      return List.of(
          new RevenueMapper.AnnualRecognition(12, "网络化", "A", "项目1", null, "gd", "广东省", new BigDecimal("100")),
          new RevenueMapper.AnnualRecognition(12, "数字化", "B", "项目2", "数科", null, null, new BigDecimal("60")),
          new RevenueMapper.AnnualRecognition(12, "网络化", "C", "冲减", null, "gd", "广东省", new BigDecimal("-20")));
    });
    var result = service.nationalSummary(actor);
    assertThat(result.total().total()).isEqualByComparingTo("140");
    assertThat(result.nationalProvinces()).hasSize(31);
    assertThat(result.nationalProvinces().getFirst().total().total()).isEqualByComparingTo("80");
    assertThat(result.coveredProvinces()).isEqualTo(1);
    assertThat(result.months().get(11).money().total()).isEqualByComparingTo("140");
    verifyNoInteractions(contracts);
    verify(access, never()).action(actor, "cockpit.revenue:view");
  }

  @Test
  void explicitlyMappedOrganizationRevenueRetainsItsProvinceAttribution() {
    var permitted = new RevenueAccessService.Access(
        new ProjectUser(actor, "列表用户", null, null, List.of()), false, false, false, false);
    when(access.action(actor, "revenue:view")).thenReturn(permitted);
    when(mapper.annualRecognitions(any(), eq(2026))).thenReturn(List.of(
        new RevenueMapper.AnnualRecognition(12, "数字化", "A", "已映射", "数科", "gd", "广东省", new BigDecimal("50"))));
    var result = service.nationalSummary(actor);
    assertThat(result.total().total()).isEqualByComparingTo("50");
    assertThat(result.nationalProvinces().getFirst().total().total()).isEqualByComparingTo("50");
  }

  @Test
  void missingListPermissionCannotReadNationalAggregates() {
    when(access.action(actor, "revenue:view")).thenThrow(new BusinessException(
        com.pluto.ndi.revenue.domain.RevenueError.forbidden()));
    assertThatThrownBy(() -> service.nationalSummary(actor)).isInstanceOf(BusinessException.class);
    verifyNoInteractions(mapper, contracts);
  }
}
