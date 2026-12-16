package com.pluto.ndi.projects.service;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectApprovalPermissions;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.identity.service.RolePermissionService;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalRequestEntity;
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.mapper.ProjectScopeCriteria;
import org.springframework.data.jpa.domain.Specification;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository;
import com.pluto.ndi.projects.mapper.ProjectApprovalSpecifications;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 按当前账号查询待审批与已发起的申请。 */
@Service
public class ProjectApprovalInboxService {

    private final IdentityDirectory identityDirectory;
    private final ProjectApprovalRequestRepository repository;
    private final Clock clock;

    public ProjectApprovalInboxService(
            IdentityDirectory identityDirectory, ProjectApprovalRequestRepository repository, Clock clock
    ) {
        this.identityDirectory = identityDirectory;
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Page<ApprovalTaskSummary> findPending(UUID actorId, Pageable pageable) {
        requireInbox(actorId);
        requireEnabled(actorId);
        var now = Instant.now(clock);
        var scopes = scopes(actorId);
        if (scopes.empty()) return Page.empty(pageable);
        return repository.findAll(pending(actorId, scopes, null), org.springframework.data.domain.PageRequest.of(
                        pageable.getPageNumber(), pageable.getPageSize(), org.springframework.data.domain.Sort.by("dueAt", "id")))
                .map(request -> ApprovalTaskSummary.from(request, now));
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
        requireEnabled(actorId);
        var now = Instant.now(clock);
        if (!identityDirectory.hasPermission(actorId, "approvals:view")) return new ApprovalInboxCounts(0, 0);
        var scopes = scopes(actorId);
        if (scopes.empty()) return new ApprovalInboxCounts(0, 0);
        return new ApprovalInboxCounts(
                repository.count(pending(actorId, scopes, null)),
                repository.count(pending(actorId, scopes, now)));
    }

    private void requireInbox(UUID actor) {
        if (!identityDirectory.hasPermission(actor, "approvals:view")) throw RolePermissionService.forbidden();
    }

    private record Scopes(ProjectDataScope stage, ProjectDataScope province, ProjectDataScope city, ProjectDataScope inbox) {
        boolean empty() { return inbox == null || stage == null && province == null && city == null; }
    }

    private Scopes scopes(UUID actor) {
        return new Scopes(approvalScope(actor, ProjectApprovalPermissions.STAGE),
                approvalScope(actor, ProjectApprovalPermissions.PROVINCE_CHANGE),
                approvalScope(actor, ProjectApprovalPermissions.CITY_CHANGE),
                identityDirectory.findPermissionScope(actor, "approvals:view").orElse(null));
    }

    private ProjectDataScope approvalScope(UUID actor, String rule) {
        return identityDirectory.findPermissionScope(actor, rule + ":approve").orElse(null);
    }

    private Specification<ProjectApprovalRequestEntity> pending(UUID actor, Scopes scopes, Instant dueAt) {
        return (request, query, builder) -> {
            var project = query.from(ProjectEntity.class);
            var stage = scopes.stage() == null ? builder.disjunction() : ProjectScopeCriteria.predicate(scopes.stage(), project, builder);
            var province = scopes.province() == null ? builder.disjunction() : ProjectScopeCriteria.predicate(scopes.province(), project, builder);
            var city = scopes.city() == null ? builder.disjunction() : ProjectScopeCriteria.predicate(scopes.city(), project, builder);
            var eligible = builder.or(
                    builder.and(builder.equal(request.get("requestType"), "STAGE_ADVANCEMENT"), stage),
                    builder.and(builder.equal(request.get("requestType"), "MAJOR_CHANGE"),
                            builder.equal(request.get("initiatorLevel"), com.pluto.ndi.identity.service.ProjectInitiatorLevel.PROVINCE), province),
                    builder.and(builder.equal(request.get("requestType"), "MAJOR_CHANGE"),
                            builder.equal(request.get("initiatorLevel"), com.pluto.ndi.identity.service.ProjectInitiatorLevel.CITY), city));
            var base = builder.and(builder.equal(project.get("id"), request.get("projectId")),
                    builder.equal(request.get("approverId"), actor), builder.notEqual(request.get("initiatorId"), actor),
                    builder.equal(request.get("status"), ApprovalStatus.PENDING), eligible,
                    ProjectScopeCriteria.predicate(scopes.inbox(), project, builder));
            return dueAt == null ? base : builder.and(base, builder.lessThanOrEqualTo(request.get("dueAt"), dueAt));
        };
    }

    private ProjectActor requireEnabled(UUID actorId) {
        return identityDirectory.findProjectActor(actorId).filter(ProjectActor::enabled)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
    }
}
