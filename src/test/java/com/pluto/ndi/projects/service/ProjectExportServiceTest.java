package com.pluto.ndi.projects.service;

import com.pluto.ndi.projects.dto.ProjectExportSubmission;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.ExportFileDirectory;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.projects.domain.ProjectExportStatus;
import com.pluto.ndi.projects.domain.entity.ProjectExportTaskEntity;
import com.pluto.ndi.shared.excel.ExportFormat;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.repository.ProjectExportDownloadRepository;
import com.pluto.ndi.projects.repository.ProjectExportTaskRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;

class ProjectExportServiceTest {
    private final com.pluto.ndi.shared.audit.AuditWriter audit = org.mockito.Mockito.mock(com.pluto.ndi.shared.audit.AuditWriter.class);

    @Test
    void rejectsMoreThanOneThousandRowsBeforeTaskCreation() {
        var actorId = UUID.randomUUID();
        var provinceId = UUID.randomUUID();
        var cityId = UUID.randomUUID();
        var scope = new ProjectDataScope(ProjectDataScope.Level.CITY, cityId);
        var query = ProjectQuery.all();
        var projectService = mock(ProjectService.class);
        var identity = mock(IdentityDirectory.class);
        var tasks = mock(ProjectExportTaskRepository.class);
        when(identity.findPermissionScope(actorId, "opportunities:export"))
                .thenReturn(Optional.of(scope));
        when(projectService.countProjects(scope, query)).thenReturn(1001L);
        var service = new ProjectExportService(audit, projectService, identity, tasks,
                mock(ProjectExportDownloadRepository.class), mock(ExportFileDirectory.class),
                new ObjectMapper(), Clock.fixed(Instant.parse("2026-10-20T00:00:00Z"), ZoneOffset.UTC));

        var failure = catchThrowable(() -> service.submit(actorId, query));

        assertThat(((BusinessException) failure).errorCode()).isEqualTo(ProjectErrorCode.EXPORT_TOO_LARGE);
        verify(tasks, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void filtersHiddenFieldsAndRejectsExportingHiddenField() {
        var actorId = UUID.randomUUID();
        var scope = new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null);
        var projectService = mock(ProjectService.class);
        var identity = mock(IdentityDirectory.class);
        var tasks = mock(ProjectExportTaskRepository.class);
        when(identity.findPermissionScope(actorId, "opportunities:export"))
                .thenReturn(Optional.of(scope));
        var service = new ProjectExportService(audit, projectService, identity, tasks,
                mock(ProjectExportDownloadRepository.class), mock(ExportFileDirectory.class),
                new ObjectMapper(), Clock.fixed(Instant.parse("2026-10-20T00:00:00Z"), ZoneOffset.UTC));
        service.setHiddenProvider(listId -> "PROJECTS".equals(listId) ? java.util.Set.of("co-creation-benchmark", "location") : java.util.Set.of());

        var options = service.fields(actorId);
        assertThat(options).extracting(ProjectExportService.FieldOption::code)
                .doesNotContain("coCreationBenchmark", "province", "city")
                .contains("projectName", "customerName");

        var failure = catchThrowable(() -> service.submit(actorId, ProjectQuery.all(), java.util.List.of("projectName", "coCreationBenchmark")));
        assertThat(((BusinessException) failure).errorCode()).isEqualTo(ProjectErrorCode.INVALID_EXPORT_FIELDS);
        verify(tasks, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void blocksPreviouslyAuthorizedDownloadsAfterColumnsAreHidden() {
        var actor = UUID.randomUUID();
        var scope = ProjectDataScope.provinces(java.util.Set.of(UUID.randomUUID(), UUID.randomUUID()),
                UUID.randomUUID(), UUID.randomUUID());
        var tasks = mock(ProjectExportTaskRepository.class);
        var identity = mock(IdentityDirectory.class);
        when(identity.findPermissionScope(actor, "opportunities:export")).thenReturn(Optional.of(scope));
        var downloads = mock(ProjectExportDownloadRepository.class);
        var service = new ProjectExportService(audit, mock(ProjectService.class), identity, tasks,
                downloads, mock(ExportFileDirectory.class), new ObjectMapper(), Clock.systemUTC());
        var task = ProjectExportTaskEntity.pending(
                UUID.randomUUID(), actor, scope, "{}", java.util.List.of("city"), Instant.now());
        task.start(Instant.now());
        task.complete(1, Instant.now());
        when(tasks.findById(task.id())).thenReturn(Optional.of(task));
        service.setHiddenProvider(id -> java.util.Set.of("location"));
        var failure = catchThrowable(() -> service.download(actor, task.id()));
        assertThat(failure).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) failure).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);
        org.mockito.Mockito.verifyNoInteractions(downloads);
    }

    @Test
    void claimsFlatSnapshotAndDownloadsOnlyItsDeclaredFormat() throws Exception {
        var actor = UUID.randomUUID();
        var scope = new ProjectDataScope(ProjectDataScope.Level.CITY, UUID.randomUUID());
        var tasks = mock(ProjectExportTaskRepository.class);
        var identity = mock(IdentityDirectory.class);
        when(identity.findPermissionScope(actor, "opportunities:export")).thenReturn(Optional.of(scope));
        var mapper = new ObjectMapper().findAndRegisterModules();
        var files = mock(ExportFileDirectory.class);
        var service = new ProjectExportService(audit, mock(ProjectService.class), identity, tasks,
                mock(ProjectExportDownloadRepository.class), files, mapper, Clock.systemUTC());
        com.fasterxml.jackson.databind.node.ObjectNode filter = mapper.valueToTree(ProjectQuery.all());
        filter.put("_exportFormat", "xlsx");
        var task = ProjectExportTaskEntity.pending(
                UUID.randomUUID(), actor, scope, filter.toString(), Instant.now());
        when(tasks.findFirstByStatusOrderByRequestedAtAsc(ProjectExportStatus.PENDING))
                .thenReturn(Optional.of(task));
        when(tasks.findById(task.id())).thenReturn(Optional.of(task));
        when(tasks.findLockedById(task.id())).thenReturn(Optional.of(task));
        var work = service.claimPending().orElseThrow();
        assertThat(work.query()).isEqualTo(ProjectQuery.all());
        assertThat(work.format()).isEqualTo(ExportFormat.XLSX);
        service.verifyScope(work);
        service.setHiddenProvider(id -> java.util.Set.of("name"));
        assertThat(catchThrowable(() -> service.verifyScope(work))).isInstanceOf(BusinessException.class);
        service.setHiddenProvider(id -> java.util.Set.of());
        when(identity.findPermissionScope(actor, "opportunities:export")).thenReturn(Optional.empty());
        assertThat(catchThrowable(() -> service.verifyScope(work))).isInstanceOf(BusinessException.class);
        when(identity.findPermissionScope(actor, "opportunities:export")).thenReturn(Optional.of(scope));
        service.complete(task.id(), 1);
        service.complete(task.id(), 1);
        service.fail(task.id());
        verify(audit).record(actor, "PROJECT_EXPORT", task.id(), "PROJECT_EXPORTED", java.util.Map.of("count", 1, "format", "xlsx"));
        org.mockito.Mockito.verifyNoMoreInteractions(audit);
        assertThat(service.download(actor, task.id()).fileName()).isEqualTo("projects-" + task.id() + ".xlsx");
    }

    @Test
    void submissionDistinguishesMissingFormatFromNullDuplicatesAndInvalidValues() throws Exception {
        var mapper = new ObjectMapper().findAndRegisterModules();
        assertThat(mapper.readValue("{}", ProjectExportSubmission.class).format().extension()).isEqualTo("csv");
        var request = mapper.readValue("""
                {"format":"xlsx","selectedFields":["name"],"filter":{"stageMode":"all"}}
                """, ProjectExportSubmission.class);
        assertThat(request.format().extension()).isEqualTo("xlsx");
        assertThat(request.request().fields()).containsExactly("name");
        assertThat(request.request().toQuery().stages()).isEmpty();
        for (var raw : java.util.List.of("null", "\"\"", "\"CSV\"", "[\"xlsx\"]", "\"xlsx\",\"format\":\"csv\"")) {
            var failure = catchThrowable(() -> mapper.readValue("{\"format\":" + raw + "}", ProjectExportSubmission.class));
            assertThat(failure).isInstanceOfAny(BusinessException.class, com.fasterxml.jackson.core.JsonProcessingException.class);
        }
    }

    @Test
    void invalidSnapshotFailsInIsolationAndLegacyTaskRetainsCsv() {
        var actor = UUID.randomUUID();
        var scope = new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null);
        var tasks = mock(ProjectExportTaskRepository.class);
        var identity = mock(IdentityDirectory.class);
        when(identity.findPermissionScope(actor, "opportunities:export")).thenReturn(Optional.of(scope));
        var mapper = new ObjectMapper().findAndRegisterModules();
        var service = new ProjectExportService(audit, mock(ProjectService.class), identity, tasks,
                mock(ProjectExportDownloadRepository.class), mock(ExportFileDirectory.class), mapper, Clock.systemUTC());
        var broken = ProjectExportTaskEntity.pending(UUID.randomUUID(), actor, scope, "{\"_exportFormat\":null}", Instant.now());
        var legacy = ProjectExportTaskEntity.pending(UUID.randomUUID(), actor, scope,
                mapper.valueToTree(ProjectQuery.all()).toString(), Instant.now());
        when(tasks.findFirstByStatusOrderByRequestedAtAsc(ProjectExportStatus.PENDING))
                .thenReturn(Optional.of(broken)).thenReturn(Optional.of(legacy));
        when(tasks.findById(legacy.id())).thenReturn(Optional.of(legacy));
        assertThat(service.claimPending()).isEmpty();
        assertThat(broken.status()).isEqualTo(ProjectExportStatus.FAILED);
        assertThat(service.claimPending().orElseThrow().format()).isEqualTo(ExportFormat.CSV);
        when(tasks.findLockedById(legacy.id())).thenReturn(Optional.of(legacy));
        verify(audit).record(actor, "PROJECT_EXPORT", broken.id(), "PROJECT_EXPORT_FAILED",
                java.util.Map.of("reason", "导出任务条件无效，请重新提交"));
        service.complete(legacy.id(), 0);
        assertThat(service.find(actor, legacy.id()).format()).isEqualTo("csv");
        assertThat(service.download(actor, legacy.id()).fileName()).endsWith(".csv");
    }
}
