package com.pluto.ndi.workflow.service;

import com.pluto.ndi.capabilities.review.service.*;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.projects.service.*;
import com.pluto.ndi.revenue.service.RevenueService;
import com.pluto.ndi.shared.web.PageResponse;
import com.pluto.ndi.workflow.dto.*;
import com.pluto.ndi.workflow.dto.UnifiedNotification.Source;
import com.pluto.ndi.workflow.mapper.UnifiedNotificationMapper;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UnifiedNotificationService {
    private final IdentityDirectory identity;
    private final ProjectApprovalNotificationService approvals;
    private final ProjectInactivityService inactivity;
    private final ProjectNotificationSummaryService projects;
    private final RevenueService revenue;
    private final AgentReviewAccess access;
    private final AgentReviewService agents;
    private final FormalService formal;
    private final UnifiedNotificationMapper mapper;

    public UnifiedNotificationService(IdentityDirectory identity, ProjectApprovalNotificationService approvals,
            ProjectInactivityService inactivity, ProjectNotificationSummaryService projects, RevenueService revenue,
            AgentReviewAccess access, AgentReviewService agents, FormalService formal, UnifiedNotificationMapper mapper) {
        this.identity = identity;
        this.approvals = approvals;
        this.inactivity = inactivity;
        this.projects = projects;
        this.revenue = revenue;
        this.access = access;
        this.agents = agents;
        this.formal = formal;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public ProjectNotificationCounts counts(UUID actor) {
        var p = projects.counts(actor);
        var r = revenue.workflowCounts(actor);
        var a = agents.counts(actor);
        long tickets = identity.hasPermission(actor, "approvals:view")
                ? formal.tickets(actor, "inbox", 0, 1).totalElements() : 0;
        return new ProjectNotificationCounts(p.count() + r.unread() + a.get("unread"), p.approvalUnreadCount(),
                p.inactivityPendingCount(), p.pendingApprovalCount() + r.pending() + a.get("pending") + tickets,
                p.inactivityUnreadCount());
    }

    @Transactional(readOnly = true)
    public WorkflowPage<UnifiedNotification> list(UUID actor, Source source, Boolean read, int page, int size) {
        require(actor);
        var rows = new ArrayList<UnifiedNotification>();
        if (source == null || source == Source.APPROVAL) {
            WorkflowPage.loadAll(request -> PageResponse.from(approvals.findMine(actor, request))).forEach(n ->
                    rows.add(new UnifiedNotification(n.id(), Source.APPROVAL, "商机审批通知",
                            UnifiedNotificationMapper.event(n.eventKind()), "/approvals/" + n.requestId(),
                            n.readAt(), n.createdAt())));
        }
        if (source == null || source == Source.INACTIVITY) {
            identity.findPermissionScope(actor, "notifications:view")
                    .ifPresent(scope -> rows.addAll(mapper.inactivity(actor, scope::contains)));
        }
        if (source == null || source == Source.REVENUE) {
            revenue.workflowNotices(actor, null).forEach(n -> rows.add(new UnifiedNotification(n.id(),
                    Source.REVENUE, "计收通知", n.message(), "/revenue/" + n.entryId(), n.readAt(), n.createdAt())));
        }
        if ((source == null || source == Source.AGENT_REVIEW) && access.hasAccess(actor)) {
            var args = new ArrayList<Object>();
            args.add(actor.toString());
            String scope = access.predicate(actor, args) + " AND " + access.provincePredicate(actor, "notifications:view", args);
            rows.addAll(mapper.agent(scope, args));
        }
        if (read != null) rows.removeIf(n -> read != (n.readAt() != null));
        rows.sort(Comparator.comparing(UnifiedNotification::createdAt).reversed()
                .thenComparing(UnifiedNotification::sourceType).thenComparing(UnifiedNotification::id));
        return WorkflowPage.of(rows, page, size);
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void read(UUID actor, UUID id, Source source) {
        require(actor);
        switch (source) {
            case APPROVAL -> approvals.markRead(actor, id);
            case INACTIVITY -> inactivity.markRead(actor, id);
            case AGENT_REVIEW -> agents.readNotice(actor, id);
            case REVENUE -> {
                if (revenue.workflowNotices(actor, id).isEmpty()) throw RolePermissionService.forbidden();
                revenue.read(actor, id);
            }
        }
    }

    private void require(UUID actor) {
        if (!identity.hasPermission(actor, "notifications:view")) throw RolePermissionService.forbidden();
    }
}
