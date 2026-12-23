package com.pluto.ndi.projects.service;

import com.pluto.ndi.formal.dto.Conversion;
import com.pluto.ndi.formal.service.ConversionLedger;
import com.pluto.ndi.identity.service.ProjectApprovalPermissions;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ProjectApplicationScenario;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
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
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.domain.entity.ProjectProgressEntity;
import com.pluto.ndi.projects.domain.entity.ProjectStageMilestoneEntity;
import com.pluto.ndi.projects.repository.ProjectApprovalActionRepository;
import com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository;
import com.pluto.ndi.projects.repository.ProjectProgressRepository;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.projects.repository.ProjectStageMilestoneRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目阶段推进规则与审批生效动作。 */
@Service
public class ProjectStageService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Shanghai");

    private final IdentityDirectory identityDirectory;
    private final DocumentDirectory documentDirectory;
    private final ProjectRepository projectRepository;
    private final ProjectApprovalRequestRepository approvalRepository;
    private final ProjectApprovalActionRepository actionRepository;
    private final ProjectStageMilestoneRepository milestoneRepository;
    private final ProjectProgressRepository progressRepository;
    private final ProjectApprovalNotificationService notificationService;
    private final Clock clock;
    private final ConversionLedger ledger;

    public ProjectStageService(
            IdentityDirectory identityDirectory, DocumentDirectory documentDirectory,
            ProjectRepository projectRepository, ProjectApprovalRequestRepository approvalRepository,
            ProjectApprovalActionRepository actionRepository,
            ProjectStageMilestoneRepository milestoneRepository, ProjectProgressRepository progressRepository,
            ProjectApprovalNotificationService notificationService,
            ConversionLedger ledger, Clock clock
    ) {
        this.identityDirectory = identityDirectory;
        this.documentDirectory = documentDirectory;
        this.projectRepository = projectRepository;
        this.approvalRepository = approvalRepository;
        this.actionRepository = actionRepository;
        this.milestoneRepository = milestoneRepository;
        this.progressRepository = progressRepository;
        this.notificationService = notificationService;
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
        if (command.approverId() == null
                || !identityDirectory.canApproveProject(command.approverId(),
                        com.pluto.ndi.identity.service.ProjectApprovalPermissions.STAGE, project.provinceId(), project.cityId())) {
            throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
        }
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requireNoPending(
                approvalRepository.existsByProjectIdAndStatus(projectId, ApprovalStatus.PENDING),
                () -> new BusinessException(ProjectErrorCode.PENDING_APPROVAL_EXISTS));
        validateStage(project, command);
        var plannedBidMonth = bidMonth(project, command.plannedBidMonth());
        var at = Instant.now(clock);
        var stageOccurredAt = command.stageOccurredOn().atStartOfDay(BUSINESS_ZONE).toInstant();
        var request = ProjectApprovalRequestEntity.stageAdvancement(
                project, command.initiatorLevel(), actorId, command.approverId(), command.targetStage().name(),
                command.evidenceDocumentId(), stageOccurredAt, null, null,
                normalized(command.progressContent()), normalized(command.nextAction()), plannedBidMonth, at
        );
        approvalRepository.save(request);
        actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
        notificationService.submitted(request, at);
        return ApprovalSummary.from(request);
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Conversion.Result convert(UUID actorId, UUID id, Conversion c) {
        var project = projectRepository.findLockedById(id)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        var at = clock.instant();
        var occurred = c.stageOccurredAt() == null ? at : c.stageOccurredAt();
        var level = validateConversion(actorId, project, c, occurred);
        if (!identityDirectory.canApproveProject(c.approverId(), ProjectApprovalPermissions.STAGE,
                project.provinceId(), project.cityId())) throw new BusinessException(ProjectErrorCode.APPROVER_INVALID);
        if (approvalRepository.existsByProjectIdAndStatus(id, ApprovalStatus.PENDING))
            throw new BusinessException(ProjectErrorCode.PENDING_APPROVAL_EXISTS);
        var request = ProjectApprovalRequestEntity.conversion(project, level, actorId, c, occurred, at);
        ledger.reserve(request.id(), c, source(project), occurred.atZone(BUSINESS_ZONE).toLocalDate());
        approvalRepository.save(request);
        actionRepository.save(ProjectApprovalActionEntity.create(request.id(), "SUBMITTED", actorId, at, null));
        notificationService.submitted(request, at);
        return new Conversion.Result("PENDING", request.id());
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

    void releaseConversion(ProjectApprovalRequestEntity request) {
        if (request.isConversion()) ledger.release(request.id());
    }

    void applyConversion(ProjectEntity project, ProjectApprovalRequestEntity request, UUID actor, Instant at) {
        var c = request.conversionPayload();
        var occurred = request.stageOccurredAt();
        validateConversion(request.initiatorId(),project,c,occurred);
        ledger.apply(actor,request.id(),c,source(project),occurred.atZone(BUSINESS_ZONE).toLocalDate());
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
