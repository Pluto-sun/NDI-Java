package com.pluto.ndi.administration;

import com.pluto.ndi.administration.controller.RegisterDeletionController;
import com.pluto.ndi.administration.dto.RegisterDeletion.*;
import com.pluto.ndi.administration.service.RegisterDeletionService;
import com.pluto.ndi.capabilities.CapabilityRecordDeletion;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.projects.ProjectRecordDeletion;
import com.pluto.ndi.revenue.RevenueRecordDeletion;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class RecordDeletionTest {
    private final com.pluto.ndi.shared.audit.AuditWriter audit = org.mockito.Mockito.mock(com.pluto.ndi.shared.audit.AuditWriter.class);
    private final ActorPrincipal actor = new ActorPrincipal(UUID.randomUUID());
    private final Selected first = new Selected(new UUID(0, 1), 2L);
    private final Selected pending = new Selected(new UUID(0, 2), 3L);
    private final IdentityDirectory identities = mock(IdentityDirectory.class);
    private final RevenueRecordDeletion revenue = mock(RevenueRecordDeletion.class);
    private final ProjectRecordDeletion projects = mock(ProjectRecordDeletion.class);
    private final CapabilityRecordDeletion capability = mock(CapabilityRecordDeletion.class);
    private final RegisterDeletionService service =
            new RegisterDeletionService(audit, revenue, null, projects, null, capability);
    private final ApiResponseFactory responses = new ApiResponseFactory(Clock.systemUTC());
    private final RecordDeletionController admin = new RecordDeletionController(identities, service, responses);
    private final RegisterDeletionController business = new RegisterDeletionController(service, responses);

    @ParameterizedTest
    @EnumSource(value = Register.class, names = {"PROJECTS", "REVENUE", "AGENT_REVIEWS"})
    void bothRoutesRejectPending(Register register) {
        when(identities.isSystemAdministrator(actor.userId())).thenReturn(true);
        when(projects.deleteUnlessPending(actor.userId(), first.id(), 2)).thenReturn(true);
        when(revenue.deleteUnlessPending(actor.userId(), first.id(), 2)).thenReturn(true);
        when(capability.deleteReviewUnlessPending(actor.userId(), first.id(), 2)).thenReturn(true);
        var batch = new Batch(List.of(pending, first));
        for (var error : List.of(
                assertThrows(BusinessException.class, () -> business.delete(actor, register, batch)),
                assertThrows(BusinessException.class, () -> admin.delete(actor, register, batch)))) {
            assertThat(error.errorCode().status()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.errorCode().code()).isEqualTo("BATCH_DELETE_PENDING");
        }
    }

    @Test
    void multipleRowsProduceOneSummaryWithSelectedIds() {
        when(projects.deleteUnlessPending(eq(actor.userId()), any(), anyLong())).thenReturn(true);
        assertThat(service.delete(actor.userId(), Register.PROJECTS, List.of(first, pending))).isEqualTo(2);
        verify(audit, only()).record(eq(actor.userId()), eq("PROJECTS"), any(UUID.class), eq("BATCH_DELETED"),
                argThat(detail -> Integer.valueOf(2).equals(detail.get("count"))
                        && detail.get("batchId") instanceof UUID
                        && List.of(first.id(), pending.id()).equals(detail.get("records"))));
    }

    @Test
    void requiresOneToHundredExplicitVersionedRecords() {
        try (var factory = jakarta.validation.Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            var rows = java.util.stream.IntStream.range(0, 101)
                    .mapToObj(i -> new Selected(UUID.randomUUID(), 0L)).toList();
            for (int size : List.of(0, 101))
                assertThat(validator.validate(new Batch(rows.subList(0, size)))).isNotEmpty();
            for (int size : List.of(1, 100))
                assertThat(validator.validate(new Batch(rows.subList(0, size)))).isEmpty();
            assertThat(validator.validate(new Batch(null))).isNotEmpty();
            for (var invalid : List.of(new Selected(null, 0L), new Selected(first.id(), null),
                    new Selected(first.id(), -1L)))
                assertThat(validator.validate(new Batch(List.of(invalid)))).isNotEmpty();
        }
    }

    @Test
    void laterDomainFailureIsNotReportedAsPending() {
        var conflict = new BusinessException(new RegisterDeletionService.DeletionError(
                HttpStatus.CONFLICT, "VERSION_CONFLICT", "版本冲突"));
        when(revenue.deleteUnlessPending(actor.userId(), first.id(), 2)).thenReturn(true);
        when(revenue.deleteUnlessPending(actor.userId(), pending.id(), 3)).thenThrow(conflict);
        var error = assertThrows(BusinessException.class,
                () -> business.delete(actor, Register.REVENUE, new Batch(List.of(pending, first))));
        assertThat(error).isSameAs(conflict);
        verifyNoInteractions(audit);
        var order = inOrder(revenue);
        order.verify(revenue).deleteUnlessPending(actor.userId(), first.id(), 2);
        order.verify(revenue).deleteUnlessPending(actor.userId(), pending.id(), 3);
    }

    @Test
    void adminAccessIsRecheckedForEachProjectBatch() {
        when(identities.isSystemAdministrator(actor.userId())).thenReturn(true, false);
        when(projects.deleteUnlessPending(actor.userId(), first.id(), 2)).thenReturn(true);
        var batch = new Batch(List.of(first));
        assertThat(admin.delete(actor, Register.PROJECTS, batch).data()).isEqualTo(1);
        var error = assertThrows(BusinessException.class, () -> admin.delete(actor, Register.PROJECTS, batch));
        assertThat(error.errorCode().code()).isEqualTo("BATCH_DELETE_FORBIDDEN");
    }
}
