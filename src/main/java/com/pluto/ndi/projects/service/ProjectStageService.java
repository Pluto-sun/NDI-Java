package com.pluto.ndi.projects.service;

import com.pluto.ndi.shared.audit.AuditWriter;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.Conversion;
import com.pluto.ndi.formal.service.ConversionLedger;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ProjectApplicationScenario;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import com.pluto.ndi.documents.service.DocumentDirectory;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.ProjectDocumentPurpose;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalActionEntity;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalRequestEntity;
import com.pluto.ndi.projects.domain.entity.ProjectChangeEventEntity;
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.domain.entity.ProjectProgressEntity;
import com.pluto.ndi.projects.domain.entity.ProjectStageMilestoneEntity;
import com.pluto.ndi.projects.repository.ProjectApprovalActionRepository;
import com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository;
import com.pluto.ndi.projects.repository.ProjectChangeEventRepository;
import com.pluto.ndi.projects.repository.ProjectProgressRepository;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.projects.repository.ProjectStageMilestoneRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目阶段推进规则与审批生效动作。 */
@Service
public class ProjectStageService {
    private final AuditWriter operationAudit;

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Shanghai");

    private final IdentityDirectory identityDirectory;
    private final ApprovalPolicyService approvalPolicies;
    private final DocumentDirectory documentDirectory;
    private final ProjectRepository projectRepository;
    private final ProjectApprovalRequestRepository approvalRepository;
    private final ProjectApprovalActionRepository actionRepository;
    private final ProjectStageMilestoneRepository milestoneRepository;
    private final ProjectProgressRepository progressRepository;
    private final ProjectChangeEventRepository eventRepository;
    private final ProjectApprovalNotificationService notificationService;
    private final ProjectMonthlySnapshotService monthlySnapshots;
    private final ProjectInactivityService inactivity;
    private final ProjectMajorChangeFields fieldChanges;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final ConversionLedger ledger;

    public ProjectStageService(AuditWriter operationAudit,
            IdentityDirectory identityDirectory,
            ApprovalPolicyService approvalPolicies,
            DocumentDirectory documentDirectory,
            ProjectRepository projectRepository,
            ProjectApprovalRequestRepository approvalRepository,
            ProjectApprovalActionRepository actionRepository,
            ProjectStageMilestoneRepository milestoneRepository,
            ProjectProgressRepository progressRepository,
            ProjectChangeEventRepository eventRepository,
            ProjectApprovalNotificationService notificationService,
            ProjectMonthlySnapshotService monthlySnapshots,
            ProjectInactivityService inactivity,
            ProjectMajorChangeFields fieldChanges,
            ObjectMapper objectMapper,
            ConversionLedger ledger,
            Clock clock
    ) {
        this.operationAudit = operationAudit;
        this.identityDirectory = identityDirectory;
        this.approvalPolicies = approvalPolicies;
        this.documentDirectory = documentDirectory;
        this.projectRepository = projectRepository;
        this.approvalRepository = approvalRepository;
        this.actionRepository = actionRepository;
        this.milestoneRepository = milestoneRepository;
        this.progressRepository = progressRepository;
        this.eventRepository = eventRepository;
        this.notificationService = notificationService;
        this.monthlySnapshots = monthlySnapshots;
        this.inactivity = inactivity;
        this.fieldChanges = fieldChanges;
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.ledger = ledger;
    }

    @Transactional
    public ApprovalSummary submit(UUID actorId, UUID projectId, StageAdvanceCommand command) {
        var project = projectRepository.findLockedById(projectId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        var actor = identityDirectory.findProjectActor(actorId)
                .filter(ProjectActor::enabled)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        if (command == null || command.initiatorLevel() == null || !identityDirectory.canAdvanceProjectStage(
                actor, project.provinceId(), project.cityId(), command.initiatorLevel())) {
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        }
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requireNoPending(
                approvalRepository.existsByProjectIdAndStatus(projectId, ApprovalStatus.PENDING),
                () -> new BusinessException(ProjectErrorCode.PENDING_APPROVAL_EXISTS));
        validateStage(project, command);
        var plannedBidMonth = bidMonth(project, command.plannedBidMonth());
        var at = Instant.now(clock);
        var stageOccurredAt = command.stageOccurredOn().atStartOfDay(BUSINESS_ZONE).toInstant();
        if (approvalPolicies.isExempt(actorId, ApprovalOperationType.PROJECT_STAGE)) {
            var request = ProjectApprovalRequestEntity.stageAdvancement(
                    project, command.initiatorLevel(), actorId, actorId, command.targetStage().name(),
                    command.evidenceDocumentId(), stageOccurredAt, null, null,
                    normalized(command.progressContent()), normalized(command.nextAction()), plannedBidMonth, at
            );
            monthlySnapshots.ensureBaseline(project);
            var before = projectSnapshot(project);
            applyApproved(project, request, actorId, at);
            project.recordOpportunityDate(at);
            projectRepository.saveAndFlush(project);
            request.finish(ApprovalStatus.APPROVED, actorId, null, at);
            approvalRepository.save(request);
            eventRepository.save(approvedEvent(project, request, before, actorId, at));
            monthlySnapshots.recordApproved(project, request, at);
            inactivity.resolveAfterActivity(project, actorId, at);
            actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
            actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "APPROVED", actorId, at, null));
            operationAudit.record(actorId, "PROJECT", projectId, "STAGE_ADVANCED", java.util.Map.of("requestId", request.id(), "stage", command.targetStage()));
            return ApprovalSummary.from(request);
        }
        var snapshot = approvalPolicies.resolvePolicySnapshot(actorId, ApprovalOperationType.PROJECT_STAGE);
        var approverId = resolveApproverId(actorId, command.approverId(), snapshot, project);
        var request = ProjectApprovalRequestEntity.stageAdvancement(
                project, command.initiatorLevel(), actorId, approverId, command.targetStage().name(),
                command.evidenceDocumentId(), stageOccurredAt, null, null,
                normalized(command.progressContent()), normalized(command.nextAction()), plannedBidMonth, at
        );
        request.freezeApproverPolicy(approvalPolicies.toJson(snapshot));
        approvalRepository.save(request);
        actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
        notifySubmitted(request, snapshot, at);
        operationAudit.record(actorId, "PROJECT_APPROVAL", request.id(), "STAGE_SUBMITTED", java.util.Map.of("projectId", projectId));
        return ApprovalSummary.from(request);
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Conversion.Result convert(UUID actorId, UUID id, Conversion c) {
        ledger.lockForSubmission(actorId,c);
        var project = projectRepository.findLockedById(id)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        var at = clock.instant();
        var occurred = c.stageOccurredAt() == null ? at : c.stageOccurredAt();
        var level = validateConversion(actorId, project, c, occurred);
        if (approvalRepository.existsByProjectIdAndStatus(id, ApprovalStatus.PENDING))
            throw new BusinessException(ProjectErrorCode.PENDING_APPROVAL_EXISTS);
        if (approvalPolicies.isExempt(actorId, ApprovalOperationType.PROJECT_STAGE)) {
            var request = ProjectApprovalRequestEntity.conversion(project, level, actorId, actorId, c, occurred, at);
            monthlySnapshots.ensureBaseline(project);
            var before = projectSnapshot(project);
            ledger.reserve(actorId,request.id(), c, source(project), occurred.atZone(BUSINESS_ZONE).toLocalDate());
            applyConversion(project, request, actorId, at);
            project.recordOpportunityDate(at);
            projectRepository.saveAndFlush(project);
            releaseConversion(request);
            request.finish(ApprovalStatus.APPROVED, actorId, null, at);
            approvalRepository.save(request);
            eventRepository.save(approvedEvent(project, request, before, actorId, at));
            monthlySnapshots.recordApproved(project, request, at);
            inactivity.resolveAfterActivity(project, actorId, at);
            actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
            actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "APPROVED", actorId, at, null));
            operationAudit.record(actorId, "PROJECT", id, "PROJECT_CONVERTED", java.util.Map.of("requestId", request.id(), "contractNo", c.refNo()));
            return new Conversion.Result("APPROVED", request.id());
        }
        var snapshot = approvalPolicies.resolvePolicySnapshot(actorId, ApprovalOperationType.PROJECT_STAGE);
        var approverId = resolveApproverId(actorId, c.approverId(), snapshot, project);
        var request = ProjectApprovalRequestEntity.conversion(project, level, actorId, approverId, c, occurred, at);
        request.freezeApproverPolicy(approvalPolicies.toJson(snapshot));
        ledger.reserve(actorId,request.id(), c, source(project), occurred.atZone(BUSINESS_ZONE).toLocalDate());
        approvalRepository.save(request);
        actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
        notifySubmitted(request, snapshot, at);
        operationAudit.record(actorId, "PROJECT_APPROVAL", request.id(), "CONVERSION_SUBMITTED", java.util.Map.of("projectId", id, "contractNo", c.refNo()));
        return new Conversion.Result("PENDING", request.id());
    }

    private UUID resolveApproverId(
            UUID actorId, UUID requestedApproverId, ApproverPolicySnapshot snapshot, ProjectEntity project) {
        if (snapshot == null || snapshot.isEmpty()) {
            throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
        }
        if (requestedApproverId != null) {
            if (!approvalPolicies.canApprove(
                    requestedApproverId, ApprovalOperationType.PROJECT_STAGE, snapshot,
                    project.provinceId(), project.cityId(), actorId)) {
                throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
            }
            return requestedApproverId;
        }
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
            return snapshot.accountIds().getFirst();
        }
        throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
    }

    private void notifySubmitted(ProjectApprovalRequestEntity request, ApproverPolicySnapshot snapshot, Instant at) {
        if (snapshot != null && snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
            notificationService.submitted(request, snapshot.accountIds(), at);
        } else {
            notificationService.submitted(request, at);
        }
    }

    private ProjectChangeEventEntity approvedEvent(
            ProjectEntity project, ProjectApprovalRequestEntity request, Map<String, Object> before,
            UUID actorId, Instant at) {
        try {
            var event = new LinkedHashMap<String, Object>();
            event.put("approvalRequestId", request.id().toString());
            event.put("requestType", request.requestType());
            event.put("changeType", request.changeType() == null ? null : request.changeType().name());
            if (request.isConversion()) event.put("conversion", request.conversionPayload());
            event.put("reason", request.changeReason());
            event.put("evidenceDocumentId", request.evidenceDocumentId());
            event.put("stageOccurredAt", request.stageOccurredAt());
            event.put("before", before);
            event.put("after", projectSnapshot(project));
            return ProjectChangeEventEntity.approvedChange(
                    project.id(), project.versionNo(), request.requestType() + "_APPROVED",
                    objectMapper.writeValueAsString(event), actorId, at);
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

    private ProjectInitiatorLevel validateConversion(UUID actorId, ProjectEntity project, Conversion c, Instant occurred) {
        var actor = identityDirectory.findProjectActor(actorId).filter(ProjectActor::enabled)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        var level = actor.cityId() == null ? ProjectInitiatorLevel.PROVINCE : ProjectInitiatorLevel.CITY;
        if (!identityDirectory.canAdvanceProjectStage(actor, project.provinceId(), project.cityId(), level))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        if (project.versionNo() != c.version()) throw new BusinessException(ProjectErrorCode.VERSION_CONFLICT);
        var stage = ProjectStage.valueOf(project.currentStageCode());
        var date = occurred.atZone(BUSINESS_ZONE).toLocalDate();
        var previous = milestoneRepository.findFirstByProjectIdOrderByOccurredAtDesc(project.id())
                .map(ProjectStageMilestoneEntity::occurredAt).orElse(project.createdAt());
        if (!stage.current() || stage == ProjectStage.TERMINATED || date.isAfter(LocalDate.now(clock.withZone(BUSINESS_ZONE)))
                || date.isBefore(previous.atZone(BUSINESS_ZONE).toLocalDate()))
            throw new BusinessException(ProjectErrorCode.INVALID_STAGE_ADVANCEMENT);
        if (c.evidenceDocumentId() != null && !documentDirectory.isUsable("PROJECT",project.id(),
                c.evidenceDocumentId(),ProjectDocumentPurpose.AWARD_NOTICE.name()))
            throw new BusinessException(ProjectErrorCode.STAGE_EVIDENCE_REQUIRED);
        return level;
    }

    private Conversion.Source source(ProjectEntity project) {
        var scenario = project.applicationScenarioCodes().stream()
                .map(code -> ProjectApplicationScenario.fromCode(code).map(ProjectApplicationScenario::label).orElse(code))
                .collect(java.util.stream.Collectors.joining("、"));
        return new Conversion.Source(project.id(),project.provinceId(),project.cityId(),project.projectName(),
                project.customerName(),project.customerNeed(),project.industryCode(),scenario,project.coCreationBenchmark());
    }

    void lockConversionNumber(UUID requestId) {
        ledger.lockForDecision(requestId);
    }

    void releaseConversion(ProjectApprovalRequestEntity request) {
        if (request.isConversion()) ledger.release(request.id());
    }

    void applyConversion(ProjectEntity project, ProjectApprovalRequestEntity request, UUID actor, Instant at) {
        var c = request.conversionPayload();
        var occurred = request.stageOccurredAt();
        validateConversion(request.initiatorId(),project,c,occurred);
        AuditWriter.aggregate(() -> ledger.apply(actor,request.initiatorId(),request.id(),c,source(project),occurred.atZone(BUSINESS_ZONE).toLocalDate()));
        project.convert(actor,at);
        project.recordAttributionMonth(occurred);
        milestoneRepository.save(ProjectStageMilestoneEntity.approvedAdvance(project.id(),ProjectStage.CONVERTED,actor,occurred));
    }

    public boolean hasBusinessConflict(ProjectEntity project, ProjectApprovalRequestEntity request) {
        if (!ProjectStage.valueOf(request.targetStageCode()).equals(ProjectStage.valueOf(project.currentStageCode()).nextStage())) {
            return true;
        }
        return request.proposedContractNo() != null || request.proposedSignedAmount() != null
                || !validMonth(effectiveBidMonth(project, request));
    }

    public void applyApproved(ProjectEntity project, ProjectApprovalRequestEntity request, UUID actorId, Instant approvedAt) {
        var target = ProjectStage.valueOf(request.targetStageCode());
        project.advanceStage(target, actorId, approvedAt);
        if (target == ProjectStage.BIDDING) {
            project.replacePlanningAttributes(effectiveBidMonth(project, request),
                    project.applicationScenarioCodes());
        }
        project.recordAttributionMonth(request.stageOccurredAt());
        milestoneRepository.save(ProjectStageMilestoneEntity.approvedAdvance(
                project.id(), target, actorId, request.stageOccurredAt()));
        if (request.proposedProgressContent() != null) {
            progressRepository.save(ProjectProgressEntity.initial(
                    project.id(), request.proposedProgressContent(), request.proposedNextAction(),
                    null, request.initiatorId(), request.stageOccurredAt(),
                    LocalDate.ofInstant(request.stageOccurredAt(), BUSINESS_ZONE)));
        }
    }

    private void validateStage(ProjectEntity project, StageAdvanceCommand command) {
        var current = ProjectStage.valueOf(project.currentStageCode());
        var previousStageDate = milestoneRepository.findFirstByProjectIdOrderByOccurredAtDesc(project.id())
                .map(milestone -> milestone.occurredAt().atZone(BUSINESS_ZONE).toLocalDate())
                .orElse(project.createdAt().atZone(BUSINESS_ZONE).toLocalDate());
        if (command.targetStage() == null || command.targetStage() != current.nextStage()
                || command.stageOccurredOn() == null
                || command.stageOccurredOn().isAfter(java.time.LocalDate.now(clock.withZone(BUSINESS_ZONE)))
                || command.stageOccurredOn().isBefore(previousStageDate)) {
            throw new BusinessException(ProjectErrorCode.INVALID_STAGE_ADVANCEMENT);
        }
        if ((command.progressContent() == null) != (command.nextAction() == null)
                || command.progressContent() != null
                && (command.progressContent().isBlank() || command.nextAction().isBlank())) {
            throw new BusinessException(ProjectErrorCode.INVALID_STAGE_ADVANCEMENT);
        }
        if (command.evidenceDocumentId() != null && !documentDirectory.isUsable(
                "PROJECT", project.id(), command.evidenceDocumentId(), ProjectDocumentPurpose.CUSTOMER_SOLUTION.name())) {
            throw new BusinessException(ProjectErrorCode.STAGE_EVIDENCE_REQUIRED);
        }
        if (command.contractNo() != null || command.signedAmount() != null) {
            throw new BusinessException(ProjectErrorCode.INVALID_STAGE_ADVANCEMENT);
        }
    }

    private LocalDate bidMonth(ProjectEntity project, String raw) {
        LocalDate month = project.plannedBidMonth();
        if (raw != null) {
            try {
                month = raw.matches("[0-9]{4}-[0-9]{2}")
                        ? java.time.YearMonth.parse(raw).atDay(1) : null;
            } catch (java.time.DateTimeException exception) {
                month = null;
            }
        }
        if (!validMonth(month)) throw new BusinessException(ProjectErrorCode.BID_MONTH_REQUIRED);
        return month;
    }

    private static boolean validMonth(LocalDate month) {
        return month != null && month.getYear() >= 1000 && month.getYear() <= 9999
                && month.getDayOfMonth() == 1;
    }

    private static LocalDate effectiveBidMonth(ProjectEntity project, ProjectApprovalRequestEntity request) {
        return request.proposedPlannedBidMonth() == null ? project.plannedBidMonth() : request.proposedPlannedBidMonth();
    }

    private String normalized(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
