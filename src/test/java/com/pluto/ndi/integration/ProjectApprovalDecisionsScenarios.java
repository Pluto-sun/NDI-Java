package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.ApprovalNotificationKind;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.StageAdvanceCommand;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import static org.mockito.Mockito.when;

abstract class ProjectApprovalDecisionsScenarios extends ProjectFixture {

    @Test
    void conflictingNameChangeDoesNotOverwriteExistingProject() {
        var firstId = createProject();
        var secondId = createProject();
        var request = approvalService.submitMajorChange(cityUserId, firstId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "拟改名", "原－项目-2", null, null));

        var decided = approvalService.decide(provinceUserId, request.id(), true, null);

        assertThat(decided.status()).isEqualTo(ApprovalStatus.CONFLICT);
        assertThat(projectRepository.findById(firstId).orElseThrow().projectName()).isEqualTo("原项目");
        assertThat(projectRepository.findById(secondId).orElseThrow().projectName()).isEqualTo("原项目-2");
    }

    @Test
    void approvedNameChangeOnlyUpdatesFormalProjectAfterDecision() {
        var projectId = createProject();
        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户调整了正式项目名称", "更新后的项目", null, null));

        assertThat(request.status()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(Duration.between(request.submittedAt(), request.dueAt())).isEqualTo(Duration.ofHours(48));
        assertThat(projectRepository.findById(projectId).orElseThrow().projectName()).isEqualTo("原项目");

        var approved = approvalService.decide(provinceUserId, request.id(), true, "同意");
        assertThat(approved.status()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(projectRepository.findById(projectId).orElseThrow().projectName()).isEqualTo("更新后的项目");
        assertThat(approvalRepository.existsByProjectIdAndStatus(projectId, ApprovalStatus.PENDING)).isFalse();
    }

    @Test
    void rollbackClearsContractButTerminationPreservesIt() {
        var rollbackProjectId = createProject();
        setSignedProject(rollbackProjectId, "CONTRACT-ROLLBACK-" + UUID.randomUUID());
        var rollback = approvalService.submitMajorChange(cityUserId, rollbackProjectId, new MajorChangeCommand(
                MajorChangeType.STAGE_ROLLBACK, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户重新组织招投标", null, null, ProjectStage.BIDDING));
        approvalService.decide(provinceUserId, rollback.id(), true, null);
        var rolledBack = projectRepository.findById(rollbackProjectId).orElseThrow();
        assertThat(rolledBack.currentStageCode()).isEqualTo(ProjectStage.BIDDING.name());
        assertThat(rolledBack.contractNo()).isNull();
        assertThat(rolledBack.signedAmount()).isNull();

        var terminatedProjectId = createProject();
        var contractNo = "CONTRACT-TERMINATE-" + UUID.randomUUID();
        setSignedProject(terminatedProjectId, contractNo);
        var terminate = approvalService.submitMajorChange(provinceUserId, terminatedProjectId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.PROVINCE, interfaceUserId,
                "客户取消项目", null, null, null));
        approvalService.decide(interfaceUserId, terminate.id(), true, null);
        var terminated = projectRepository.findById(terminatedProjectId).orElseThrow();
        assertThat(terminated.currentStageCode()).isEqualTo(ProjectStage.TERMINATED.name());
        assertThat(terminated.contractNo()).isEqualTo(contractNo);
        assertThat(terminated.signedAmount()).isEqualByComparingTo("80.00");
    }

    @Test
    void enforcesSinglePendingAndUniqueApprover() {
        var projectId = createProject();
        var invalid = catchThrowable(() -> approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, interfaceUserId,
                "申请名称变更", "新名称", null, null)));
        assertThat(invalid).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) invalid).errorCode()).isEqualTo(ProjectErrorCode.APPROVER_INVALID);

        var adminId = UUID.randomUUID();
        addUserInProvince(adminId, null, null, "SYSTEM_ADMIN");
        var adminApprover = catchThrowable(() -> approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, adminId,
                "申请名称变更", "新名称", null, null)));
        assertThat(adminApprover).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) adminApprover).errorCode()).isEqualTo(ProjectErrorCode.APPROVER_INVALID);

        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "申请名称变更", "新名称", null, null));
        var duplicate = catchThrowable(() -> approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "项目停止", null, null, null)));
        assertThat(duplicate).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) duplicate).errorCode()).isEqualTo(ProjectErrorCode.PENDING_APPROVAL_EXISTS);

        var unauthorized = catchThrowable(() -> approvalService.decide(interfaceUserId, request.id(), true, null));
        assertThat(unauthorized).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) unauthorized).errorCode()).isEqualTo(ProjectErrorCode.APPROVAL_FORBIDDEN);
        assertThat(approvalService.withdraw(cityUserId, request.id()).status()).isEqualTo(ApprovalStatus.WITHDRAWN);
        assertThat(projectRepository.findById(projectId).orElseThrow().projectName()).isEqualTo("原项目");
    }

    @Test
    void rejectsInvalidAmountAndRequiresRejectionOpinion() {
        var projectId = createProject();
        var amountError = catchThrowable(() -> approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TOTAL_AMOUNT, ProjectInitiatorLevel.CITY, provinceUserId,
                "项目预算缩减", null, new BigDecimal("50.00"), null)));
        assertThat(amountError).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) amountError).errorCode()).isEqualTo(ProjectErrorCode.INVALID_CATEGORY_AMOUNT);

        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TOTAL_AMOUNT, ProjectInitiatorLevel.CITY, provinceUserId,
                "项目预算增加", null, new BigDecimal("120.00"), null));
        var noOpinion = catchThrowable(() -> approvalService.decide(provinceUserId, request.id(), false, " "));
        assertThat(noOpinion).isInstanceOf(BusinessException.class);
        assertThat(approvalService.decide(provinceUserId, request.id(), false, "缺少预算依据").status())
                .isEqualTo(ApprovalStatus.REJECTED);
        assertThat(projectRepository.findById(projectId).orElseThrow().totalAmount()).isEqualByComparingTo("100.00");
    }

    @Test
    void marksStaleRequestConflictedWithoutApplyingProposal() {
        var projectId = createProject();
        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "名称调整", "建议名称", null, null));
        jdbc.update("UPDATE project_project SET version_no = version_no + 1 WHERE id = UUID_TO_BIN(?)", projectId.toString());

        var result = approvalService.decide(provinceUserId, request.id(), true, null);
        assertThat(result.status()).isEqualTo(ApprovalStatus.CONFLICT);
        assertThat(projectRepository.findById(projectId).orElseThrow().projectName()).isEqualTo("原项目");
    }

    @Test
    void advancesOnlyToBiddingAfterApprovalAndValidatedEvidence() {
        var projectId = createProject();
        var awardId = createAvailableDocument(projectId, "AWARD_NOTICE");
        when(documentDirectory.isUsable("PROJECT", projectId, awardId, "AWARD_NOTICE")).thenReturn(true);
        var occurredOn = LocalDate.now(ZoneId.of("Asia/Shanghai"));

        var missingMonth = catchThrowable(() -> stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId, occurredOn,
                null, null, null, null, null)));
        assertThat(missingMonth).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) missingMonth).errorCode()).isEqualTo(ProjectErrorCode.BID_MONTH_REQUIRED);
        var invalidMonth = catchThrowable(() -> stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId, occurredOn,
                null, null, null, null, null, "2026-13")));
        assertThat(((BusinessException) invalidMonth).errorCode()).isEqualTo(ProjectErrorCode.BID_MONTH_REQUIRED);

        var bidding = stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId, occurredOn,
                null, null, null, "客户方案已确认", "安排招投标", "2026-01"));
        assertThat(projectRepository.findById(projectId).orElseThrow().plannedBidMonth()).isNull();
        assertThat(projectRepository.findById(projectId).orElseThrow().currentStageCode())
                .isEqualTo(ProjectStage.SOLUTION_EXCHANGE.name());
        var wrongApprover = catchThrowable(() -> approvalService.decide(provinceUserId, bidding.id(), true, null));
        assertThat(wrongApprover).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) wrongApprover).errorCode()).isEqualTo(ProjectErrorCode.APPROVAL_FORBIDDEN);
        assertThat(approvalService.decide(interfaceUserId, bidding.id(), true, null).status())
                .isEqualTo(ApprovalStatus.APPROVED);
        assertThat(projectRepository.findById(projectId).orElseThrow().plannedBidMonth())
                .isEqualTo(LocalDate.of(2026, 1, 1));

        for (var stage : List.of(ProjectStage.SIGNED, ProjectStage.COLLECTION, ProjectStage.LEGACY_SIGNED,
                ProjectStage.CONVERTED)) {
            var invalid = catchThrowable(() -> stageService.submit(provinceUserId, projectId, new StageAdvanceCommand(
                    ProjectInitiatorLevel.PROVINCE, stage, interfaceUserId, occurredOn,
                    awardId, null, null, null, null)));
            assertThat(((BusinessException) invalid).errorCode()).isEqualTo(ProjectErrorCode.INVALID_STAGE_ADVANCEMENT);
        }
        var project = projectRepository.findById(projectId).orElseThrow();
        assertThat(project.currentStageCode()).isEqualTo(ProjectStage.BIDDING.name());
        assertThat(project.opportunityDate()).isEqualTo(project.updatedAt());
        assertThat(project.contractNo()).isNull();
        assertThat(project.signedAmount()).isNull();
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM project_stage_milestone WHERE project_id = UUID_TO_BIN(?)",
                Integer.class, projectId.toString())).isEqualTo(2);
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM project_progress WHERE project_id = UUID_TO_BIN(?)",
                Integer.class, projectId.toString())).isEqualTo(2);
    }

    @Test
    void oldPendingBiddingUsesTheValidProjectMonthOrConflictsWithoutOne() {
        for (boolean hasProjectMonth : List.of(true, false)) {
            var projectId = createProject();
            if (hasProjectMonth) {
                jdbc.update("UPDATE project_project SET planned_bid_month='2026-07-01' WHERE id=UUID_TO_BIN(?)",
                        projectId.toString());
            }
            var request = stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                    ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId,
                    LocalDate.now(ZoneId.of("Asia/Shanghai")), null, null, null, null, null, "2026-10"));
            jdbc.update("UPDATE project_approval_request SET proposed_planned_bid_month=NULL WHERE id=UUID_TO_BIN(?)",
                    request.id().toString());
            assertThat(approvalService.decide(interfaceUserId, request.id(), true, null).status())
                    .isEqualTo(hasProjectMonth ? ApprovalStatus.APPROVED : ApprovalStatus.CONFLICT);
            var after = projectRepository.findById(projectId).orElseThrow();
            assertThat(after.currentStageCode()).isEqualTo(hasProjectMonth ? "BIDDING" : "SOLUTION_EXCHANGE");
            assertThat(after.plannedBidMonth()).isEqualTo(hasProjectMonth ? LocalDate.of(2026, 7, 1) : null);
        }
    }

    @Test
    void rejectsWrongStageEvidenceAndUnsignedCollection() {
        var projectId = createProject();
        var awardId = createAvailableDocument(projectId, "AWARD_NOTICE");
        var occurredOn = LocalDate.now(ZoneId.of("Asia/Shanghai"));
        var wrongEvidence = catchThrowable(() -> stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId, occurredOn,
                awardId, null, null, null, null)));
        assertThat(wrongEvidence).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) wrongEvidence).errorCode()).isEqualTo(ProjectErrorCode.STAGE_EVIDENCE_REQUIRED);

        var skipped = catchThrowable(() -> stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                ProjectInitiatorLevel.CITY, ProjectStage.COLLECTION, interfaceUserId, occurredOn,
                null, "CONTRACT", new BigDecimal("50.00"), null, null)));
        assertThat(skipped).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) skipped).errorCode()).isEqualTo(ProjectErrorCode.INVALID_STAGE_ADVANCEMENT);
    }

    @Test
    void blocksRetiredApprovalsEvenWithContractCollisionAndAllowsRejectionAndWithdrawal() {
        var otherProjectId = createProject();
        var contractNo = "SHARED-" + UUID.randomUUID();
        setSignedProject(otherProjectId, contractNo);
        for (var target : List.of("SIGNED", "COLLECTION")) {
            var projectId = createProject();
            var request = stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                    ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId,
                    LocalDate.now(ZoneId.of("Asia/Shanghai")), null, null, null, null, null, "2026-10"));
            jdbc.update("""
                    UPDATE project_approval_request SET target_stage_code=?, proposed_contract_no=?
                    WHERE id=UUID_TO_BIN(?)
                    """, target, contractNo, request.id().toString());
            var failure = catchThrowable(() -> approvalService.decide(interfaceUserId, request.id(), true, null));
            assertThat(((BusinessException) failure).errorCode()).isEqualTo(ProjectErrorCode.RETIRED_STAGE);
            assertThat(projectRepository.findById(projectId).orElseThrow().currentStageCode()).isEqualTo("SOLUTION_EXCHANGE");
            if (target.equals("SIGNED"))
                assertThat(approvalService.withdraw(cityUserId, request.id()).status()).isEqualTo(ApprovalStatus.WITHDRAWN);
            else
                assertThat(approvalService.decide(interfaceUserId, request.id(), false, "请重提").status()).isEqualTo(ApprovalStatus.REJECTED);
        }
    }

    @Test
    void inboxAndNotificationsStayScopedToTheAssignedUsers() throws Exception {
        var projectId = createProject();
        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户调整名称", "新的项目名称", null, null));

        var tasks = inboxService.findPending(provinceUserId, PageRequest.of(0, 20));
        assertThat(tasks.getContent()).extracting(task -> task.requestId()).contains(request.id());
        mockMvc.perform(get("/api/v1/projects/approvals/inbox")
                        .header("X-NDI-Actor-Id", provinceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].requestId").value(request.id().toString()));
        assertThat(inboxService.findPending(interfaceUserId, PageRequest.of(0, 20)).getContent()).isEmpty();
        var notice = notificationService.findMine(provinceUserId, PageRequest.of(0, 20)).getContent().getFirst();
        assertThat(notice.requestId()).isEqualTo(request.id());
        assertThat(notice.kind()).isEqualTo(ApprovalNotificationKind.SUBMITTED);
        assertThat(notice.readAt()).isNull();
        var wrongRecipient = catchThrowable(() -> notificationService.markRead(interfaceUserId, notice.id()));
        assertThat(wrongRecipient).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) wrongRecipient).errorCode()).isEqualTo(ProjectErrorCode.NOTIFICATION_NOT_FOUND);
        assertThat(notificationService.markRead(provinceUserId, notice.id()).readAt()).isNotNull();

        approvalService.decide(provinceUserId, request.id(), false, "名称尚未确认");
        assertThat(inboxService.findPending(provinceUserId, PageRequest.of(0, 20)).getContent()).isEmpty();
        assertThat(notificationService.findMine(cityUserId, PageRequest.of(0, 20)).getContent())
                .extracting(notification -> notification.kind()).contains(ApprovalNotificationKind.REJECTED);
    }

    @Test
    void overdueReminderIsIdempotentAndStopsAfterWithdrawal() {
        var projectId = createProject();
        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "名称变更", "新的项目名称", null, null));

        assertThat(reminderWriter.recordIfDue(request.id(), request.dueAt().minusSeconds(1))).isFalse();
        reminderWriter.recordIfDue(request.id(), request.dueAt().plusSeconds(1));
        reminderWriter.recordIfDue(request.id(), request.dueAt().plusSeconds(2));
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_approval_notification
                WHERE request_id = UUID_TO_BIN(?) AND kind = 'OVERDUE'
                """, Integer.class, request.id().toString())).isEqualTo(1);

        reminderWriter.recordIfDue(request.id(), request.dueAt().plusSeconds(24 * 60 * 60 + 1));
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_approval_notification
                WHERE request_id = UUID_TO_BIN(?) AND kind = 'OVERDUE'
                """, Integer.class, request.id().toString())).isEqualTo(2);
        approvalService.withdraw(cityUserId, request.id());
        assertThat(reminderWriter.recordIfDue(request.id(), request.dueAt().plusSeconds(48 * 60 * 60))).isFalse();
        assertThat(notificationService.findMine(provinceUserId, PageRequest.of(0, 20)).getContent())
                .extracting(notification -> notification.kind())
                .contains(ApprovalNotificationKind.WITHDRAWN, ApprovalNotificationKind.OVERDUE);
    }

    @Test
    void scheduledScanCreatesOneReminderForAnOverduePendingRequest() {
        var projectId = createProject();
        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "名称变更", "新的项目名称", null, null));
        var secondProjectId = createProject();
        var secondRequest = approvalService.submitMajorChange(cityUserId, secondProjectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "名称变更", "另一个项目名称", null, null));
        jdbc.update("""
                UPDATE project_approval_request SET due_at = NOW(6) - INTERVAL 1 SECOND
                WHERE id IN (UUID_TO_BIN(?), UUID_TO_BIN(?))
                """, request.id().toString(), secondRequest.id().toString());

        var first = approvalRepository.findOverdueAfter(
                ApprovalStatus.PENDING, Instant.now().plusSeconds(5), Instant.EPOCH,
                new UUID(0, 0), PageRequest.of(0, 1)).getFirst();
        var second = approvalRepository.findOverdueAfter(
                ApprovalStatus.PENDING, Instant.now().plusSeconds(5), first.dueAt(),
                first.id(), PageRequest.of(0, 1)).getFirst();
        assertThat(List.of(first.id(), second.id())).containsExactlyInAnyOrder(request.id(), secondRequest.id());

        reminderJob.scan();
        reminderJob.scan();

        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_approval_notification
                WHERE request_id = UUID_TO_BIN(?) AND kind = 'OVERDUE'
                """, Integer.class, request.id().toString())).isEqualTo(1);
        assertThat(inboxService.findPending(provinceUserId, PageRequest.of(0, 20)).getContent())
                .anySatisfy(task -> {
                    assertThat(task.requestId()).isEqualTo(request.id());
                    assertThat(task.overdue()).isTrue();
                });
    }
}
