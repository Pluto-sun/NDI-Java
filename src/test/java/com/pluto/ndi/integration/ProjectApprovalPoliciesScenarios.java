package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.pluto.ndi.identity.dto.ApprovalMode;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApprovalPolicySaveRequest;
import com.pluto.ndi.identity.dto.ApprovalPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.StageAdvanceCommand;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

abstract class ProjectApprovalPoliciesScenarios extends ProjectFixture {

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"CITY", "PROVINCE", "STAGE"})
    void selfApprovalRequiresLiveGrantAndCompletesThroughHttp(String kind) throws Exception {
        var admin = UUID.randomUUID();
        addUser(admin, "SYSTEM_ADMIN", false);
        var opType = kind.equals("STAGE") ? ApprovalOperationType.PROJECT_STAGE
                : kind.equals("CITY") ? ApprovalOperationType.PROJECT_CITY_CHANGE
                : ApprovalOperationType.PROJECT_PROVINCE_CHANGE;
        var originalPolicy = approvalPolicyService.getSnapshot(admin);
        try {
            updatePolicyRule(admin, opType, "CITY_REPORTER", ApprovalMode.REQUIRED,
                    ApproverTargetType.ROLE, List.of("CITY_REPORTER"), List.of());
            mockMvc.perform(get(kind.equals("STAGE") ? "/api/v1/projects/stage-approvers" : "/api/v1/projects/major-change-approvers")
                            .header("X-NDI-Actor-Id", cityUserId.toString())
                            .param("provinceId", provinceId.toString()).param("cityId", cityId.toString())
                            .param("initiatorLevel", kind.equals("PROVINCE") ? "PROVINCE" : "CITY"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[?(@.id == '%s')]".formatted(cityUserId)).isNotEmpty());
            var project = createProject();
            var response = mockMvc.perform(selfApprovalSubmission(kind, project))
                    .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
            var request = UUID.fromString(json.readTree(response).path("data").path("id").asText());
            assertThat(inboxService.findPending(cityUserId, PageRequest.of(0, 20)).getContent())
                    .extracting(task -> task.requestId()).containsExactly(request);
            assertThat(inboxService.counts(cityUserId).pendingCount()).isEqualTo(1);
            mockMvc.perform(post("/api/v1/projects/approvals/{id}/decision", request)
                            .header("X-NDI-Actor-Id", cityUserId.toString()).contentType("application/json")
                            .content("{\"approved\":true}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("APPROVED"));
            assertThat(inboxService.counts(cityUserId).pendingCount()).isZero();
            if (kind.equals("STAGE"))
                assertThat(projectService.findDetail(cityUserId, project).currentStageCode()).isEqualTo("BIDDING");
            else assertThat(projectService.findDetail(cityUserId, project).projectName()).isEqualTo("本人审批生效");
            var pendingProject = createProject();
            var pendingResponse = mockMvc.perform(selfApprovalSubmission(kind, pendingProject))
                    .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
            var pendingRequest = UUID.fromString(json.readTree(pendingResponse).path("data").path("id").asText());
            var otherCity = UUID.randomUUID();
            jdbc.update("INSERT INTO organization_city (id,province_id,city_code,city_name,enabled) VALUES (UUID_TO_BIN(?),UUID_TO_BIN(?),?,?,true)",
                    otherCity.toString(), provinceId.toString(), otherCity.toString().replace("-", ""), "其他地市");
            jdbc.update("UPDATE identity_user_account SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    otherCity.toString(), cityUserId.toString());
            assertThat(inboxService.findPending(cityUserId, PageRequest.of(0, 20))).isEmpty();
            mockMvc.perform(selfApprovalSubmission(kind, project)).andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/projects/approvals/{id}", pendingRequest)
                            .header("X-NDI-Actor-Id", cityUserId.toString())).andExpect(status().isForbidden());
            mockMvc.perform(post("/api/v1/projects/approvals/{id}/decision", pendingRequest)
                            .header("X-NDI-Actor-Id", cityUserId.toString()).contentType("application/json")
                            .content("{\"approved\":true}")).andExpect(status().isForbidden());
            jdbc.update("UPDATE identity_user_account SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    cityId.toString(), cityUserId.toString());
            assertThat(inboxService.findPending(cityUserId, PageRequest.of(0, 20)).getContent())
                    .extracting(task -> task.requestId()).containsExactly(pendingRequest);
        } finally {
            restorePolicy(admin, originalPolicy);
        }
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder selfApprovalSubmission(
            String kind, UUID project) throws Exception {
        return post(kind.equals("STAGE") ? "/api/v1/projects/{id}/stage-advancements" : "/api/v1/projects/{id}/major-changes", project)
                            .header("X-NDI-Actor-Id", cityUserId.toString()).contentType("application/json")
                            .content(json.writeValueAsString(kind.equals("STAGE")
                                    ? Map.of("initiatorLevel", "CITY", "targetStage", "BIDDING", "approverId", cityUserId,
                                            "stageOccurredOn", LocalDate.now(ZoneId.of("Asia/Shanghai")).toString(),
                                            "plannedBidMonth", "2026-12")
                                    : Map.of("changeType", "PROJECT_NAME", "initiatorLevel", kind, "approverId", cityUserId,
                                            "reason", "本人确认", "projectName", "本人审批生效")));
    }

    @Test
    void notificationCountDimensionsFollowCurrentGrantsIndependently() throws Exception {
        var admin = UUID.randomUUID();
        addUser(admin, "SYSTEM_ADMIN", false);
        var project = createProject();
        approvalService.submitMajorChange(cityUserId, project, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "等待审批", "待审批数量验证", null, null));
        var endpoint = "/api/v1/projects/notification-counts";
        var role = "/api/v1/admin/role-permissions/PROVINCE_REPORTER";
        var record = mockMvc.perform(get(role).header("X-NDI-Actor-Id", admin.toString()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var saved = json.readTree(record).path("data");
        var keys = new java.util.HashSet<String>();
        saved.path("permissions").forEach(value -> keys.add(value.asText()));
        long version = saved.path("version").asLong();
        try {
            mockMvc.perform(get(endpoint).header("X-NDI-Actor-Id", provinceUserId.toString()))
                    .andExpect(jsonPath("$.data.pendingApprovalCount").value(1))
                    .andExpect(jsonPath("$.data.count").value(1));
            keys.remove("approvals:view");
            saveRolePermissions(admin, role, version++, keys);
            mockMvc.perform(get(endpoint).header("X-NDI-Actor-Id", provinceUserId.toString()))
                    .andExpect(jsonPath("$.data.pendingApprovalCount").value(0))
                    .andExpect(jsonPath("$.data.count").value(1));
            keys.add("approvals:view");
            keys.remove("notifications:view");
            saveRolePermissions(admin, role, version++, keys);
            mockMvc.perform(get(endpoint).header("X-NDI-Actor-Id", provinceUserId.toString()))
                    .andExpect(jsonPath("$.data.pendingApprovalCount").value(1))
                    .andExpect(jsonPath("$.data.count").value(0));
            keys.remove("approvals:view");
            saveRolePermissions(admin, role, version++, keys);
            mockMvc.perform(get(endpoint).header("X-NDI-Actor-Id", provinceUserId.toString()))
                    .andExpect(jsonPath("$.data.pendingApprovalCount").value(0))
                    .andExpect(jsonPath("$.data.count").value(0));
        } finally {
            var latest = mockMvc.perform(get(role).header("X-NDI-Actor-Id", admin.toString()))
                    .andReturn().getResponse().getContentAsString();
            mockMvc.perform(post(role + "/reset").header("X-NDI-Actor-Id", admin.toString())
                            .contentType("application/json").content(json.writeValueAsString(Map.of(
                                    "version", json.readTree(latest).at("/data/version").asLong()))))
                    .andExpect(status().isOk());
        }
    }

    private void saveRolePermissions(UUID admin, String role, long version, java.util.Set<String> keys) throws Exception {
        mockMvc.perform(put(role).header("X-NDI-Actor-Id", admin.toString()).contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version, "permissions", keys))))
                .andExpect(status().isOk());
    }

    @Test
    void policyChangesAffectNewRequestsWithoutBreakingInFlightAndSupportExemptAndMultiAccountOrSign() throws Exception {
        var admin = UUID.randomUUID();
        var groupApprover = UUID.randomUUID();
        var otherProvince = UUID.randomUUID();
        var otherCity = UUID.randomUUID();
        // ApprovalPolicyMapper orders target_account_id as BINARY(16). Keep the second signer distinct
        // from the first snapshot account regardless of random UUID order.
        var crossScopeAccount1 = UUID.fromString("31110000-0000-4000-8000-000000000001");
        var crossScopeAccount2 = UUID.fromString("31110000-0000-4000-8000-000000000002");
        addUserInProvince(admin, null, null, "SYSTEM_ADMIN");
        addUserInProvince(groupApprover, null, null, "GROUP_REVIEWER");
        jdbc.update("INSERT INTO organization_province (id, province_code, province_name, enabled) VALUES (UUID_TO_BIN(?), ?, ?, true)",
                otherProvince.toString(), otherProvince.toString().replace("-", ""), "外省分");
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, true)",
                otherCity.toString(), otherProvince.toString(), otherCity.toString().replace("-", ""), "外地市");
        addUserInProvince(crossScopeAccount1, otherProvince, null, "PROVINCE_REPORTER");
        addUserInProvince(crossScopeAccount2, otherProvince, otherCity, "CITY_REPORTER");

        var originalPolicy = approvalPolicyService.getSnapshot(admin);
        try {
            // 1. 发起在途旧单（冻结 ROLE: [INTERFACE_REVIEWER]），随后变更规则为 ROLE: [GROUP_REVIEWER]
            var stageProject = createProject();
            var inFlightStage = stageService.submit(cityUserId, stageProject, new StageAdvanceCommand(
                    ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId,
                    LocalDate.now(ZoneId.of("Asia/Shanghai")), null, null, null,
                    "方案已确认", "安排招投标", "2026-01"));
            assertThat(inFlightStage.status()).isEqualTo(ApprovalStatus.PENDING);

            updatePolicyRule(admin, ApprovalOperationType.PROJECT_STAGE, "CITY_REPORTER",
                    ApprovalMode.REQUIRED, ApproverTargetType.ROLE, List.of("GROUP_REVIEWER"), List.of());

            // 新单候选审批人即时切换为 GROUP_REVIEWER，不含原 INTERFACE_REVIEWER
            var candidatesJson = mockMvc.perform(get("/api/v1/projects/stage-approvers")
                            .param("provinceId", provinceId.toString())
                            .param("cityId", cityId.toString())
                            .header("X-NDI-Actor-Id", cityUserId.toString()))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            assertThat(candidatesJson).contains(groupApprover.toString()).doesNotContain(interfaceUserId.toString());

            // 在途旧单不受规则修改影响，原 interfaceUserId 仍可见且可审批
            assertThat(inboxService.findPending(interfaceUserId, PageRequest.of(0, 20)).getContent())
                    .extracting(task -> task.requestId()).contains(inFlightStage.id());
            assertThat(approvalService.decide(interfaceUserId, inFlightStage.id(), true, null).status())
                    .isEqualTo(ApprovalStatus.APPROVED);

            // 2. 存量在途单（approver_policy_json IS NULL）沿用原 approver_id 审批
            var legacyProject = createProject();
            var legacyReq = approvalService.submitMajorChange(cityUserId, legacyProject, new MajorChangeCommand(
                    MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                    "存量在途单", "存量变更生效", null, null));
            jdbc.update("UPDATE project_approval_request SET approver_policy_json = NULL WHERE id = UUID_TO_BIN(?)",
                    legacyReq.id().toString());
            assertThat(approvalService.decide(provinceUserId, legacyReq.id(), true, null).status())
                    .isEqualTo(ApprovalStatus.APPROVED);
            assertThat(projectService.findDetail(cityUserId, legacyProject).projectName()).isEqualTo("存量变更生效");

            // 3. 免审直通：配置 CITY_REPORTER 在 PROJECT_STAGE 与 PROJECT_CITY_CHANGE 为 EXEMPT
            updatePolicyRule(admin, ApprovalOperationType.PROJECT_STAGE, "CITY_REPORTER",
                    ApprovalMode.EXEMPT, null, List.of(), List.of());
            updatePolicyRule(admin, ApprovalOperationType.PROJECT_CITY_CHANGE, "CITY_REPORTER",
                    ApprovalMode.EXEMPT, null, List.of(), List.of());
            var exemptProject = createProject();
            var exemptStage = stageService.submit(cityUserId, exemptProject, new StageAdvanceCommand(
                    ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, null,
                    LocalDate.now(ZoneId.of("Asia/Shanghai")), null, null, null,
                    "免审推进", "直接生效", "2026-06"));
            assertThat(exemptStage.status()).isEqualTo(ApprovalStatus.APPROVED);
            assertThat(projectService.findDetail(cityUserId, exemptProject).currentStageCode()).isEqualTo("BIDDING");

            var exemptChange = approvalService.submitMajorChange(cityUserId, exemptProject, new MajorChangeCommand(
                    MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, null,
                    "免审直通改名", "免审改名生效", null, null));
            assertThat(exemptChange.status()).isEqualTo(ApprovalStatus.APPROVED);
            assertThat(projectService.findDetail(cityUserId, exemptProject).projectName()).isEqualTo("免审改名生效");

            // 4. 多账号或签 + 跨组织 Scope 审批（ACCOUNT 模式）
            updatePolicyRule(admin, ApprovalOperationType.PROJECT_PROVINCE_CHANGE, "PROVINCE_REPORTER",
                    ApprovalMode.REQUIRED, ApproverTargetType.ACCOUNT, List.of(),
                    List.of(crossScopeAccount1, crossScopeAccount2));
            var accountCandidates = mockMvc.perform(get("/api/v1/projects/major-change-approvers")
                            .param("provinceId", provinceId.toString())
                            .param("initiatorLevel", "PROVINCE")
                            .header("X-NDI-Actor-Id", provinceUserId.toString()))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            assertThat(accountCandidates).contains(crossScopeAccount1.toString(), crossScopeAccount2.toString());

            var orSignProject = createProject();
            var orSignReq = approvalService.submitMajorChange(provinceUserId, orSignProject, new MajorChangeCommand(
                    MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.PROVINCE, null,
                    "跨省多账号或签", "或签通过生效", null, null));
            assertThat(orSignReq.status()).isEqualTo(ApprovalStatus.PENDING);
            assertThat(orSignReq.approverId()).isEqualTo(crossScopeAccount1);
            // 两个跨省账号均可见待审任务及详情
            assertThat(inboxService.findPending(crossScopeAccount1, PageRequest.of(0, 20)).getContent())
                    .extracting(task -> task.requestId()).contains(orSignReq.id());
            assertThat(inboxService.findPending(crossScopeAccount2, PageRequest.of(0, 20)).getContent())
                    .extracting(task -> task.requestId()).contains(orSignReq.id());
            assertThat(approvalService.findApproval(crossScopeAccount2, orSignReq.id()).canReview()).isTrue();
            // 第二个跨省账号通过即结单，并更新 approverId 为实际审批人
            var decided = approvalService.decide(crossScopeAccount2, orSignReq.id(), true, "跨省或签通过");
            assertThat(decided.status()).isEqualTo(ApprovalStatus.APPROVED);
            assertThat(decided.approverId()).isEqualTo(crossScopeAccount2);
            assertThat(projectService.findDetail(provinceUserId, orSignProject).projectName()).isEqualTo("或签通过生效");
            assertThat(inboxService.findPending(crossScopeAccount1, PageRequest.of(0, 20)).getContent())
                    .extracting(task -> task.requestId()).doesNotContain(orSignReq.id());
            assertThat(catchThrowable(() -> approvalService.decide(crossScopeAccount1, orSignReq.id(), true, null)))
                    .isInstanceOf(BusinessException.class);
        } finally {
            restorePolicy(admin, originalPolicy);
        }
    }

    private void updatePolicyRule(
            UUID admin, ApprovalOperationType opType, String initiatorRole,
            ApprovalMode mode, ApproverTargetType targetType, List<String> roleCodes, List<UUID> accountIds) {
        var current = approvalPolicyService.getSnapshot(admin);
        var rules = current.rules().stream()
                .map(r -> r.operationType() == opType && r.initiatorRoleCode().equals(initiatorRole)
                        ? new ApprovalPolicySaveRequest.RuleInput(opType, initiatorRole, mode, targetType, roleCodes, accountIds)
                        : new ApprovalPolicySaveRequest.RuleInput(r.operationType(), r.initiatorRoleCode(), r.mode(),
                                r.targetType(), r.targetRoleCodes(), r.targetAccountIds()))
                .toList();
        approvalPolicyService.savePolicies(admin, new ApprovalPolicySaveRequest(current.version(), rules));
    }

    private void restorePolicy(UUID admin, ApprovalPolicySnapshot snapshot) {
        var current = approvalPolicyService.getSnapshot(admin);
        var rules = snapshot.rules().stream()
                .map(r -> new ApprovalPolicySaveRequest.RuleInput(r.operationType(), r.initiatorRoleCode(), r.mode(),
                        r.targetType(), r.targetRoleCodes(), r.targetAccountIds()))
                .toList();
        approvalPolicyService.savePolicies(admin, new ApprovalPolicySaveRequest(current.version(), rules));
    }

    private com.fasterxml.jackson.databind.JsonNode permissionRecord(UUID admin, String path) throws Exception {
        var response = mockMvc.perform(get(path).header("X-NDI-Actor-Id", admin.toString()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(response).path("data");
    }

    private java.util.Set<String> permissionKeys(com.fasterxml.jackson.databind.JsonNode record) {
        var keys = new java.util.HashSet<String>();
        record.path("permissions").forEach(key -> keys.add(key.asText()));
        return keys;
    }

    private void resetRolePermissions(UUID admin, String path) throws Exception {
        long version = permissionRecord(admin, path).path("version").asLong();
        mockMvc.perform(post(path + "/reset").header("X-NDI-Actor-Id", admin.toString())
                        .contentType("application/json").content(json.writeValueAsString(Map.of("version", version))))
                .andExpect(status().isOk());
    }
}
