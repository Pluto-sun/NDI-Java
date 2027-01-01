package com.pluto.ndi.revenue.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.formal.service.FormalGewuReport;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.reporting.CockpitYear;
import com.pluto.ndi.shared.reporting.DashboardSummary;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class RevenueNationalSummaryTest {
  private final com.pluto.ndi.identity.service.CockpitProvinces cockpit = mock(com.pluto.ndi.identity.service.CockpitProvinces.class);
  private final UUID actor = UUID.randomUUID();
  private final RevenueAccessService access = mock(RevenueAccessService.class);
  private final RevenueMapper mapper = mock(RevenueMapper.class);
  private final FormalGewuReport contracts = mock(FormalGewuReport.class);
  private final RevenueAnnualOverviewService service = new RevenueAnnualOverviewService(
      access, mapper, contracts, new RegionAdcodeCatalog(new ObjectMapper()),
      Clock.fixed(Instant.parse("2026-12-16T00:00:00Z"), ZoneOffset.UTC), cockpit);

  @Test
  void listPermissionLoadsNationwideTotalsWithoutCockpitOrProjectPermission() {
    var local = new RevenueAccessService.Access(
        new ProjectUser(actor, "地市用户", UUID.randomUUID(), UUID.randomUUID(), List.of("CITY_REPORTER")),
        false, false, false, true);
    when(access.action(actor, "revenue:view")).thenReturn(local);
    when(mapper.annualRecognitions(any(), eq(2026))).thenAnswer(call -> {
      assertThat(((RevenueAccessService.Access) call.getArgument(0)).national()).isTrue();
      return List.of(
          new RevenueMapper.AnnualRecognition(12, "网络化", "A", "项目1", null, "gd", "广东省", new BigDecimal("100").movePointRight(4), null),
          new RevenueMapper.AnnualRecognition(12, "数字化", "B", "项目2", "数科", null, null, new BigDecimal("60").movePointRight(4), null),
          new RevenueMapper.AnnualRecognition(12, "网络化", "C", "冲减", null, "gd", "广东省", new BigDecimal("-20").movePointRight(4), null));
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
        new RevenueMapper.AnnualRecognition(12, "数字化", "A", "已映射", "数科", "gd", "广东省", new BigDecimal("50").movePointRight(4), null)));
    var result = service.nationalSummary(actor);
    assertThat(result.total().total()).isEqualByComparingTo("50");
    assertThat(result.nationalProvinces().getFirst().total().total()).isEqualByComparingTo("50");
  }

  @Test
  void selectedCityUsesOnlyTheGrantedRowsAndKeepsUnclassifiedInTotal() {
    var gd = UUID.randomUUID();
    var local = new RevenueAccessService.Access(
        new ProjectUser(actor, "地市", gd, UUID.randomUUID(), List.of("CITY_REPORTER"), List.of(UUID.randomUUID())),
        false, false, false, true);
    when(access.action(actor, "cockpit.revenue:view")).thenReturn(local);
    when(cockpit.view(false, Set.of(gd))).thenReturn(
        new com.pluto.ndi.identity.service.CockpitProvinces.View(List.of("广东省"), "广东省", gd));
    when(contracts.load(actor, YearMonth.of(2026, 12), gd)).thenReturn(new FormalGewuReport.Result(
        com.pluto.ndi.identity.service.ProjectDataScope.Level.CITY, List.of()));
    when(contracts.productRules()).thenReturn(new com.pluto.ndi.formal.service.FormalProductRules(Map.of()));
    when(mapper.annualRecognitions(local, YearMonth.of(2026, 12), gd)).thenReturn(List.of(
        new RevenueMapper.AnnualRecognition(1, "数字化", "A", "格物", "数科", gd.toString(), "广东省",
            new BigDecimal("1.000000000000001"), "格物未映射"),
        new RevenueMapper.AnnualRecognition(2, null, "B", "历史", null, gd.toString(), "广东省", BigDecimal.ONE, null)));
    var result = service.load(actor);
    assertThat(result.nationalProvinces()).hasSize(1);
    var bar = result.nationalProvinces().getFirst();
    assertThat(bar.total().total()).isEqualByComparingTo("0.0002000000000000001");
    assertThat(new ObjectMapper().valueToTree(bar).at("/products/gewu").textValue()).isEqualTo("0.0001000000000000001");
    assertThat(bar.products().net5g()).isEqualByComparingTo("0");
    verify(mapper, never()).annualRecognitions(any(), anyInt());
  }

  @Test
  void gewuAggregatesSignedProjectsWithoutRoundingOrMatchingAnnualRevenueByName() {
    var local = new RevenueAccessService.Access(
        new ProjectUser(actor, "地市用户", UUID.randomUUID(), UUID.randomUUID(), List.of("CITY_REPORTER")),
        false, false, false, true);
    when(access.action(actor, "cockpit.revenue:view")).thenReturn(local);
    when(cockpit.view(false, Set.of(local.user().provinceId()))).thenReturn(
        new com.pluto.ndi.identity.service.CockpitProvinces.View(List.of("广东省"), null, null));
    when(contracts.load(actor, YearMonth.of(2026, 12), null)).thenReturn(new FormalGewuReport.Result(
        com.pluto.ndi.identity.service.ProjectDataScope.Level.CITY, List.of(
            new FormalGewuReport.Contract("A", "gd", "广东省", BigDecimal.ONE,
                new BigDecimal("0.1234567890123456789"), false, List.of()),
            new FormalGewuReport.Contract("B", "gd", "广东省", BigDecimal.ONE,
                new BigDecimal("-0.1234567890123456788"), false, List.of()),
            new FormalGewuReport.Contract("C", "gd", "广东省", BigDecimal.ONE,
                BigDecimal.ZERO, false, List.of()))));
    var result = service.load(actor);
    assertThat(result.gewu().signedCount()).isEqualTo(3);
    assertThat(result.gewu().recognizedCount()).isEqualTo(2);
    assertThat(result.gewu().recognizedAmount()).isEqualByComparingTo("0.0000000000000000001");
    assertThat(result.gewu().amountGap()).isEqualByComparingTo("2.9999999999999999999");
    assertThat(new ObjectMapper().valueToTree(result.gewu()).path("recognizedAmount").asText())
        .isEqualTo("0.0000000000000000001");
  }

  @Test
  void missingListPermissionCannotReadNationalAggregates() {
    when(access.action(actor, "revenue:view")).thenThrow(new BusinessException(
        com.pluto.ndi.revenue.domain.RevenueError.forbidden()));
    assertThatThrownBy(() -> service.nationalSummary(actor)).isInstanceOf(BusinessException.class);
    verifyNoInteractions(mapper, contracts);
  }

  @Test void shanghaiRolloverAndStrictSingleYear() {
    var clock = Clock.fixed(Instant.parse("2026-12-31T16:00:00Z"), ZoneOffset.UTC);
    assertThat(CockpitYear.resolve(clock, null).end()).isEqualTo(YearMonth.of(2027, 1));
    assertThat(CockpitYear.resolve(clock, List.of("2026")).end()).isEqualTo(YearMonth.of(2026, 12));
    for (var invalid : List.of(List.of(""), List.of(" 2026"), List.of("0000"), List.of("123"),
            List.of("20261"), List.of("2026", "2026"), List.of("20a6"))) {
      assertThatThrownBy(() -> CockpitYear.resolve(clock, invalid)).isInstanceOf(BusinessException.class);
    }
  }

  @Test void historicalOverviewUsesSelectedYearForNationalExceptionAndScopedContracts() {
    var local = new RevenueAccessService.Access(
        new ProjectUser(actor, "地市", UUID.randomUUID(), UUID.randomUUID(), List.of("CITY_REPORTER")),
        false, false, false, true);
    when(access.action(actor, "cockpit.revenue:view")).thenReturn(local);
    when(cockpit.view(false, Set.of(local.user().provinceId()))).thenReturn(
        new com.pluto.ndi.identity.service.CockpitProvinces.View(List.of("广东省"), null, null));
    var end = YearMonth.of(2025, 12);
    when(contracts.load(actor, end, null)).thenReturn(new FormalGewuReport.Result(
        com.pluto.ndi.identity.service.ProjectDataScope.Level.CITY, List.of()));
    when(contracts.years(actor, null)).thenReturn(List.of(2024));
    when(mapper.recognitionYears(any(), isNull())).thenReturn(List.of(2025));
    var result = service.load(actor, List.of("2025"));
    assertThat(result.year()).isEqualTo(2025);
    assertThat(result.currentMonth()).isEqualTo(12);
    assertThat(result.availableYears()).containsExactly(2026, 2025, 2024);
    verify(mapper).annualRecognitions(local, end, null);
    verify(mapper).annualRecognitions(argThat(a -> a.national()), eq(end), isNull());
  }

  @Test void legacyAnnualDashboardHasScopedOptionsAndMonthBounds() {
    var local = new RevenueAccessService.Access(
        new ProjectUser(actor, "地市", UUID.randomUUID(), UUID.randomUUID(), List.of("CITY_REPORTER")),
        false, false, false, true);
    when(access.action(actor, "cockpit.revenue:view")).thenReturn(local);
    when(cockpit.view(false, Set.of(local.user().provinceId()))).thenReturn(
        new com.pluto.ndi.identity.service.CockpitProvinces.View(List.of("广东省"), null, null));
    when(mapper.dashboardYears(local, null)).thenReturn(List.of(2024, 2026));
    var range = new DashboardSummary.MonthRange("2024-01-01", "2024-12-01");
    when(mapper.dashboard(local, range, null)).thenReturn(DashboardSummary.amounts(List.of(), List.of()));
    var result = service.dashboard(actor, List.of("2024"));
    assertThat(result.availableYears()).containsExactly(2026, 2024);
    assertThat(result.summary().count()).isZero();
    assertThat(new ObjectMapper().valueToTree(result).has("count")).isTrue();
  }
}
