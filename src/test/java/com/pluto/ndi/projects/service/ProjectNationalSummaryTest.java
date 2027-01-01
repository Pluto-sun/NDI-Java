package com.pluto.ndi.projects.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.projects.repository.*;
import com.pluto.ndi.projects.mapper.ProjectTrendImportMapper;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class ProjectNationalSummaryTest {
  private final UUID actor = UUID.randomUUID();
  private final IdentityDirectory identities = mock(IdentityDirectory.class);
  private final ProjectDashboardRepository repository = mock(ProjectDashboardRepository.class);
  private final ProjectDashboardService service = new ProjectDashboardService(identities,
      mock(OrganizationDirectory.class), repository, mock(ProjectDashboardActivityRepository.class),
      mock(ProjectResponsiblePersonStore.class), mock(RegionAdcodeCatalog.class),
      mock(ProjectMonthlySnapshotRepository.class),
      Clock.fixed(Instant.parse("2026-12-16T00:00:00Z"), ZoneOffset.UTC), mock(ProjectTrendImportMapper.class), mock(com.pluto.ndi.identity.service.CockpitProvinces.class));

  @Test
  void listViewerGetsAnnualNationalAggregateWithoutCockpitPermission() {
    when(identities.findProjectActor(actor)).thenReturn(Optional.of(new ProjectActor(actor, null, null, true)));
    when(identities.hasPermission(actor, "opportunities:view")).thenReturn(true);
    when(repository.summarize(any(), any())).thenAnswer(call -> {
      assertThat(((ProjectDataScope) call.getArgument(0)).level()).isEqualTo(ProjectDataScope.Level.NATIONAL);
      return List.of();
    });
    var result = service.nationalSummary(actor);
    assertThat(result.from()).isEqualTo(YearMonth.of(2026, 1));
    assertThat(result.to()).isEqualTo(YearMonth.of(2026, 12));
    assertThat(result.current().projectCount()).isZero();
    assertThat(result.stages()).hasSize(4);
    verify(identities, never()).findPermissionScope(actor, "cockpit.projects:view");
  }

  @Test
  void missingListPermissionCannotReadNationalAggregate() {
    when(identities.findProjectActor(actor)).thenReturn(Optional.of(new ProjectActor(actor, null, null, true)));
    assertThatThrownBy(() -> service.nationalSummary(actor))
        .isInstanceOf(com.pluto.ndi.shared.web.BusinessException.class);
    verifyNoInteractions(repository);
  }
}
