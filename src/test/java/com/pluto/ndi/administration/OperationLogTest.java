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
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pluto.ndi.shared.audit.AuditLabels;
import com.pluto.ndi.shared.audit.AuditReader;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;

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
    private final UUID recordId = UUID.randomUUID();
    private final UUID forbidden = UUID.randomUUID();
    private static final String CODE = "NDI-20261231-ABCD1234";
    private final ObjectMapper json = new ObjectMapper();
    private final List<UUID> reads = new java.util.ArrayList<>();
    private final OperationLogService service = new OperationLogService(access, logs, audit, clock,
            List.of(new AuditReader("PROJECT", (user, id) -> {
                assertThat(user).isEqualTo(actor);
                reads.add(id);
                if (id.equals(forbidden)) throw new BusinessException(SecurityErrorCode.FORBIDDEN);
                if (id.equals(new UUID(0, 0))) throw new BusinessException(com.pluto.ndi.shared.web.CommonErrorCode.NOT_FOUND);
                if (!id.equals(recordId)) throw new IllegalStateException("internal");
                return Map.of("name", "第二次修改");
            }, (code, occurred) -> CODE.equals(code) && clock.instant().equals(occurred) ? recordId : null),
                    new AuditReader("PRODUCTION_PLAN", (user, id) -> {
                        if (!user.equals(actor) || !id.equals(recordId)) throw new BusinessException(SecurityErrorCode.FORBIDDEN);
                        return Map.of("projectName", "当前排产");
                    })));
    private final OperationLogRow row = new OperationLogRow(actor, clock.instant(), " =1", "+cmd", "@角色",
            "ADMIN", "EXPORT", "-cmd", "SUCCESS", "含\"引号,\n换行", null, "PROJECT", actor, "PROJECT_CREATED");

    @Test void translatesOnlyExactCodesAndKeepsTheOriginalSummary() {
        var item = new OperationLogRow(actor, clock.instant(), null, null, null, "OPPORTUNITY", "CREATE",
                "P-12", "SUCCESS", "PROJECT_CREATED 12 条", null, "PROJECT", actor, "PROJECT_CREATED");
        assertThat(item.displaySummary()).isEqualTo("创建商机 12 条");
        assertThat(item.summary()).isEqualTo("PROJECT_CREATED 12 条");
        assertThat(item.resourceLabel()).isEqualTo("商机");
        assertThat(row.displaySummary()).isEqualTo(row.summary());
    }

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
        assertThat(csv).contains("事件 ID", "业务记录 ID", "商机", actor.toString(), "' =1", "'-cmd", "含\"\"引号,\n换行").containsPattern("2027-01-01 00:00:00");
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

    private OperationLogRow.Detail lookup(String type, UUID id, String target, String event, ObjectNode detail) {
        when(access.isSystemAdministrator(actor)).thenReturn(true);
        var log = new OperationLogRow(actor, clock.instant(), null, null, null, "OPPORTUNITY", "UPDATE",
                target, "SUCCESS", event, null, type, id, event);
        when(logs.detail(actor)).thenReturn(Optional.of(new OperationLogRow.Detail(log, null, actor, detail)));
        return service.detail(actor, actor.toString());
    }

    @Test void currentReadUsesResourceIdAndKeepsHistoricalDataSeparate() throws Exception {
        var result = lookup("PROJECT", recordId, forbidden.toString(), "PROJECT_PROFILE_UPDATED",
                json.createObjectNode().put("name", "首次修改"));
        assertThat(reads).containsExactly(recordId);
        assertThat(result.currentRecords().getFirst().data()).isEqualTo(Map.of("name", "第二次修改"));
        assertThat(result.detail().path("name").asText()).isEqualTo("首次修改");
        var wire = json.readTree(json.findAndRegisterModules().writeValueAsBytes(result));
        assertThat(wire.path("id").asText()).isEqualTo(actor.toString());
        assertThat(wire.path("resourceId").asText()).isEqualTo(recordId.toString());
        assertThat(wire.path("displaySummary").asText()).isEqualTo("更新商机资料");
    }

    @Test void ambiguousLabelUnknownResourceAndTaskIdNeverResolve() {
        assertThat(lookup("PROJECT", null, recordId.toString(), "PROJECT_CREATED", json.createObjectNode()).currentRecords()).isEmpty();
        assertThat(lookup("UNKNOWN", recordId, "P1", "PROJECT_CREATED", json.createObjectNode()).currentRecords()).isEmpty();
        assertThat(lookup("PROJECT", recordId, "P1", "IMPORT_TASK_UPLOADED", json.createObjectNode()).currentRecords()).isEmpty();
        assertThat(reads).isEmpty();
    }

    @Test void batchAuthorizesEachIdAndDoesNotReturnDeniedRows() {
        var payload = json.createObjectNode().put("importedRows", 3);
        payload.putArray("records").add(forbidden.toString()).add("1-2-3-4-5").add(recordId.toString());
        var result = lookup("PROJECT_IMPORT", actor, null, "PROJECT_IMPORT_COMPLETED", payload);
        assertThat(reads).containsExactly(forbidden, recordId);
        assertThat(result.currentRecords()).hasSize(1);
        assertThat(result.detail().toString()).doesNotContain(forbidden.toString()).contains(recordId.toString());
        assertThat(result.detail().path("importedRows").asInt()).isEqualTo(3);
        assertThat(result.lookupFailed()).isFalse();
        assertThat(payload.path("records")).hasSize(3);
    }

    @Test void totalsAloneNeverBecomeRecordsOrHistory() {
        var result = lookup("PROJECT_IMPORT", recordId, null, "PROJECT_IMPORT_COMPLETED", json.createObjectNode().put("count", 8));
        assertThat(result.currentRecords()).isEmpty();
        assertThat(result.detail().size()).isOne();
        assertThat(reads).isEmpty();
    }

    @Test void unexpectedFailureIsRetryableAndKeepsLog() {
        var result = lookup("PROJECT", actor, null, "PROJECT_CREATED", json.createObjectNode());
        assertThat(result.lookupFailed()).isTrue();
        assertThat(result.currentRecords()).isEmpty();
        assertThat(result.row().id()).isEqualTo(actor);
    }

    @Test void dictionaryPreservesUnknownCodesAndDoesNotTranslateFragments() {
        assertThat(AuditLabels.resource("NEW_TYPE")).isEqualTo("NEW_TYPE");
        assertThat(AuditLabels.summary("NEW_CODE", null)).isEqualTo("NEW_CODE");
        assertThat(AuditLabels.summary("EDIT", "EDIT P-112 已修改")).isEqualTo("EDIT P-112 已修改");
        assertThat(AuditLabels.eventsMatching("创建商机")).contains("PROJECT_CREATED");
        assertThat(AuditLabels.resourcesMatching("商机")).contains("PROJECT");
    }

    @Test void onlyMatchingCreationEvidenceAllowsNumberFallback() {
        var history = json.createObjectNode().put("projectNo", CODE);
        assertThat(lookup("PROJECT", null, CODE, "PROJECT_CREATED", history).currentRecords()).hasSize(1);
        assertThat(lookup("PROJECT", null, CODE, "PROJECT_CONVERTED", history).currentRecords()).isEmpty();
        assertThat(lookup("PROJECT", null, CODE, "PROJECT_CREATED", json.createObjectNode()).currentRecords()).isEmpty();
        assertThat(lookup("PROJECT", null, "other", "PROJECT_CREATED", history).currentRecords()).isEmpty();
        assertThat(lookup("PROJECT", forbidden, CODE, "PROJECT_CREATED", history).currentRecords()).isEmpty();
        assertThat(reads).containsExactly(recordId, forbidden);
    }

    @Test void reusableFormalNumbersAreNotIdsEvenWhenUuidShaped() {
        var payload = json.createObjectNode().put("count", 2);
        payload.putArray("records").add(recordId.toString()).add("P-11");
        var result = lookup("FORMAL_PROJECT", actor, null, "BATCH_IMPORT", payload);
        assertThat(result.currentRecords()).isEmpty();
        assertThat(result.detail().has("records")).isFalse();
        assertThat(result.detail().path("count").asInt()).isEqualTo(2);
    }

    @Test void currentUnavailableForDeniedAndDeletedObjects() {
        for (UUID id : List.of(forbidden, new UUID(0, 0))) {
            var result = lookup("PROJECT", id, null, "PROJECT_CREATED", json.createObjectNode());
            assertThat(result.currentRecords()).isEmpty();
            assertThat(result.lookupFailed()).isFalse();
            assertThat(result.row().resourceId()).isEqualTo(id);
        }
    }

    @Test void tabularImportKeepsOnlyAuthorizedHistoricalRowNumbers() {
        var payload = json.createObjectNode().put("importedRows", 2);
        var records = payload.putArray("records");
        records.addObject().put("row", 2).put("id", forbidden.toString());
        records.addObject().put("row", 4).put("id", recordId.toString());
        var result = lookup("PRODUCTION_IMPORT", actor, null, "PRODUCTION_IMPORT_COMPLETED", payload);
        assertThat(result.currentRecords()).extracting(OperationLogRow.Current::resourceId).containsExactly(recordId);
        assertThat(result.detail().at("/records/0/row").asInt()).isEqualTo(4);
        assertThat(result.detail().toString()).doesNotContain(forbidden.toString());
    }

    @Test void sameKeywordPredicateAndBindingsReachCountPageAndExportBeforeLimit() {
        var jdbc = mock(NamedParameterJdbcTemplate.class);
        var mapper = new OperationLogMapper(jdbc, json);
        var filter = OperationLogFilter.parse(Map.of("keyword", "商机"), clock);
        when(jdbc.queryForObject(anyString(), any(SqlParameterSource.class), eq(Long.class))).thenReturn(32L);
        var page = mapper.page(filter, 1, 20);
        assertThat(page.totalElements()).isEqualTo(32);
        assertThat(page.totalPages()).isEqualTo(2);
        mapper.rows(filter, 10001, 0);
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        var bindings = org.mockito.ArgumentCaptor.forClass(SqlParameterSource.class);
        verify(jdbc).queryForObject(sql.capture(), bindings.capture(), eq(Long.class));
        verify(jdbc, times(2)).query(sql.capture(), bindings.capture(), org.mockito.ArgumentMatchers.<RowMapper<OperationLogRow>>any());
        String count = sql.getAllValues().getFirst();
        String predicate = count.substring(count.indexOf("WHERE"));
        assertThat(predicate).contains("LOCATE(:keyword,e.target_label)", "LOCATE(:keyword,BIN_TO_UUID(e.resource_id))",
                "LOCATE(:keyword,e.summary)", "LOCATE(:keyword,e.event_type)", "LOCATE(:keyword,e.client_ip)",
                "IN (:resources)", "IN (:events)");
        for (String statement : sql.getAllValues().subList(1, 3)) {
            assertThat(statement).containsSubsequence(predicate, "ORDER BY", "LIMIT");
        }
        for (var params : bindings.getAllValues()) {
            assertThat(params.getValue("keyword")).isEqualTo("商机");
            assertThat(params.getValue("resources")).isEqualTo(AuditLabels.resourcesMatching("商机"));
            assertThat(params.getValue("events")).isEqualTo(AuditLabels.eventsMatching("商机"));
        }
    }
}
