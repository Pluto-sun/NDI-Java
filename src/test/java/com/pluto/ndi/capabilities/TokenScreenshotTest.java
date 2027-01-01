package com.pluto.ndi.capabilities;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.pluto.ndi.documents.service.DocumentDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.identity.service.RolePermissionService;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.*;

class TokenScreenshotTest {
    private static final String TYPE = "AGENT_TOKEN_SCREENSHOT";
    private static final String EDIT = "capability.agents_live:edit";
    private final UUID actor = UUID.randomUUID(), agent = UUID.randomUUID(), token = UUID.randomUUID(),
            image = UUID.randomUUID(), province = UUID.randomUUID();
    private final GewuDeploymentService permissions = mock(GewuDeploymentService.class);
    private final NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
    private final DocumentDirectory documents = mock(DocumentDirectory.class);
    private final AuditWriter audit = mock(AuditWriter.class);
    private final IntelligenceService service = new IntelligenceService(
            permissions, null, jdbc, null, documents, Clock.systemUTC(), audit);
    private final Map<String, String> args = Map.of(
            "agent", agent.toString(), "token", token.toString(), "document", image.toString());

    @BeforeEach
    void editable() {
        when(permissions.scope(actor, EDIT)).thenReturn(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, province));
        when(jdbc.query(contains("FOR UPDATE"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<IntelligenceService.Entry>>any()))
                .thenReturn(List.of(new IntelligenceService.Entry(agent, province, null, 2, Instant.EPOCH, Map.of())));
        current(image);
        when(jdbc.queryForObject(contains("screenshot_id"), eq(Map.of("document", image.toString())), eq(Long.class)))
                .thenReturn(0L);
        when(documents.isUsable(TYPE, token, image, TYPE)).thenReturn(true);
        when(jdbc.update(contains("SET screenshot_id=NULL"), eq(args))).thenReturn(1);
    }

    private void current(UUID id) {
        when(jdbc.query(contains("FOR UPDATE"), eq(Map.of("agent", agent.toString())),
                org.mockito.ArgumentMatchers.<RowMapper<IntelligenceService.Token>>any()))
                .thenReturn(List.of(new IntelligenceService.Token(token, "2026-10", "123.4", id)));
    }

    private void reject(UUID target, int status) {
        var failure = assertThrows(BusinessException.class, () -> service.deleteScreenshot(actor, agent, target, image));
        assertEquals(status, failure.errorCode().status().value());
        verify(documents, never()).delete(anyString(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test void readOnly() {
        when(permissions.scope(actor, EDIT)).thenThrow(RolePermissionService.forbidden());
        reject(token, 403);
        verifyNoInteractions(jdbc);
    }

    @Test void otherProvince() {
        when(permissions.scope(actor, EDIT)).thenReturn(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, UUID.randomUUID()));
        reject(token, 403);
    }

    @Test void missingAgent() {
        when(jdbc.query(contains("FOR UPDATE"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<IntelligenceService.Entry>>any())).thenReturn(List.of());
        reject(token, 404);
    }

    @Test void failedReplacementPreservesExistingImage() {
        var replacement = UUID.randomUUID();
        when(permissions.scope(actor, "capability.agents_live:view"))
                .thenReturn(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, province));
        when(jdbc.query(contains("e.kind=:kind"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<IntelligenceService.Entry>>any()))
                .thenReturn(List.of(new IntelligenceService.Entry(agent, province, null, 2, Instant.EPOCH, Map.of())));
        var failure = new IllegalStateException("upload failed");
        when(documents.completeUpload(TYPE, token, actor, replacement)).thenThrow(failure);
        assertSame(failure, assertThrows(IllegalStateException.class,
                () -> service.complete(actor, agent, token, replacement)));
        verify(jdbc, never()).update(anyString(), anyMap());
        verify(documents, never()).delete(anyString(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test void anotherAgentsMonth() { reject(UUID.randomUUID(), 404); }
    @Test void staleImage() { current(UUID.randomUUID()); reject(token, 409); }
    @Test void repeatedDelete() { current(null); reject(token, 409); }
    @Test void wrongOwner() {
        when(documents.isUsable(TYPE, token, image, TYPE)).thenReturn(false);
        reject(token, 409);
        verify(jdbc, never()).update(anyString(), anyMap());
    }

    @Test void lostConditionalUpdate() {
        when(jdbc.update(contains("SET screenshot_id=NULL"), eq(args))).thenReturn(0);
        reject(token, 409);
    }

    @Test void sharedImageRemainsAvailable() {
        when(jdbc.queryForObject(contains("screenshot_id"), anyMap(), eq(Long.class))).thenReturn(1L);
        service.deleteScreenshot(actor, agent, token, image);
        verify(documents, never()).delete(anyString(), any(), any());
        verify(jdbc).update(contains("SET screenshot_id=NULL"), eq(args));
    }

    @Test void editorUnlinksOnlyExpectedImageAndAuditsIds() {
        service.deleteScreenshot(actor, agent, token, image);
        verify(jdbc).update(contains("AND screenshot_id=UUID_TO_BIN(:document)"), eq(args));
        verify(documents).delete(TYPE, token, image);
        verify(audit).record(actor, "MONTHLY_USAGE", token, "SCREENSHOT_DELETED",
                Map.of("agentId", agent, "documentId", image));
        verifyNoMoreInteractions(audit);
    }
}
