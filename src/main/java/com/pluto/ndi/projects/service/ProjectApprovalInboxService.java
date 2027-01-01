package com.pluto.ndi.projects.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectApprovalPermissions;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.identity.service.RolePermissionService;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalRequestEntity;
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.projects.mapper.ProjectApprovalSpecifications;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 按当前账号查询待审批与已发起的申请。 */
@Service
public class ProjectApprovalInboxService {

    private final IdentityDirectory identityDirectory;
    private final ApprovalPolicyService approvalPolicies;
    private final ProjectApprovalRequestRepository repository;
    private final ProjectRepository projectRepository;
    private final Clock clock;

    public ProjectApprovalInboxService(
            IdentityDirectory identityDirectory,
            ApprovalPolicyService approvalPolicies,
            ProjectApprovalRequestRepository repository,
            ProjectRepository projectRepository,
            Clock clock
    ) {
        this.identityDirectory = identityDirectory;
        this.approvalPolicies = approvalPolicies;
        this.repository = repository;
        this.projectRepository = projectRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Page<ApprovalTaskSummary> findPending(UUID actorId, Pageable pageable) {
        requireInbox(actorId);
        requireEnabled(actorId);
        var now = Instant.now(clock);
        var eligible = eligiblePending(actorId);
        int start = (int) Math.min(pageable.getOffset(), eligible.size());
        int end = (int) Math.min((long) start + pageable.getPageSize(), eligible.size());
        var pageItems = eligible.subList(start, end).stream()
                .map(request -> ApprovalTaskSummary.from(request, now))
                .toList();
        return new PageImpl<>(pageItems, pageable, eligible.size());
    }

    @Transactional(readOnly = true)
    public Page<ApprovalSummary> findSubmitted(UUID actorId, Pageable pageable) {
        requireInbox(actorId);
        requireEnabled(actorId);
        var scope = identityDirectory.findPermissionScope(actorId, "approvals:view");
        if (scope.isEmpty()) return Page.empty(pageable);
        return repository.findAll(ProjectApprovalSpecifications.readable(scope.get()).and(
                (request, query, builder) -> builder.equal(request.get("initiatorId"), actorId)), ordered(pageable))
                .map(ApprovalSummary::from);
    }

    @Transactional(readOnly = true)
    public Page<ApprovalSummary> findRecords(UUID actorId, ApprovalStatus status, Pageable pageable) {
        requireInbox(actorId);
        requireEnabled(actorId);
        var scope = identityDirectory.findPermissionScope(actorId, "approvals:view");
        if (scope.isEmpty()) return Page.empty(pageable);
        var specification = ProjectApprovalSpecifications.readable(scope.get());
        if (status != null) specification = specification.and(
                (request, query, builder) -> builder.equal(request.get("status"), status));
        return repository.findAll(specification, ordered(pageable)).map(ApprovalSummary::from);
    }

    private Pageable ordered(Pageable page) {
        return org.springframework.data.domain.PageRequest.of(page.getPageNumber(), page.getPageSize(),
                org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "submittedAt", "id"));
    }

    @Transactional(readOnly = true)
    public ApprovalInboxCounts counts(UUID actorId) {
        return counts(actorId, null);
    }

    @Transactional(readOnly = true)
    public ApprovalInboxCounts counts(UUID actorId, com.pluto.ndi.identity.service.ProjectDataScope cockpit) {
        requireEnabled(actorId);
        var now = Instant.now(clock);
        if (!identityDirectory.hasPermission(actorId, "approvals:view")) return new ApprovalInboxCounts(0, 0);
        var eligible = eligiblePending(actorId, cockpit);
        long overdue = eligible.stream().filter(request -> !request.dueAt().isAfter(now)).count();
        return new ApprovalInboxCounts(eligible.size(), overdue);
    }

    private void requireInbox(UUID actor) {
        if (!identityDirectory.hasPermission(actor, "approvals:view")) throw RolePermissionService.forbidden();
    }

    private List<ProjectApprovalRequestEntity> eligiblePending(UUID actorId) {
        return eligiblePending(actorId, null);
    }

    private List<ProjectApprovalRequestEntity> eligiblePending(UUID actorId, com.pluto.ndi.identity.service.ProjectDataScope cockpit) {
        var pending = repository.findByStatusOrderByDueAtAscIdAsc(ApprovalStatus.PENDING);
        if (pending.isEmpty()) return List.of();
        var projectIds = pending.stream().map(ProjectApprovalRequestEntity::projectId).distinct().toList();
        Map<UUID, ProjectEntity> projects = projectRepository.findAllById(projectIds).stream()
                .collect(Collectors.toMap(ProjectEntity::id, Function.identity()));
        var inboxScope = identityDirectory.findPermissionScope(actorId, "approvals:view").orElse(null);
        return pending.stream()
                .filter(request -> {
                    var project = projects.get(request.projectId());
                    if (project == null || cockpit != null && !cockpit.contains(project.provinceId(), project.cityId())) return false;
                    var snapshot = approvalPolicies.fromJson(request.approverPolicyJson());
                    if (snapshot == null || snapshot.isEmpty()) {
                        return actorId.equals(request.approverId())
                                && inboxScope != null
                                && inboxScope.contains(project.provinceId(), project.cityId());
                    }
                    var opType = ProjectApprovalPermissions.operationType(
                            request.requestType(), request.initiatorLevel());
                    if (snapshot.targetType() == ApproverTargetType.ACCOUNT) {
                        return approvalPolicies.canApprove(
                                actorId, opType, snapshot, project.provinceId(), project.cityId(),
                                request.initiatorId());
                    }
                    return actorId.equals(request.approverId())
                            && approvalPolicies.canApprove(
                                    actorId, opType, snapshot, project.provinceId(), project.cityId(),
                                    request.initiatorId());
                })
                .toList();
    }

    private ProjectActor requireEnabled(UUID actorId) {
        return identityDirectory.findProjectActor(actorId).filter(ProjectActor::enabled)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
    }
}
