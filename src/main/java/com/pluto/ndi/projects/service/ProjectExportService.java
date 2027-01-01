package com.pluto.ndi.projects.service;

import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExportFormat;

import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.List;
import java.util.Set;
import com.pluto.ndi.projects.domain.ProjectExportField;
import com.pluto.ndi.shared.excel.ListColumnHiddenProvider;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.ExportFileDirectory;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectExportStatus;
import com.pluto.ndi.projects.domain.entity.ProjectExportDownloadEntity;
import com.pluto.ndi.projects.domain.entity.ProjectExportTaskEntity;
import com.pluto.ndi.projects.repository.ProjectExportDownloadRepository;
import com.pluto.ndi.projects.repository.ProjectExportTaskRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目导出任务的授权、状态与操作审计。 */
@Service
public class ProjectExportService {
    private final AuditWriter operationAudit;

    public static final int MAX_ROWS = 1000;
    private static final Duration RUN_TIMEOUT = Duration.ofMinutes(10);

    private final ProjectService projectService;
    private final IdentityDirectory identityDirectory;
    private final ProjectExportTaskRepository taskRepository;
    private final ProjectExportDownloadRepository downloadRepository;
    private final ExportFileDirectory files;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private ListColumnHiddenProvider hiddenProvider;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setHiddenProvider(ListColumnHiddenProvider hiddenProvider) {
        this.hiddenProvider = hiddenProvider;
    }

    public ProjectExportService(AuditWriter operationAudit, ProjectService projectService, IdentityDirectory identityDirectory,
                                ProjectExportTaskRepository taskRepository,
                                ProjectExportDownloadRepository downloadRepository,
                                ExportFileDirectory files, ObjectMapper objectMapper, Clock clock) {
        this.operationAudit = operationAudit;
        this.projectService = projectService;
        this.identityDirectory = identityDirectory;
        this.taskRepository = taskRepository;
        this.downloadRepository = downloadRepository;
        this.files = files;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Transactional
    public ProjectExportSummary submit(UUID actorId, ProjectQuery query) {
        return submit(actorId, query, null);
    }

    @Transactional
    public ProjectExportSummary submit(UUID actorId, ProjectQuery query, List<String> fields) {
        return submit(actorId, query, fields, ExportFormat.CSV);
    }

    @Transactional
    public ProjectExportSummary submit(UUID actorId, ProjectQuery query, List<String> fields, ExportFormat format) {
        var scope = currentScope(actorId);
        var selected = ProjectExportField.select(fields, hiddenFields()).stream().map(ProjectExportField::code).toList();
        var count = projectService.countProjects(scope, query);
        if (count > MAX_ROWS) {
            throw new BusinessException(ProjectErrorCode.EXPORT_TOO_LARGE);
        }
        var task = ProjectExportTaskEntity.pending(UUID.randomUUID(), actorId, scope,
                serialize(query, format), selected, Instant.now(clock));
        return ProjectExportSummary.from(taskRepository.save(task), format.extension());
    }

    @Transactional(readOnly = true)
    public List<FieldOption> fields(UUID actorId) {
        currentScope(actorId);
        return ProjectExportField.available(hiddenFields()).stream()
                .map(field -> new FieldOption(field.code(), field.label(), field.defaultSelected())).toList();
    }

    private Set<String> hiddenFields() {
        return hiddenProvider == null ? Set.of() : hiddenProvider.hiddenFields("PROJECTS");
    }

    public record FieldOption(String code, String label, boolean defaultSelected) { }

    @Transactional(readOnly = true)
    public ProjectExportSummary find(UUID actorId, UUID exportId) {
        var task = requireOwned(actorId, exportId);
        return ProjectExportSummary.from(task, snapshot(task).format().extension());
    }

    @Transactional
    public ProjectExportDownload download(UUID actorId, UUID exportId) {
        var task = requireOwned(actorId, exportId);
        if (task.status() != ProjectExportStatus.COMPLETED) {
            throw new BusinessException(ProjectErrorCode.EXPORT_NOT_READY);
        }
        verifyFields(ProjectExportField.select(task.selectedFields()));
        var format = snapshot(task).format();
        downloadRepository.save(ProjectExportDownloadEntity.create(exportId, actorId, Instant.now(clock)));
        return new ProjectExportDownload(() -> files.openExport(exportId, format),
                "projects-" + exportId + "." + format.extension(), format);
    }

    @Transactional
    public Optional<ExportWork> claimPending() {
        return taskRepository.findFirstByStatusOrderByRequestedAtAsc(ProjectExportStatus.PENDING)
                .map(task -> {
                    try {
                        var snapshot = snapshot(task);
                        var query = objectMapper.convertValue(snapshot.filter(), ProjectQuery.class).resumeExport();
                        var fields = ProjectExportField.select(task.selectedFields());
                        task.start(Instant.now(clock));
                        return new ExportWork(task.id(), task.requestedBy(), task.scope(), query, fields, snapshot.format());
                    } catch (RuntimeException exception) {
                        failed(task, "导出任务条件无效，请重新提交");
                        return null;
                    }
                });
    }

    @Transactional
    public void expireStale() {
        taskRepository.findFirstByStatusAndStartedAtBeforeOrderByStartedAtAsc(
                        ProjectExportStatus.RUNNING, Instant.now(clock).minus(RUN_TIMEOUT))
                .ifPresent(task -> failed(task, "导出处理超时，请重新提交"));
    }

    @Transactional
    public void complete(UUID exportId, int rowCount) {
        taskRepository.findLockedById(exportId)
                .filter(task -> task.status() == ProjectExportStatus.RUNNING)
                .ifPresent(task -> {
                    task.complete(rowCount, Instant.now(clock));
                    operationAudit.record(task.requestedBy(), "PROJECT_EXPORT", task.id(), "PROJECT_EXPORTED",
                            java.util.Map.of("count", rowCount, "format", snapshot(task).format().extension()));
                });
    }

    @Transactional
    public void fail(UUID exportId) {
        taskRepository.findLockedById(exportId)
                .filter(task -> task.status() == ProjectExportStatus.RUNNING)
                .ifPresent(task -> failed(task, "导出生成失败，请重新提交"));
    }

    private void failed(ProjectExportTaskEntity task, String reason) {
        task.fail(reason, Instant.now(clock));
        operationAudit.record(task.requestedBy(), "PROJECT_EXPORT", task.id(), "PROJECT_EXPORT_FAILED",
                java.util.Map.of("reason", reason));
    }

    public void verifyScope(ExportWork work) {
        verifyFields(work.fields());
        if (!work.scope().equals(currentScope(work.actorId()))) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
    }

    private void verifyFields(List<ProjectExportField> fields) {
        if (!ProjectExportField.available(hiddenFields()).containsAll(fields)) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
    }

    private ProjectExportTaskEntity requireOwned(UUID actorId, UUID exportId) {
        var task = taskRepository.findById(exportId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.EXPORT_NOT_FOUND));
        if (!task.requestedBy().equals(actorId) || !task.scope().equals(currentScope(actorId))) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
        return task;
    }

    private ProjectDataScope currentScope(UUID actorId) {
        return identityDirectory.findPermissionScope(actorId, "opportunities:export")
                .orElseThrow(com.pluto.ndi.identity.service.RolePermissionService::forbidden);
    }

    private String serialize(ProjectQuery query, ExportFormat format) {
        ObjectNode filter = objectMapper.valueToTree(query);
        return filter.put("_exportFormat", format.extension()).toString();
    }

    private record Snapshot(ObjectNode filter, ExportFormat format) {}

    private Snapshot snapshot(ProjectExportTaskEntity task) {
        try {
            var filter = objectMapper.readValue(task.filterJson(), ObjectNode.class);
            if (filter == null) throw new IllegalArgumentException("导出条件为空");
            var value = filter.remove("_exportFormat");
            return new Snapshot(filter, value == null ? ExportFormat.CSV : ExportFormat.parse(value.textValue()));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("项目导出条件无法解析", exception);
        }
    }

    /** 后台处理所需的最小任务快照。 */
    public record ExportWork(UUID id, UUID actorId, ProjectDataScope scope, ProjectQuery query,
                             List<ProjectExportField> fields, ExportFormat format) {
    }
}
