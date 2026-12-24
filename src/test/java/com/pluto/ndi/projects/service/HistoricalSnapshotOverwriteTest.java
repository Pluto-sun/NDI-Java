package com.pluto.ndi.projects.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.projects.mapper.ProjectTrendImportMapper;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository.MonthSummary;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.ImportModels.Batch;
import com.pluto.ndi.shared.imports.ImportModels.RealSnapshotConflict;
import com.pluto.ndi.shared.imports.ImportModels.Row;
import com.pluto.ndi.shared.imports.TabularImportEngine.ConfirmOptions;
import com.pluto.ndi.shared.web.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

class HistoricalSnapshotOverwriteTest {

    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REPORTER = UUID.randomUUID();
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-06-15T00:00:00Z"), ZoneOffset.UTC);

    private IdentityDirectory identities;
    private ProjectMonthlySnapshotRepository snapshots;
    private ProjectTrendImportMapper supplements;
    private AuditWriter audit;
    private HistoricalSnapshotImport service;

    @BeforeEach
    void setUp() {
        identities = mock(IdentityDirectory.class);
        snapshots = mock(ProjectMonthlySnapshotRepository.class);
        supplements = mock(ProjectTrendImportMapper.class);
        audit = mock(AuditWriter.class);
        when(identities.findProjectUser(ADMIN))
                .thenReturn(Optional.of(new ProjectUser(ADMIN, "管理员", null, null, List.of("SYSTEM_ADMIN"))));
        when(identities.findProjectUser(REPORTER))
                .thenReturn(Optional.of(new ProjectUser(REPORTER, "填报员", null, null, List.of("CITY_REPORTER"))));
        service = new HistoricalSnapshotImport(
                null,
                mock(JdbcTemplate.class),
                null,
                new ObjectMapper(),
                CLOCK,
                audit,
                mock(OrganizationDirectory.class),
                identities,
                snapshots,
                supplements);
    }

    private Row row(int number, String month, String status) {
        return new Row(
                number,
                status,
                "[]",
                null,
                "{\"快照月份\":\"" + month + "\"}",
                0L,
                null);
    }

    @Test
    void enrichPreviewBatchReturnsSortedRealSnapshotConflictsWithSummary() {
        var m1 = YearMonth.of(2025, 11);
        var m2 = YearMonth.of(2025, 12);
        when(snapshots.protectsRealMonth(m1, false)).thenReturn(true);
        when(snapshots.protectsRealMonth(m2, false)).thenReturn(false);
        when(snapshots.monthSummary(m1, false)).thenReturn(new MonthSummary(3L, new BigDecimal("245.5")));

        var batch = new Batch(
                UUID.randomUUID(),
                "PREVIEWED",
                3,
                3,
                0,
                0,
                0,
                null,
                List.of(row(2, "2025-12", "READY"), row(3, "2025-11", "READY"), row(4, "bad-month", "FAILED")));

        var enriched = service.enrichPreviewBatch(ADMIN, batch);
        assertThat(enriched.realSnapshotConflicts())
                .containsExactly(new RealSnapshotConflict("2025-11", 3L, "245.50"));
    }

    @Test
    void beforeConfirmRejectsMissingConfirmationOrMismatchedMonthsOrNonAdmin() {
        var batchId = UUID.randomUUID();
        var m = YearMonth.of(2025, 10);
        when(snapshots.protectsRealMonth(m, true)).thenReturn(true);
        var rows = List.of(row(2, "2025-10", "READY"));

        assertThatThrownBy(() -> service.beforeConfirm(
                        REPORTER, batchId, rows, Set.of(2), new ConfirmOptions(null, true, List.of("2025-10"))))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).errorCode().status().value()).isEqualTo(403));

        assertThatThrownBy(() -> service.beforeConfirm(
                        ADMIN, batchId, rows, Set.of(2), new ConfirmOptions(null, false, List.of("2025-10"))))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).errorCode().status().value()).isEqualTo(400));

        assertThatThrownBy(() -> service.beforeConfirm(
                        ADMIN, batchId, rows, Set.of(2), new ConfirmOptions(null, true, List.of("2025-09"))))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).errorCode().status().value()).isEqualTo(400));

        verify(snapshots, never()).deleteMonthSnapshots(any());
    }

    @Test
    void confirmedOverwriteDeletesRealSnapshotsAndAuditsBeforeAndAfterSummary() {
        var batchId = UUID.randomUUID();
        var m = YearMonth.of(2025, 10);
        when(snapshots.protectsRealMonth(m, true)).thenReturn(true);
        when(snapshots.monthSummary(m, true)).thenReturn(new MonthSummary(2L, new BigDecimal("320.1")));
        var activation = new LinkedHashMap<String, Object>();
        activation.put("month", "2025-10");
        activation.put("previousDataset", "");
        activation.put("dataset", ProjectTrendImportMapper.datasetId(batchId, m).toString());
        activation.put("source", "IMPORTED_SUPPLEMENT");
        activation.put("afterRecordCount", 4L);
        activation.put("afterTotalAmount", "510.00");
        when(supplements.activate(batchId, m)).thenReturn(activation);

        var rows = List.of(row(2, "2025-10", "READY"));
        var options = new ConfirmOptions(null, true, List.of("2025-10"));
        var context = service.beforeConfirm(ADMIN, batchId, rows, Set.of(2), options);
        verify(snapshots).lockControl();
        verify(snapshots).deleteMonthSnapshots(m);
        verify(supplements).begin(eq(batchId), eq(m), eq(ADMIN), any(Instant.class));

        service.afterConfirm(ADMIN, batchId, rows, Set.of(2), options, context);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(audit).record(
                eq(ADMIN),
                eq("PROJECT_TREND_IMPORT"),
                eq(ProjectTrendImportMapper.datasetId(batchId, m)),
                eq("HISTORICAL_TREND_MONTH_REPLACED"),
                captor.capture());
        assertThat(captor.getValue())
                .containsEntry("overwriteRealSnapshot", true)
                .containsEntry("month", "2025-10")
                .containsEntry("beforeRecordCount", 2L)
                .containsEntry("beforeTotalAmount", "320.10")
                .containsEntry("afterRecordCount", 4L)
                .containsEntry("afterTotalAmount", "510.00");
    }
}
