package com.pluto.ndi.projects.service;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 商机域小计。待审批与商机收件箱共用在途资格，跨域总数由 workflow 聚合。 */
@Service
public class ProjectNotificationSummaryService {
    private final ProjectApprovalNotificationService notifications;
    private final ProjectInactivityService inactivity;
    private final ProjectApprovalInboxService approvals;

    public ProjectNotificationSummaryService(ProjectApprovalNotificationService notifications,
            ProjectInactivityService inactivity, ProjectApprovalInboxService approvals) {
        this.notifications = notifications; this.inactivity = inactivity; this.approvals = approvals;
    }

    @Transactional(readOnly = true)
    public ProjectNotificationCounts counts(UUID actorId) {
        long unread = notifications.unreadCount(actorId);
        long pendingCases = inactivity.pendingCount(actorId);
        long unreadCases = inactivity.unreadCount(actorId);
        return new ProjectNotificationCounts(unread + unreadCases, unread, pendingCases,
                approvals.counts(actorId).pendingCount(), unreadCases);
    }
}
