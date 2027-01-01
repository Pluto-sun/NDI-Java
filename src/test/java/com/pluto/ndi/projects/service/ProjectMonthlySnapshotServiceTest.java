package com.pluto.ndi.projects.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.Mockito.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.projects.domain.ProjectCategoryTotals;
import com.pluto.ndi.projects.repository.ProjectIndustryReferenceRepository;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository.Event;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository.Snapshot;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;

class ProjectMonthlySnapshotServiceTest {
    @Test
    void generatesBothProvinceOnlyAndCitySnapshotsAtShanghaiMonthBoundary() {
        var snapshots = mock(ProjectMonthlySnapshotRepository.class);
        var organizations = mock(OrganizationDirectory.class);
        var now = Instant.parse("2026-12-31T16:05:00Z");
        var month = YearMonth.of(2026, 12);
        var province = UUID.randomUUID();
        var city = UUID.randomUUID();
        var first = UUID.randomUUID();
        var second = UUID.randomUUID();
        when(snapshots.activationMonth()).thenReturn(month);
        when(snapshots.lastCompletedMonth()).thenReturn(Optional.empty()).thenReturn(Optional.of(month));
        when(snapshots.projectIdsThrough(month)).thenReturn(List.of(first, second));
        when(snapshots.eventsThrough(first, month)).thenReturn(List.of(baseline(first, month, province, null)));
        when(snapshots.eventsThrough(second, month)).thenReturn(List.of(baseline(second, month, province, city)));
        when(organizations.findCityNames(List.of(city))).thenReturn(Map.of(city, "广州"));
        var service = new ProjectMonthlySnapshotService(snapshots, null, null, organizations,
                mock(ProjectIndustryReferenceRepository.class), null, null, Clock.fixed(now, ZoneOffset.UTC),
                mock(PlatformTransactionManager.class), null);

        service.generateDue();

        verify(organizations).findCityNames(List.of(city));
        var rows = ArgumentCaptor.forClass(Snapshot.class);
        verify(snapshots, times(2)).insert(rows.capture(), eq(now));
        assertThat(rows.getAllValues()).extracting(Snapshot::projectId, Snapshot::month, Snapshot::provinceId,
                Snapshot::cityId, Snapshot::cityName).containsExactlyInAnyOrder(
                tuple(first, month, province, null, null),
                tuple(second, month, province, city, "广州"));
        verify(snapshots).complete(month);
    }

    private Event baseline(UUID project, YearMonth month, UUID province, UUID city) {
        return new Event(project, month, Instant.parse("2026-12-15T00:00:00Z"), "BASELINE", project,
                "项目创建或导入", true, province, city, null, "INITIAL", BigDecimal.ONE, ProjectCategoryTotals.zero());
    }
}
