package com.pluto.ndi.production.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.production.mapper.ProductionPlanMapper;
import com.pluto.ndi.revenue.RevenueSchedulingReport;
import com.pluto.ndi.shared.reporting.DashboardSummary.MonthRange;
import com.pluto.ndi.shared.reporting.SchedulingOverviewSource;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;

class SchedulingOverviewServiceTest {
  private final com.pluto.ndi.identity.service.CockpitProvinces cockpit = mock(com.pluto.ndi.identity.service.CockpitProvinces.class);
  private final UUID actor = UUID.randomUUID();
  private final ProductionAccessService access = mock(ProductionAccessService.class);
  private final ProductionPlanMapper plans = mock(ProductionPlanMapper.class);
  private final RevenueSchedulingReport revenue = mock(RevenueSchedulingReport.class);
  private final SchedulingOverviewService service = new SchedulingOverviewService(
      access, plans, revenue, new RegionAdcodeCatalog(new ObjectMapper()), cockpit);

  @Test
  void annualCockpitPreservesScopeAndDoesNotForceUnassignedAmountsIntoProvinces() {
    var local = new ProductionAccessService.Access(
        new ProjectDataScope(ProjectDataScope.Level.PROVINCE, UUID.randomUUID()), false);
    when(access.cockpit(actor)).thenReturn(local);
    when(cockpit.view(local.scope())).thenReturn(
        new com.pluto.ndi.identity.service.CockpitProvinces.View(List.of("广东省"), null, null));
    var range = MonthRange.parse("2026-01", "2026-12");
    when(plans.schedulingOverview(local, range)).thenReturn(new SchedulingOverviewSource(2, List.of(
        group("gd", "广东省", "100"), group(null, "具体组织", "60"))));
    when(revenue.load(actor, range)).thenReturn(new RevenueSchedulingReport.Result(false,
        new SchedulingOverviewSource(1, List.of(group("gd", "广东省", "80")))));

    var result = service.load(actor, "2026-01", "2026-12");
    assertThat(result.productionScope()).isEqualTo("PROVINCE");
    assertThat(result.provinces()).hasSize(31);
    assertThat(result.provinces().getFirst().name()).isEqualTo("广东省");
    assertThat(result.total().planned()).isEqualTo("160");
    assertThat(result.provinces().getFirst().total().planned()).isEqualTo("100");
    verify(plans).schedulingOverview(local, range);
  }

  private SchedulingOverviewSource.Group group(String id, String name, String amount) {
    return new SchedulingOverviewSource.Group(LocalDate.of(2026, 1, 1), id, name,
        Map.of("网络化", new BigDecimal(amount)));
  }

  @Test
  void nationalSummaryRequiresListPermissionAndUsesIndependentNationalReport() {
    var local = new ProductionAccessService.Access(
        new ProjectDataScope(ProjectDataScope.Level.PROVINCE, UUID.randomUUID()), false);
    when(access.require(actor)).thenReturn(local);
    when(plans.schedulingOverview(any(), any())).thenAnswer(call -> {
      assertThat(((ProductionAccessService.Access) call.getArgument(0)).scope().level())
          .isEqualTo(ProjectDataScope.Level.NATIONAL);
      return new SchedulingOverviewSource(0, List.of());
    });
    when(revenue.nationalForProduction(eq(actor), any())).thenReturn(
        new RevenueSchedulingReport.Result(true, new SchedulingOverviewSource(0, List.of())));
    var result = service.nationalSummary(actor);
    assertThat(result.total().planned()).isEqualTo("0");
    assertThat(result.total().rate()).isNull();
    assertThat(result.provinces()).hasSize(31);
    verify(access, never()).cockpit(actor);
    verify(revenue, never()).load(eq(actor), any());
  }

  @Test
  void nationalSummaryRejectsMissingListPermissionBeforeReadingData() {
    when(access.require(actor)).thenThrow(com.pluto.ndi.identity.service.RolePermissionService.forbidden());
    assertThatThrownBy(() -> service.nationalSummary(actor))
        .isInstanceOf(com.pluto.ndi.shared.web.BusinessException.class);
    verifyNoInteractions(plans, revenue);
  }
}
