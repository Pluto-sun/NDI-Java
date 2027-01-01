package com.pluto.ndi.administration;

import static org.assertj.core.api.Assertions.*;

import com.pluto.ndi.administration.dto.OperationLogFilter;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.*;
import java.util.Map;
import java.util.Collections;
import java.util.UUID;
import static org.mockito.Mockito.*;
import com.pluto.ndi.administration.dto.OperationLogRow;
import com.pluto.ndi.administration.mapper.OperationLogMapper;
import com.pluto.ndi.administration.service.OperationLogService;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.security.SystemAdminAccess;
import org.junit.jupiter.api.Test;

class OperationLogTest {
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-31T16:00:00Z"), ZoneOffset.UTC);

    @Test void thirtyBeijingCalendarDaysAndExplicitOpenBounds() {
        var period = OperationLogFilter.parse(Map.of(), clock);
        assertThat(period.start()).isEqualTo(Instant.parse("2026-12-02T16:00:00Z"));
        assertThat(period.end()).isEqualTo(Instant.parse("2027-01-01T16:00:00Z"));
        var all = OperationLogFilter.parse(Map.of("allTime", "true"), clock);
        assertThat(all.start()).isNull();
        assertThat(all.end()).isNull();
        assertThat(OperationLogFilter.parse(Map.of("from", "2025-01-01"), clock).end()).isNull();
        assertThat(OperationLogFilter.parse(Map.of("to", "2025-01-01"), clock).start()).isNull();
    }

    @Test void rejectsInvalidFilterCombinations() {
        for (var query : java.util.List.of(Map.of("from", "2026-02-29"), Map.of("from", "2026-12-02", "to", "2026-12-01"),
                Map.of("allTime", "true", "to", "2026-01-01"), Map.of("module", "BAD"), Map.of("actionType", "BAD"),
                Map.of("result", "BAD"), Map.of("keyword", "x".repeat(257)), Map.of("actor", "x".repeat(129)))) {
            assertThatThrownBy(() -> OperationLogFilter.parse(query, clock)).isInstanceOf(BusinessException.class);
        }
    }

    private final UUID actor = UUID.randomUUID();
    private final SystemAdminAccess access = mock(SystemAdminAccess.class);
    private final OperationLogMapper logs = mock(OperationLogMapper.class);
    private final AuditWriter audit = mock(AuditWriter.class);
    private final OperationLogService service = new OperationLogService(access, logs, audit, clock);
    private final OperationLogRow row = new OperationLogRow(actor, clock.instant(), " =1", "+cmd", "@角色",
            "ADMIN", "EXPORT", "-cmd", "SUCCESS", "含\"引号,\n换行", null);

    @Test void revokedRoleBlocksAllThreeCalls() {
        for (var call : java.util.List.<org.assertj.core.api.ThrowableAssert.ThrowingCallable>of(
                () -> service.list(actor, Map.of()), () -> service.detail(actor, actor.toString()),
                () -> service.export(actor, Map.of()))) {
            assertThatThrownBy(call).isInstanceOfSatisfying(BusinessException.class,
                    e -> assertThat(e.errorCode().code()).isEqualTo("AUTH_FORBIDDEN"));
        }
        verifyNoInteractions(logs, audit);
    }

    @Test void invalidParametersAndMissingDetailsNeverProduceAuditEvents() {
        when(access.isSystemAdministrator(actor)).thenReturn(true);
        for (var call : java.util.List.<org.assertj.core.api.ThrowableAssert.ThrowingCallable>of(
                () -> service.list(actor, Map.of("page", "-1")), () -> service.list(actor, Map.of("size", "101")),
                () -> service.detail(actor, "1-2-3-4-5"), () -> service.export(actor, Map.of("from", "invalid")))) {
            assertThatThrownBy(call).isInstanceOfSatisfying(BusinessException.class,
                    e -> assertThat(e.errorCode().code()).isEqualTo("COMMON_VALIDATION_FAILED"));
        }
        verifyNoInteractions(logs, audit);
        assertThatThrownBy(() -> service.detail(actor, actor.toString())).isInstanceOfSatisfying(BusinessException.class,
                e -> assertThat(e.errorCode().code()).isEqualTo("COMMON_NOT_FOUND"));
        verifyNoInteractions(audit);
    }

    @Test void exportLimitIsInclusiveAndAuditedExactlyOnce() {
        when(access.isSystemAdministrator(actor)).thenReturn(true);
        when(logs.rows(OperationLogFilter.parse(Map.of(), clock), 10001, 0)).thenReturn(Collections.nCopies(10000, row));
        String csv = new String(service.export(actor, Map.of()), java.nio.charset.StandardCharsets.UTF_8);
        assertThat(csv).contains("' =1", "'-cmd", "含\"\"引号,\n换行").containsPattern("2027-01-01 00:00:00");
        assertThat(csv.split("\r\n")).hasSize(10001);
        verify(audit).record(eq(actor), eq("OPERATION_LOG"), isNull(), eq("CSV_EXPORTED"),
                argThat(detail -> Integer.valueOf(10000).equals(detail.get("count"))));
        verifyNoMoreInteractions(audit);
    }

    @Test void emptyExportHasHeaderAndOneAudit() {
        when(access.isSystemAdministrator(actor)).thenReturn(true);
        assertThat(new String(service.export(actor, Map.of()), java.nio.charset.StandardCharsets.UTF_8).lines().count()).isOne();
        verify(audit).record(eq(actor), eq("OPERATION_LOG"), isNull(), eq("CSV_EXPORTED"), anyMap());
        verifyNoMoreInteractions(audit);
    }

    @Test void oversizedExportFailsWithoutAudit() {
        when(access.isSystemAdministrator(actor)).thenReturn(true);
        when(logs.rows(any(), eq(10001), eq(0L))).thenReturn(Collections.nCopies(10001, row));
        assertThatThrownBy(() -> service.export(actor, Map.of())).isInstanceOfSatisfying(BusinessException.class,
                e -> assertThat(e.errorCode().code()).isEqualTo("OPERATION_LOG_EXPORT_LIMIT"));
        verifyNoInteractions(audit);
    }
}
