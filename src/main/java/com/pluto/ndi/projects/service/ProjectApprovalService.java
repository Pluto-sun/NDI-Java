package com.pluto.ndi.projects.service;

import com.pluto.ndi.shared.audit.AuditWriter;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.UUID;
import java.util.List;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectApprovalPermissions;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.ApprovalNotificationKind;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.domain.ProjectChangeField;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalActionEntity;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalRequestEntity;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalFieldChange;
import com.pluto.ndi.projects.domain.entity.ProjectChangeEventEntity;
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.domain.entity.ProjectStageMilestoneEntity;
import com.pluto.ndi.projects.repository.ProjectApprovalActionRepository;
import com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository;
import com.pluto.ndi.projects.repository.ProjectCategoryAmountRepository;
import com.pluto.ndi.projects.repository.ProjectChangeEventRepository;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.projects.repository.ProjectStageMilestoneRepository;
import com.pluto.ndi.shared.web.BusinessException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目审批与正式数据生效边界。 */
@Service
public class ProjectApprovalService {
    private final AuditWriter operationAudit;

    private final IdentityDirectory identityDirectory;
    private final ApprovalPolicyService approvalPolicies;
    private final ProjectRepository projectRepository;
    private final ProjectCategoryAmountRepository categoryAmountRepository;
    private final ProjectApprovalRequestRepository approvalRepository;
    private final ProjectApprovalActionRepository actionRepository;
    private final ProjectStageMilestoneRepository milestoneRepository;
    private final ProjectChangeEventRepository eventRepository;
    private final ProjectStageService stageService;
    private final ProjectApprovalNotificationService notificationService;
    private final ProjectMonthlySnapshotService monthlySnapshots;
    private final ProjectDuplicateService duplicates;
    private final ProjectCityWriteLock cityWriteLock;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final ProjectInactivityService inactivity;
    private final ProjectMajorChangeFields fieldChanges;
    private final EntityManager entityManager;
    private final ProjectAccessService projectAccess;

    public ProjectApprovalService(AuditWriter operationAudit,
            IdentityDirectory identityDirectory, ApprovalPolicyService approvalPolicies,
            ProjectRepository projectRepository,
            ProjectCategoryAmountRepository categoryAmountRepository,
            ProjectApprovalRequestRepository approvalRepository,
            ProjectApprovalActionRepository actionRepository,
            ProjectStageMilestoneRepository milestoneRepository,
            ProjectChangeEventRepository eventRepository, ProjectStageService stageService,
            ProjectApprovalNotificationService notificationService,
            ProjectMonthlySnapshotService monthlySnapshots,
            ProjectDuplicateService duplicates, ProjectCityWriteLock cityWriteLock,
            ObjectMapper objectMapper, Clock clock, ProjectInactivityService inactivity,
            ProjectMajorChangeFields fieldChanges, EntityManager entityManager, ProjectAccessService projectAccess
    ) {
        this.operationAudit = operationAudit;
        this.identityDirectory = identityDirectory;
        this.approvalPolicies = approvalPolicies;
        this.projectRepository = projectRepository;
        this.categoryAmountRepository = categoryAmountRepository;
        this.approvalRepository = approvalRepository;
        this.actionRepository = actionRepository;
        this.milestoneRepository = milestoneRepository;
        this.eventRepository = eventRepository;
        this.stageService = stageService;
        this.notificationService = notificationService;
        this.monthlySnapshots = monthlySnapshots;
        this.duplicates = duplicates;
        this.cityWriteLock = cityWriteLock;
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.inactivity = inactivity;
        this.fieldChanges = fieldChanges;
        this.entityManager = entityManager;
        this.projectAccess = projectAccess;
    }

    @Transactional
    public ApprovalSummary submitMajorChange(UUID actorId, UUID projectId, MajorChangeCommand command) {
        var project = lockedProject(projectId);
        var actor = enabledActor(actorId);
        if (command == null || command.changeType() == null || command.initiatorLevel() == null
                || !identityDirectory.canInitiateMajorChange(
                        actor, project.provinceId(), project.cityId(), command.initiatorLevel())) {
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        }
        if (ProjectStage.TERMINATED.name().equals(project.currentStageCode())) {
            throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
        }
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requireNoPending(
                approvalRepository.existsByProjectIdAndStatus(projectId, ApprovalStatus.PENDING),
                () -> new BusinessException(ProjectErrorCode.PENDING_APPROVAL_EXISTS));
        var reason = requiredText(command.reason(), 2000);
        var changes = command.changeType() == MajorChangeType.FIELD_CHANGES
                ? fieldChanges.validate(project, command.items()) : List.<ProjectApprovalFieldChange>of();
        validateChange(project, command);
        var at = Instant.now(clock);
        var opType = ProjectApprovalPermissions.majorChangeOperationType(command.initiatorLevel());
        if (approvalPolicies.isExempt(actorId, opType)) {
            var request = buildMajorChangeRequest(actorId, actorId, project, command, changes, reason, at);
            if (request.proposedProjectName() != null) {
                cityWriteLock.lock(project.cityId());
                if ("STRONG_DUPLICATE".equals(duplicates.candidates(project.cityId(),
                        request.proposedProjectName(), project.id()).status())) {
                    throw new BusinessException(ProjectErrorCode.APPROVAL_VERSION_CONFLICT);
                }
            }
            monthlySnapshots.ensureBaseline(project);
            var before = projectSnapshot(project);
            applyChange(project, request, actorId, at);
            project.recordOpportunityDate(at);
            projectRepository.saveAndFlush(project);
            if (request.changeType() == MajorChangeType.FIELD_CHANGES && project.versionNo() == request.baseVersion()) {
                entityManager.lock(project, LockModeType.PESSIMISTIC_FORCE_INCREMENT);
            }
            request.finish(ApprovalStatus.APPROVED, actorId, null, at);
            approvalRepository.save(request);
            eventRepository.save(approvedEvent(project, request, before, actorId, at));
            monthlySnapshots.recordApproved(project, request, at);
            inactivity.resolveAfterActivity(project, actorId, at);
            actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
            actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "APPROVED", actorId, at, null));
            operationAudit.record(actorId, "PROJECT", projectId, "MAJOR_CHANGE_APPLIED", java.util.Map.of("requestId", request.id()));
            return ApprovalSummary.from(request);
        }
        var snapshot = approvalPolicies.resolvePolicySnapshot(actorId, opType);
        var approverId = resolveApproverId(actorId, opType, command.approverId(), snapshot, project);
        var request = buildMajorChangeRequest(actorId, approverId, project, command, changes, reason, at);
        request.freezeApproverPolicy(approvalPolicies.toJson(snapshot));
        approvalRepository.save(request);
        actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
            notificationService.submitted(request, snapshot.accountIds(), at);
        } else {
            notificationService.submitted(request, at);
        }
        operationAudit.record(actorId, "PROJECT_APPROVAL", request.id(), "MAJOR_CHANGE_SUBMITTED", java.util.Map.of("projectId", projectId));
        return ApprovalSummary.from(request);
    }

    private ProjectApprovalRequestEntity buildMajorChangeRequest(
            UUID actorId, UUID approverId, ProjectEntity project, MajorChangeCommand command,
            List<ProjectApprovalFieldChange> changes, String reason, Instant at) {
        return command.changeType() == MajorChangeType.FIELD_CHANGES
                ? ProjectApprovalRequestEntity.majorChangeFields(command.initiatorLevel(), actorId, approverId,
                        project, changes, reason, at)
                : ProjectApprovalRequestEntity.majorChange(
                        command.changeType(), command.initiatorLevel(), actorId, approverId,
                        project,
                        command.targetStage() == null ? null : command.targetStage().name(),
                        command.projectName() == null ? null : command.projectName().trim(), command.totalAmount(), reason, at
                );
    }

    private UUID resolveApproverId(
            UUID actorId, ApprovalOperationType opType, UUID requestedApproverId,
            ApproverPolicySnapshot snapshot, ProjectEntity project) {
        if (snapshot == null || snapshot.isEmpty()) {
            throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
        }
        if (requestedApproverId != null) {
            if (!approvalPolicies.canApprove(
                    requestedApproverId, opType, snapshot, project.provinceId(), project.cityId(), actorId)) {
                throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
            }
            return requestedApproverId;
        }
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
            return snapshot.accountIds().getFirst();
        }
        throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
    }

    @Transactional(readOnly = true)
    public ApprovalSummary findApproval(UUID actorId, UUID requestId) {
        if (!identityDirectory.hasPermission(actorId, "approvals:view"))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        var request = approvalRepository.findById(requestId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.APPROVAL_NOT_FOUND));
        var project = projectRepository.findById(request.projectId())
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        boolean canReview = request.status() == ApprovalStatus.PENDING && canDecide(actorId, project, request);
        boolean readable = canReview || identityDirectory.findPermissionScope(actorId, "approvals:view")
                .filter(scope -> scope.contains(project.provinceId(), project.cityId())).isPresent();
        if (!readable)
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return ApprovalSummary.from(request, canReview);
    }

    @Transactional
    public ApprovalSummary withdraw(UUID actorId, UUID requestId) {
        return withdrawWorkflow(actorId, requestId, null);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public ApprovalSummary withdrawWorkflow(UUID actorId, UUID requestId, ApprovalOperationType source) {
        var request = lockApproval(requestId).request();
        if (!actorId.equals(request.initiatorId())) {
            throw new BusinessException(ProjectErrorCode.APPROVAL_FORBIDDEN);
        }
        if (source != null && source != ProjectApprovalPermissions.operationType(
                request.requestType(), request.initiatorLevel()))
            throw new IllegalArgumentException("商机审批来源不匹配");
        requirePending(request);
        // The initiator may cancel their own request after reassignment, without recovering project reads.
        if (!identityDirectory.hasPermission(actorId, "opportunities:edit"))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        var at = Instant.now(clock);
        stageService.releaseConversion(request);
        request.finish(ApprovalStatus.WITHDRAWN, null, at);
        actionRepository.save(ProjectApprovalActionEntity.create(requestId, "WITHDRAWN", actorId, at, null));
        notificationService.finished(request, ApprovalNotificationKind.WITHDRAWN, at);
        decisionAudit(actorId, request, "WITHDRAWN");
        return ApprovalSummary.from(request);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public ApprovalSummary decide(UUID actorId, UUID requestId, boolean approved, String opinion) {
        return decideWorkflow(actorId, requestId, approved, opinion, null);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public ApprovalSummary decideWorkflow(UUID actorId, UUID requestId, boolean approved, String opinion,
            ApprovalOperationType source) {
        var locked = lockApproval(requestId);
        requirePending(locked.request());
        var request = locked.request();
        var project = locked.project();
        if (source != null) {
            var snapshot = approvalPolicies.fromJson(request.approverPolicyJson());
            boolean legacy = snapshot == null || snapshot.isEmpty();
            if (source != ProjectApprovalPermissions.operationType(request.requestType(), request.initiatorLevel())
                    || legacy && identityDirectory.findPermissionScope(actorId, "approvals:view")
                            .filter(scope -> scope.contains(project.provinceId(), project.cityId())).isEmpty()) {
                throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
            }
        }
        if (!canDecide(actorId, project, request)) {
            if (actorId.equals(request.approverId())) {
                throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
            }
            throw new BusinessException(ProjectErrorCode.APPROVAL_FORBIDDEN);
        }
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requireOpinion(approved, opinion,
                () -> new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE));
        var at = Instant.now(clock);
        if (approved && ("SIGNED".equals(request.targetStageCode()) || "COLLECTION".equals(request.targetStageCode())))
            throw new BusinessException(ProjectErrorCode.RETIRED_STAGE);
        if (approved && request.isConversion() && (project.versionNo() != request.baseVersion()
                || !project.currentStageCode().equals(request.fromStageCode())))
            throw new BusinessException(ProjectErrorCode.VERSION_CONFLICT);
        if (!request.isConversion() && project.versionNo() != request.baseVersion()
                || approved && request.changeType() == MajorChangeType.FIELD_CHANGES && fieldChanges.conflicts(project, request)
                || approved && "STAGE_ADVANCEMENT".equals(request.requestType())
                && stageService.hasBusinessConflict(project, request)) {
            request.finish(ApprovalStatus.CONFLICT, null, at);
            actionRepository.save(ProjectApprovalActionEntity.create(requestId, "CONFLICT", actorId, at, null));
            notificationService.finished(request, ApprovalNotificationKind.CONFLICT, at);
            decisionAudit(actorId, request, "APPROVAL_FAILED");
            return ApprovalSummary.from(request);
        }
        if (approved && request.proposedProjectName() != null) {
            cityWriteLock.lock(project.cityId());
            if ("STRONG_DUPLICATE".equals(duplicates.candidates(project.cityId(),
                    request.proposedProjectName(), project.id()).status())) {
                request.finish(ApprovalStatus.CONFLICT, null, at);
                actionRepository.save(ProjectApprovalActionEntity.create(requestId, "CONFLICT", actorId, at, null));
                notificationService.finished(request, ApprovalNotificationKind.CONFLICT, at);
                decisionAudit(actorId, request, "APPROVAL_FAILED");
                return ApprovalSummary.from(request);
            }
        }
        if (approved) {
            monthlySnapshots.ensureBaseline(project);
            var before = projectSnapshot(project);
            if (request.isConversion()) {
                stageService.applyConversion(project, request, actorId, at);
            } else if ("STAGE_ADVANCEMENT".equals(request.requestType())) {
                stageService.applyApproved(project, request, actorId, at);
            } else {
                applyChange(project, request, actorId, at);
            }
            project.recordOpportunityDate(at);
            projectRepository.saveAndFlush(project);
            // 仅子表金额变化且修改人、时刻相同时，仍须推进聚合版本以保护后续审批。
            if (request.changeType() == MajorChangeType.FIELD_CHANGES && project.versionNo() == request.baseVersion()) {
                entityManager.lock(project, LockModeType.PESSIMISTIC_FORCE_INCREMENT);
            }
            eventRepository.save(approvedEvent(project, request, before, actorId, at));
            monthlySnapshots.recordApproved(project, request, at);
            inactivity.resolveAfterActivity(project, actorId, at);
        }
        stageService.releaseConversion(request);
        decisionAudit(actorId, request, approved ? "APPROVED" : "REJECTED");
        var status = approved ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
        request.finish(status, actorId, opinion == null ? null : opinion.trim(), at);
        actionRepository.save(ProjectApprovalActionEntity.create(requestId, status.name(), actorId, at, request.reviewOpinion()));
        notificationService.finished(request,
                approved ? ApprovalNotificationKind.APPROVED : ApprovalNotificationKind.REJECTED, at);
        return ApprovalSummary.from(request);
    }

    private void decisionAudit(UUID actor, ProjectApprovalRequestEntity request, String action) {
        operationAudit.record(actor, "PROJECT_APPROVAL", request.id(), action,
                java.util.Map.of("projectId", request.projectId(), "kind", request.requestType(), "conversion", request.isConversion()));
    }

    private LockedApproval lockApproval(UUID requestId) {
        stageService.lockConversionNumber(requestId);
        var projectId = approvalRepository.findProjectIdById(requestId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.APPROVAL_NOT_FOUND));
        var project = lockedProject(projectId);
        var request = approvalRepository.findLockedById(requestId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.APPROVAL_NOT_FOUND));
        return new LockedApproval(project, request);
    }

    private void requirePending(ProjectApprovalRequestEntity request) {
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requirePending(request.status().name(),
                () -> new BusinessException(ProjectErrorCode.APPROVAL_NOT_PENDING));
    }

    private ProjectEntity lockedProject(UUID projectId) {
        return projectRepository.findLockedById(projectId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
    }

    private boolean canDecide(UUID actorId, ProjectEntity project, ProjectApprovalRequestEntity request) {
        var snapshot = approvalPolicies.fromJson(request.approverPolicyJson());
        if (snapshot == null || snapshot.isEmpty()) {
            return actorId.equals(request.approverId())
                    && identityDirectory.findProjectUser(actorId).isPresent();
        }
        var opType = ProjectApprovalPermissions.operationType(request.requestType(), request.initiatorLevel());
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT) {
            return approvalPolicies.canApprove(
                    actorId, opType, snapshot, project.provinceId(), project.cityId(), request.initiatorId());
        }
        return actorId.equals(request.approverId())
                && approvalPolicies.canApprove(
                        actorId, opType, snapshot, project.provinceId(), project.cityId(), request.initiatorId());
    }

    private ProjectActor enabledActor(UUID actorId) {
        return identityDirectory.findProjectActor(actorId)
                .filter(ProjectActor::enabled)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
    }

    private void validateChange(ProjectEntity project, MajorChangeCommand command) {
        switch (command.changeType()) {
            case PROJECT_NAME -> {
                var name = requiredText(command.projectName(), 200);
                if (name.equals(project.projectName())) {
                    throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
                }
            }
            case TOTAL_AMOUNT -> {
                var amount = command.totalAmount();
                if (amount == null || amount.signum() < 0 || amount.scale() > 2
                        || amount.compareTo(project.totalAmount()) == 0) {
                    throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
                }
                var categorySum = categoryAmountRepository.findByProjectIdIn(java.util.List.of(project.id())).stream()
                        .map(item -> item.expectedAmount())
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
                if (categorySum.compareTo(amount) > 0) {
                    throw new BusinessException(ProjectErrorCode.INVALID_CATEGORY_AMOUNT);
                }
            }
            case STAGE_ROLLBACK -> {
                var target = command.targetStage();
                var current = ProjectStage.valueOf(project.currentStageCode());
                if (target == null || !target.isBefore(current)) {
                    throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
                }
            }
            case TERMINATE -> {
                if (command.targetStage() != null && command.targetStage() != ProjectStage.TERMINATED) {
                    throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
                }
            }
            case FIELD_CHANGES -> {
                if (command.projectName() != null || command.totalAmount() != null || command.targetStage() != null) {
                    throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
                }
                return;
            }
        }
        if (!command.items().isEmpty()) throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
        if (command.changeType() != MajorChangeType.PROJECT_NAME && command.projectName() != null
                || command.changeType() != MajorChangeType.TOTAL_AMOUNT && command.totalAmount() != null
                || command.changeType() != MajorChangeType.STAGE_ROLLBACK
                && command.changeType() != MajorChangeType.TERMINATE && command.targetStage() != null) {
            throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
        }
    }

    private void applyChange(ProjectEntity project, ProjectApprovalRequestEntity request, UUID actorId, Instant at) {
        switch (request.changeType()) {
            case PROJECT_NAME -> project.rename(request.proposedProjectName(), actorId, at);
            case TOTAL_AMOUNT -> project.changeTotalAmount(request.proposedTotalAmount(), actorId, at);
            case STAGE_ROLLBACK, TERMINATE -> {
                var target = request.changeType() == MajorChangeType.TERMINATE
                        ? ProjectStage.TERMINATED : ProjectStage.valueOf(request.targetStageCode());
                project.changeStage(target, actorId, at);
                milestoneRepository.save(ProjectStageMilestoneEntity.approvedChange(project.id(), target, actorId, at));
            }
            case FIELD_CHANGES -> {
                fieldChanges.apply(project, request, actorId, at);
                if (request.fieldChanges().stream().anyMatch(item -> item.fieldCode() == ProjectChangeField.STAGE)) {
                    milestoneRepository.save(ProjectStageMilestoneEntity.approvedChange(project.id(),
                            ProjectStage.valueOf(project.currentStageCode()), actorId, at));
                }
            }
        }
    }

    private ProjectChangeEventEntity approvedEvent(
            ProjectEntity project, ProjectApprovalRequestEntity request, Map<String, Object> before,
            UUID actorId, Instant at
    ) {
        try {
            var event = new LinkedHashMap<String, Object>();
            event.put("approvalRequestId", request.id().toString());
            event.put("requestType", request.requestType());
            event.put("changeType", request.changeType() == null ? null : request.changeType().name());
            if (request.isConversion()) event.put("conversion",request.conversionPayload());
            event.put("reason", request.changeReason());
            event.put("evidenceDocumentId", request.evidenceDocumentId());
            event.put("stageOccurredAt", request.stageOccurredAt());
            event.put("before", before);
            event.put("after", projectSnapshot(project));
            var payload = objectMapper.writeValueAsString(event);
            return ProjectChangeEventEntity.approvedChange(
                    project.id(), project.versionNo(), request.requestType() + "_APPROVED", payload, actorId, at);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("项目审批事件无法序列化", exception);
        }
    }

    private Map<String, Object> projectSnapshot(ProjectEntity project) {
        var snapshot = new LinkedHashMap<String, Object>();
        snapshot.put("projectName", project.projectName());
        snapshot.put("totalAmount", project.totalAmount());
        snapshot.put("stageCode", project.currentStageCode());
        snapshot.put("plannedBidMonth", project.plannedBidMonth());
        snapshot.put("attributionMonth", project.attributionMonth());
        snapshot.put("contractNo", project.contractNo());
        snapshot.put("signedAmount", project.signedAmount());
        snapshot.put("categoryAmounts", fieldChanges.amounts(project.id()));
        return snapshot;
    }

    private String requiredText(String value, int maxLength) {
        if (value == null || value.isBlank() || value.trim().length() > maxLength) {
            throw new BusinessException(ProjectErrorCode.INVALID_MAJOR_CHANGE);
        }
        return value.trim();
    }

    private record LockedApproval(ProjectEntity project, ProjectApprovalRequestEntity request) {
    }
}
