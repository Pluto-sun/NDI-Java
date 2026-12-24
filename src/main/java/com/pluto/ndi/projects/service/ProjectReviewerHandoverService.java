package com.pluto.ndi.projects.service;

import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.entity.ProjectApprovalActionEntity;
import com.pluto.ndi.projects.repository.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

/** 身份范围的同步订阅者，不改变项目内容、审批期限和材料。 */
@Service
public class ProjectReviewerHandoverService {
    private final IdentityDirectory identities;
    private final ApprovalPolicyService approvalPolicies;
    private final NamedParameterJdbcTemplate jdbc;
    private final ProjectRepository projects;
    private final ProjectApprovalRequestRepository requests;
    private final ProjectApprovalActionRepository actions;
    private final ProjectApprovalNotificationService notices;
    private final AuditWriter audit;
    private final Clock clock;

    public ProjectReviewerHandoverService(
            IdentityDirectory identities,
            ApprovalPolicyService approvalPolicies,
            NamedParameterJdbcTemplate jdbc,
            ProjectRepository projects,
            ProjectApprovalRequestRepository requests,
            ProjectApprovalActionRepository actions,
            ProjectApprovalNotificationService notices,
            AuditWriter audit,
            Clock clock) {
        this.identities = identities;
        this.approvalPolicies = approvalPolicies;
        this.jdbc = jdbc;
        this.projects = projects;
        this.requests = requests;
        this.actions = actions;
        this.notices = notices;
        this.audit = audit;
        this.clock = clock;
    }

    public record Pending(UUID requestId, UUID projectId, UUID provinceId, UUID approverId) {}

    private record Assignment(
            Pending pending, UUID cityId, UUID initiatorId, ApprovalOperationType opType, String policyJson) {}

    private List<Assignment> pending(Set<UUID> provinces) {
        if (provinces != null && provinces.isEmpty()) return List.of();
        String restriction = provinces == null ? "" : " AND p.province_id IN (:provinces) ";
        var parameters = new HashMap<String, Object>();
        if (provinces != null)
            parameters.put(
                    "provinces",
                    provinces.stream()
                            .map(
                                    id ->
                                            java.nio.ByteBuffer.allocate(16)
                                                    .putLong(id.getMostSignificantBits())
                                                    .putLong(id.getLeastSignificantBits())
                                                    .array())
                            .toList());
        return jdbc.query(
                """
SELECT BIN_TO_UUID(r.id) request_id,BIN_TO_UUID(r.project_id) project_id,
       BIN_TO_UUID(p.province_id) province_id,BIN_TO_UUID(r.approver_id) approver_id,
       BIN_TO_UUID(p.city_id) city_id,BIN_TO_UUID(r.initiator_id) initiator_id,
       r.request_type,r.initiator_level,r.approver_policy_json
FROM project_approval_request r JOIN project_project p ON p.id=r.project_id
WHERE r.status='PENDING' AND (r.request_type IN ('STAGE_ADVANCEMENT','CONVERSION') OR r.initiator_level='PROVINCE')
"""
                        + restriction
                        + " ORDER BY r.project_id,r.id",
                parameters,
                (rs, row) ->
                        new Assignment(new Pending(
                                UUID.fromString(rs.getString("request_id")),
                                UUID.fromString(rs.getString("project_id")),
                                UUID.fromString(rs.getString("province_id")),
                                UUID.fromString(rs.getString("approver_id"))),
                                rs.getString("city_id") == null ? null : UUID.fromString(rs.getString("city_id")),
                                UUID.fromString(rs.getString("initiator_id")),
                                ProjectApprovalPermissions.operationType(rs.getString("request_type"),
                                        ProjectInitiatorLevel.valueOf(rs.getString("initiator_level"))),
                                rs.getString("approver_policy_json")));
    }

    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void changed(ReviewerScopeChanged event) {
        handover(event.actorId(), pending(event.provinceIds()));
    }

    private void handover(UUID actor, List<Assignment> assignments) {
        var at = Instant.now(clock);
        for (var assignment : assignments) {
            var item = assignment.pending();
            if (eligible(assignment)) continue;
            var project = projects.findLockedById(item.projectId()).orElseThrow();
            var request = requests.findLockedById(item.requestId()).orElseThrow();
            var snapshot = approvalPolicies.fromJson(request.approverPolicyJson());
            if (request.status() != ApprovalStatus.PENDING
                    || approvalPolicies.canApprove(
                            request.approverId(), assignment.opType(), snapshot,
                            project.provinceId(), project.cityId(), request.initiatorId())) continue;
            var target = findReplacement(assignment.opType(), snapshot, project.provinceId(), project.cityId(),
                    request.initiatorId());
            if (target == null) continue;
            var previous = request.approverId();
            request.reassign(target);
            actions.save(
                    ProjectApprovalActionEntity.create(
                            request.id(), "REASSIGNED", actor, at, "管理员交接审批职责"));
            notices.transferred(request, previous, at);
            audit.record(
                    actor,
                    "PROJECT_APPROVAL",
                    request.id(),
                    "PROJECT_APPROVAL_REASSIGNED",
                    Map.of(
                            "previousApproverId",
                            previous,
                            "approverId",
                            target,
                            "provinceId",
                            item.provinceId()));
        }
    }

    private UUID findReplacement(
            ApprovalOperationType opType, ApproverPolicySnapshot snapshot,
            UUID provinceId, UUID cityId, UUID initiatorId) {
        return identities.findEnabledProjectUsers().stream()
                .filter(user -> !user.id().equals(initiatorId))
                .filter(user -> approvalPolicies.canApprove(
                        user.id(), opType, snapshot, provinceId, cityId, initiatorId))
                .map(ProjectUser::id)
                .findFirst()
                .orElse(null);
    }

    @Transactional(readOnly = true)
    public List<Pending> unassigned(UUID actorId) {
        if (!identities.isSystemAdministrator(actorId))
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        return pending(null).stream().filter(item -> !eligible(item)).map(Assignment::pending).toList();
    }

    private boolean eligible(Assignment item) {
        var snapshot = approvalPolicies.fromJson(item.policyJson());
        return approvalPolicies.canApprove(
                item.pending().approverId(), item.opType(), snapshot,
                item.pending().provinceId(), item.cityId(), item.initiatorId());
    }
}
