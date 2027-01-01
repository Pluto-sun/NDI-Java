package com.pluto.ndi.shared.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.audit.mapper.AuditEventMapper;
import java.time.Clock;
import com.pluto.ndi.identity.repository.UserAccountRepository;
import com.pluto.ndi.identity.service.IdentitySessionService;
import com.pluto.ndi.shared.security.AuthenticationProperties;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.security.crypto.password.PasswordEncoder;
import static org.mockito.Mockito.mock;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;

class AuditWriterTest {
    private final ObjectMapper json = new ObjectMapper();
    private Object[] values;
    private int count;
    private final AuditWriter writer = new AuditWriter(new AuditEventMapper(new JdbcTemplate() {
        @Override public int update(String sql, Object... args) {
            values = args;
            return ++count;
        }
    }), json, Clock.systemUTC());

    @Test void nestedWorkDoesNotEmitRowsOrLeakAfterFailure() {
        var id = UUID.randomUUID();
        Runnable child = () -> writer.record(null, "PROJECT", id, "CREATE", Map.of());
        assertThatThrownBy(() -> AuditWriter.aggregate(() -> {
            child.run();
            AuditWriter.aggregate(child);
            throw new IllegalArgumentException();
        })).isInstanceOf(IllegalArgumentException.class);
        assertThat(count).isZero();
        child.run();
        assertThat(count).isOne();
    }

    @Test void summaryCountsLinkedWritesWithoutPersistingChildDetails() {
        var effects = AuditWriter.aggregate(() -> {
            for (int i = 0; i < 50; i++)
                writer.record(null, "REVENUE_ENTRY", UUID.randomUUID(), "REVENUE_CREATED", Map.of());
            writer.record(null, "FORMAL_PROJECT", UUID.randomUUID(), "REVENUE_SYNC_CREATE", Map.of());
        });
        assertThat(effects).containsExactlyInAnyOrderEntriesOf(Map.of("REVENUE_CREATED", 50, "REVENUE_SYNC_CREATE", 1));
        assertThat(count).isZero();
    }

    @Test void independentTransactionCanRecordWhileOuterRowsAreAggregated() {
        org.springframework.transaction.support.TransactionSynchronizationManager.initSynchronization();
        try {
            AuditWriter.aggregate(() -> {
                var marker = org.springframework.transaction.support.TransactionSynchronizationManager.getSynchronizations().getFirst();
                marker.suspend();
                writer.record(null, "PROJECT_EXPORT", null, "PROJECT_EXPORT_FAILED", Map.of());
                marker.resume();
                writer.record(null, "PROJECT", null, "CREATE", Map.of());
            });
            assertThat(count).isOne();
            assertThat(values[8]).isEqualTo("EXPORT");
            assertThat(values[9]).isEqualTo("FAILURE");
        } finally {
            org.springframework.transaction.support.TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test void restorationUsesTheSameMaskingWithoutAnApplicationDatabase() throws Exception {
        var detail = json.readTree(AuditWriter.restoreDetail("password=unsafe", "abc", 2, 3));
        assertThat(detail.get("operator").asText()).isEqualTo("***");
        assertThat(detail.get("invalidatedLoginCount").asInt()).isEqualTo(2);
        assertThat(count).isZero();
    }

    @Test void sanitizesBeforeBindingEvenForObjectsAndEncodedJson() throws Exception {
        record Payload(String apiKey, String name) {}
        writer.record(null, "PROJECT", UUID.randomUUID(), "BENCHMARK", Map.of(
                "after", true, "items", List.of(Map.of("PaSS_Word", "unsafe"), new Payload("unsafe","保留")),
                "text", "{\"cookie\":\"unsafe\"}", "link", "https://local/?X-Amz-Signature=unsafe",
                "note", "Authorization: Bearer unsafe", "nested", Map.of("session-id", "unsafe")));
        var detail = json.readTree((String) values[5]);
        assertThat(detail.toString()).doesNotContain("unsafe").contains("保留");
        assertThat(detail.path("after").asBoolean()).isTrue();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "2001:db8::1, 10.0.0.1 | 192.0.2.1 | 127.0.0.1 | 2001:db8::1",
            "999.0.0.1, 192.0.2.2 | 192.0.2.1 | 127.0.0.1 | 192.0.2.1",
            "localhost | ::1%eth0 | 127.0.0.1 | 127.0.0.1",
            "127.1 | [::1] | 000.0.0.1 |",
            "01.2.3.4 | 10.1.2.3:8080 | ::1 | ::1",
            "1111111111111111111111111111111111111111111111111111 | invalid | invalid |"
    })
    void bindsOnlyValidatedFirstHop(String forwarded, String real, String remote, String expected) {
        var request = new MockHttpServletRequest();
        request.addHeader("X-Forwarded-For", forwarded);
        request.addHeader("X-Real-IP", real);
        request.setRemoteAddr(remote);
        var previous = RequestContextHolder.getRequestAttributes();
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            writer.record(null, "PROJECT", null, "BENCHMARK", Map.of());
            assertThat(values[7]).isEqualTo("BENCHMARK");
            assertThat(values[12]).isEqualTo(expected);
        } finally {
            RequestContextHolder.setRequestAttributes(previous);
        }
    }

    @Test void limitsSamplesAndUnicodeWithoutInvalidJson() throws Exception {
        writer.record(null, "ACCOUNT_IMPORT", UUID.randomUUID(), "ACCOUNT_IMPORT_COMPLETED",
                Map.of("records", java.util.Collections.nCopies(200, "sample"), "note", "😀".repeat(2048)));
        var detail = json.readTree((String) values[5]);
        assertThat(detail.get("records").size()).isLessThan(30);
        assertThat(detail.get("note").asText()).isEqualTo("😀".repeat(1024));
        assertThat(values[7]).isEqualTo("ACCOUNT");
        assertThat(values[8]).isEqualTo("IMPORT");
        assertThat(values[12]).isNull();
    }

    @Test void failedLoginKeepsOnlyAttemptAndReasonWithoutSessionMetadata() throws Exception {
        var service = new IdentitySessionService(mock(UserAccountRepository.class), null, null,
                mock(PasswordEncoder.class), new AuthenticationProperties(AuthenticationProperties.Mode.SESSION, 8, true),
                writer, Clock.systemUTC(), null);
        try (var ignored = org.slf4j.MDC.putCloseable("requestId", "not-retained")) {
            assertThatThrownBy(() -> service.login("  missing  ", "unsafe")).isInstanceOf(BusinessException.class);
        }
        assertThat(count).isOne();
        assertThat(values[4]).isEqualTo("IDENTITY_LOGIN_FAILED");
        assertThat(json.readTree((String) values[5])).isEqualTo(json.valueToTree(Map.of("reason", "INVALID_CREDENTIALS")));
        assertThat(values[9]).isEqualTo("FAILURE");
        assertThat(values[11]).isEqualTo("missing");
        for (int i : new int[]{1, 3, 13, 14, 15, 16}) assertThat(values[i]).isNull();
    }

    @Test void scrubsStructuredSecretsFromSummaryAndTargetAsWellAsDetails() {
        writer.record(null, "PROJECT", null, "EDIT", Map.of("summary", "secret_key=unsafe",
                "targetLabel", "ndi_session=unsafe", "data", List.of("JSESSIONID=unsafe", "X-Amz-Signature=unsafe"),
                "sign-key", "unsafe", "access_token", "unsafe", "密 钥", "unsafe"));
        assertThat(java.util.Arrays.toString(values)).doesNotContain("unsafe");
    }
}
