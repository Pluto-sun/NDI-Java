package com.pluto.ndi.projects.service;

import com.pluto.ndi.shared.audit.AuditWriter;
import java.time.Clock;
import java.time.Instant;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectReminderAudience;
import com.pluto.ndi.identity.service.ProjectReminderForwarding;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectInactivityCase;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.mapper.ProjectInactivityMapper;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** 督办周期与项目变更共用项目行锁，避免升级、转发和闭环互相穿透。 */
@Service
public class ProjectInactivityService {
    private final AuditWriter operationAudit;
    private com.pluto.ndi.identity.service.ReminderConfigurationService reminderConfiguration;
    private com.pluto.ndi.projects.mapper.ProjectReminderAttemptMapper attempts;
    private final ProjectRepository projects;
    private final ProjectInactivityMapper mapper;
    private final ProjectAccessService access;
    private final IdentityDirectory identities;
    private final Clock clock;
    private final ProjectResponsiblePersonStore people;

    @org.springframework.beans.factory.annotation.Autowired
    public ProjectInactivityService(AuditWriter operationAudit, ProjectRepository projects, ProjectInactivityMapper mapper,
            ProjectAccessService access, IdentityDirectory identities, Clock clock,ProjectResponsiblePersonStore people,
            com.pluto.ndi.identity.service.ReminderConfigurationService reminderConfiguration,
            com.pluto.ndi.projects.mapper.ProjectReminderAttemptMapper attempts) {
        this(operationAudit, projects, mapper, access, identities, clock, people);
        this.reminderConfiguration = reminderConfiguration;
        this.attempts = attempts;
    }

    public ProjectInactivityService(AuditWriter operationAudit, ProjectRepository projects, ProjectInactivityMapper mapper,
            ProjectAccessService access, IdentityDirectory identities, Clock clock,ProjectResponsiblePersonStore people) {
        this.operationAudit = operationAudit;
        this.projects = projects;
        this.mapper = mapper;
        this.access = access;
        this.identities = identities;
        this.clock = clock;
        this.people=people;
    }

    public record ScanResult(UUID caseId, String audience, int recipients, boolean delivered, String status) { }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Optional<ScanResult> recordIfDue(UUID projectId, Instant now) {
        var project = projects.findLockedById(projectId).orElse(null);
        if (project == null || !ProjectStage.valueOf(project.currentStageCode()).inactivityEnabled()) {
            return Optional.empty();
        }
        mapper.initialize(project);
        long days = Duration.between(mapper.activity(projectId, true).lastActivityAt(), now).toDays();
        return days < 30 ? Optional.empty() : Optional.of(record(project, days, now));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ScanResult trigger(UUID actorId, UUID projectId, int days) {
        if (!identities.isSystemAdministrator(actorId)) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
        if (days != 30 && days != 33 && days != 36) {
            throw new BusinessException(ProjectErrorCode.INACTIVITY_INVALID_TRIGGER);
        }
        var project = projects.findLockedById(projectId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        if (!ProjectStage.valueOf(project.currentStageCode()).inactivityEnabled()) {
            throw new BusinessException(ProjectErrorCode.TERMINATED_READ_ONLY);
        }
        var now = Instant.now(clock);
        var result = record(project, days, now);
        audit(projectId, result.caseId(), actorId, "INACTIVITY_MANUAL_TRIGGER", days + "天督办演练", now);
        return result;
    }

    private ScanResult record(ProjectEntity project, long days, Instant now) {
        mapper.initialize(project);
        var activity = mapper.activity(project.id(), true);
        var existing = mapper.findCycle(project.id(), activity.revision());
        var caseId = existing.map(ProjectInactivityCase::id).orElseGet(() -> mapper.open(project, activity, now));
        var audience = days >= 36 ? ProjectReminderAudience.GROUP
                : days >= 33 ? ProjectReminderAudience.INTERFACE : ProjectReminderAudience.PROVINCE;
        if (existing.filter(item -> !"OPEN".equals(item.status())).isPresent())
            return new ScanResult(caseId, audience.name(), 0, false, "ALREADY_HANDLED");
        if (audience == ProjectReminderAudience.INTERFACE && existing.map(ProjectInactivityCase::interfaceSentAt).orElse(null) != null
                || audience == ProjectReminderAudience.GROUP && (existing.map(ProjectInactivityCase::groupSentAt).orElse(null) != null || attempts.attempted(caseId, "GROUP"))
                || audience == ProjectReminderAudience.PROVINCE && (existing.map(ProjectInactivityCase::provinceSentAt).orElse(null) != null || attempts.attempted(caseId, "PROVINCE")))
            return new ScanResult(caseId, audience.name(), 0, false, "ALREADY_HANDLED");
        return deliver(project, caseId, audience, null, now);
    }

    private ScanResult deliver(ProjectEntity project, UUID caseId, ProjectReminderAudience audience, UUID actor, Instant now) {
        var configured = audience == ProjectReminderAudience.INTERFACE ? null
                : reminderConfiguration.read(audience == ProjectReminderAudience.GROUP ? "GROUP" : project.provinceId().toString());
        var targets = configured == null
                ? identities.findProjectReminderRecipients(project.provinceId(), null, audience).stream().map(ProjectUser::id).toList()
                : configured.recipients().stream().map(com.pluto.ndi.identity.service.ReminderConfigurationService.Candidate::id).toList();
        var valid = configured == null ? targets : configured.recipients().stream()
                .filter(com.pluto.ndi.identity.service.ReminderConfigurationService.Candidate::valid)
                .map(com.pluto.ndi.identity.service.ReminderConfigurationService.Candidate::id).toList();
        var sent = new ArrayList<UUID>();
        var failures = new ArrayList<String>();
        if (valid.isEmpty()) failures.add("未配置有效督办接收人");
        if (valid.size() < targets.size()) failures.add("部分配置账号已停用或失去所需角色");
        for (var recipient : valid) {
            try {
                mapper.deliverNotice(caseId, recipient, audience.name(), now);
                sent.add(recipient);
            } catch (org.springframework.dao.DataAccessException failure) {
                failures.add("账号 " + recipient + " 通知写入失败");
            }
        }
        String reason = failures.isEmpty() ? null : String.join("；", failures);
        attempts.record(caseId, audience.name(), actor, targets, sent, reason, now);
        if (!sent.isEmpty()) mapper.escalated(caseId, audience, now);
        audit(project.id(), caseId, actor, "INACTIVITY_REMINDER_" + audience.name(),
                "配置目标=" + targets + "；实际接收=" + sent + (reason == null ? "" : "；失败=" + reason), now);
        if (sent.isEmpty() && audience == ProjectReminderAudience.PROVINCE) {
            // 转交成功单独记接口人层级，省分失败仍留在尝试记录中。
            return deliver(project, caseId, ProjectReminderAudience.INTERFACE, actor, now);
        }
        if (reason != null && audience == ProjectReminderAudience.GROUP) {
            for (var administrator : identities.findEnabledProjectUsers().stream()
                    .filter(user -> user.roleCodes().contains("SYSTEM_ADMIN")).toList()) {
                mapper.notice(caseId, administrator.id(), "ADMIN_ALERT", now, false);
            }
        }
        return new ScanResult(caseId, audience.name(), sent.size(), !sent.isEmpty(),
                reason == null ? "DELIVERED" : sent.isEmpty() ? "NO_RECIPIENTS" : "PARTIAL_FAILURE");
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ScanResult retryGroup(UUID actor, UUID caseId) {
        reminderConfiguration.requireAdmin(actor);
        var reference = findCase(caseId);
        var project = projects.findLockedById(reference.projectId())
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        var item = mapper.findLocked(caseId).orElseThrow();
        if (!"OPEN".equals(item.status()) || item.activityRevision() != mapper.activity(project.id(), true).revision()
                || !ProjectStage.valueOf(project.currentStageCode()).inactivityEnabled())
            throw new BusinessException(ProjectErrorCode.INACTIVITY_NOT_ACTIONABLE);
        if (!attempts.failed(caseId, "GROUP"))
            throw new BusinessException(ProjectErrorCode.INACTIVITY_NOT_ACTIONABLE);
        return deliver(project, caseId, ProjectReminderAudience.GROUP, actor, Instant.now(clock));
    }

    @Transactional(readOnly = true)
    public List<com.pluto.ndi.projects.mapper.ProjectReminderAttemptMapper.Failure> failures(UUID actor) {
        reminderConfiguration.requireAdmin(actor);
        return attempts.failures();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void initialize(ProjectEntity project, Instant lastActivityAt) {
        mapper.initialize(project, lastActivityAt);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void resolveAfterActivity(ProjectEntity project, UUID actorId, Instant at) {
        mapper.initialize(project);
        mapper.recordActivity(project.id(), at);
        if (mapper.close(project.id(), actorId, at) > 0)
            audit(project.id(), null, actorId, "INACTIVITY_RESOLVED", "项目发生变动，督办闭环", at);
    }

    private void audit(UUID project, UUID caseId, UUID actor, String action, String note, Instant at) {
        var detail = new java.util.LinkedHashMap<String, Object>();
        detail.put("caseId", caseId);
        detail.put("note", note);
        detail.put("activityAt", at.toString());
        operationAudit.record(actor, "PROJECT", project, action, detail);
    }

    @Transactional(readOnly = true)
    public Page<ProjectInactivitySummary> findMine(UUID actorId, boolean history, Pageable page) {
        requireNotifications(actorId);
        var scope = identities.findPermissionScope(actorId, "notifications:view");
        if (scope.isEmpty()) return Page.empty(page);
        var cases = mapper.findMine(actorId, scope.get(), history, page);
        var unread = mapper.unreadCases(actorId, cases.stream().map(ProjectInactivityCase::id).toList());
        var dispatches = mapper.dispatchEvents(cases.stream().map(ProjectInactivityCase::id).toList());
        return cases.map(item -> {
            var events = new ArrayList<>(dispatches.getOrDefault(item.id(), List.of()));
            if (identities.isSystemAdministrator(actorId)) {
                attempts.history(item.id()).stream()
                        .forEach(failure -> events.add(new ProjectInactivityEvent("DELIVERY_FAILED",
                                failure.audience() + "督办通知失败：" + failure.reason(),
                                java.time.LocalDateTime.parse(failure.attemptedAt().replace(' ', 'T')).toInstant(java.time.ZoneOffset.UTC))));
            }
            if (item.provinceSentAt() != null) events.add(new ProjectInactivityEvent("PROVINCE",
                    "系统发起30天未变动省分督办", item.provinceSentAt()));
            if (item.interfaceSentAt() != null) events.add(new ProjectInactivityEvent("INTERFACE",
                    "系统发起33天未变动接口人督办", item.interfaceSentAt()));
            if (item.groupSentAt() != null) events.add(new ProjectInactivityEvent("GROUP",
                    "系统发起36天未变动集团督办", item.groupSentAt()));
            if (item.closedAt() != null) events.add(new ProjectInactivityEvent("RESOLVED",
                    "项目发生有效更新，督办闭环", item.closedAt()));
            events.sort(Comparator.comparing(ProjectInactivityEvent::occurredAt));
            boolean canForward = !history && item.pending() && "OPEN".equals(item.status())
                    && identities.findProjectReminderForwarding(actorId, item.provinceId(), item.cityId()).isPresent();
            return new ProjectInactivitySummary(item.id(), item.projectId(), item.projectCode(), item.projectName(),
                    "RESOLVED".equals(item.status()) ? "RESOLVED" : history ? "FORWARDED" : "OPEN",
                    item.lastActivityAt(), item.createdAt(), item.closedAt(), canForward,
                    "OPEN".equals(item.status()) && unread.contains(item.id()), List.copyOf(events));
        });
    }

    @Transactional(readOnly = true)
    public long pendingCount(UUID actorId) {
        return identities.findPermissionScope(actorId, "notifications:view").map(scope -> mapper.pendingCount(actorId, scope)).orElse(0L);
    }

    @Transactional(readOnly = true)
    public long unreadCount(UUID actorId) {
        return identities.findPermissionScope(actorId, "notifications:view").map(scope -> mapper.unreadCount(actorId, scope)).orElse(0L);
    }

    /** 与转发共用项目锁；重复阅读幂等，重新转发后允许再次成为未读。 */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void markRead(UUID actorId, UUID caseId) {
        requireNotifications(actorId);
        var item = findCase(caseId);
        var project = projects.findLockedById(item.projectId())
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        requireNotificationScope(actorId, project);
        if (!mapper.hasNotice(caseId, actorId)) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
        if (mapper.markRead(caseId, actorId, Instant.now(clock)) > 0)
            operationAudit.record(actorId, "PROJECT_NOTIFICATION", caseId, "MARK_READ", java.util.Map.of());
    }

    @Transactional(readOnly = true)
    public Page<ProjectInactivityAudit> auditHistory(UUID actorId, UUID projectId, Pageable page) {
        access.requireReadable(actorId, projectId);
        return mapper.auditHistory(projectId, page);
    }

    @Transactional(readOnly = true)
    public List<ProjectUser> recipients(UUID actorId, UUID caseId) {
        requireNotifications(actorId);
        var item = findCase(caseId);
        var project = projects.findById(item.projectId())
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        requireNotificationScope(actorId, project);
        requireActionable(item, project, mapper.hasPendingNotice(item.id(), actorId));
        return route(actorId, project).recipients().stream().filter(user -> !user.id().equals(actorId)).toList();
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void forward(UUID actorId, UUID caseId, UUID recipientId, String note) {
        requireNotifications(actorId);
        var reference = findCase(caseId);
        var project = projects.findLockedById(reference.projectId())
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.NOT_FOUND));
        requireNotificationScope(actorId, project);
        var item = mapper.findLocked(caseId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.INACTIVITY_NOT_FOUND));
        requireActionable(item, project, mapper.lockPendingNotice(caseId, actorId));
        var route = route(actorId, project);
        if (recipientId == null || recipientId.equals(actorId) || note == null || note.isBlank()
                || note.trim().length() > 2000) {
            throw new BusinessException(ProjectErrorCode.INACTIVITY_INVALID_FORWARD);
        }
        var recipient = route.recipients().stream().filter(user -> user.id().equals(recipientId)).findFirst()
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.INACTIVITY_INVALID_FORWARD));
        var sender = identities.findProjectUser(actorId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        var now = Instant.now(clock);
        var handled = "INTERFACE_TO_PROVINCE".equals(route.route())
                ? identities.findProjectReminderRecipients(project.provinceId(), people.provinceAccount(project.id()),
                        ProjectReminderAudience.INTERFACE).stream().map(ProjectUser::id).toList()
                : List.of(actorId);
        mapper.handle(caseId, handled, now);
        mapper.dispatch(caseId, actorId, sender.displayName(), recipientId, recipient.displayName(),
                route.route(), note.trim(), now);
        mapper.notice(caseId, recipientId, "PROVINCE_TO_CITY".equals(route.route()) ? "CITY" : route.route(), now, true);
        audit(project.id(), caseId, actorId, "INACTIVITY_FORWARD", note.trim(), now);
    }

    private void requireNotifications(UUID actor) {
        if (!identities.hasPermission(actor, "notifications:view"))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    }

    private void requireNotificationScope(UUID actor, ProjectEntity project) {
        if (identities.findPermissionScope(actor, "notifications:view")
                .filter(scope -> scope.contains(project.provinceId(), project.cityId())).isEmpty())
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    }

    private ProjectInactivityCase findCase(UUID caseId) {
        return mapper.find(caseId).orElseThrow(() -> new BusinessException(ProjectErrorCode.INACTIVITY_NOT_FOUND));
    }

    private void requireActionable(ProjectInactivityCase item, ProjectEntity project, boolean pending) {
        if (!"OPEN".equals(item.status()) || item.activityRevision() != mapper.activity(project.id(), false).revision()
                || !ProjectStage.valueOf(project.currentStageCode()).inactivityEnabled()
                || !pending) {
            throw new BusinessException(ProjectErrorCode.INACTIVITY_NOT_ACTIONABLE);
        }
    }

    private ProjectReminderForwarding route(UUID actorId, ProjectEntity project) {
        return identities.findProjectReminderForwarding(actorId, project.provinceId(), project.cityId())
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
    }
}
