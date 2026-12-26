package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.ArrayList;
import java.util.Map;
import java.util.UUID;

import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import org.junit.jupiter.api.Test;

abstract class ProjectApprovalHistoryScenarios extends ProjectFixture {

    @Test
    void operationAuditIncludesActualApprovalActorsWithoutDuplicatingSuccessfulDecisions() throws Exception {
        var project = createProject();
        for (var outcome : List.of("REJECTED", "WITHDRAWN", "APPROVED")) {
            var submitted = mockMvc.perform(post("/api/v1/projects/{id}/major-changes", project)
                    .header("X-NDI-Actor-Id", cityUserId.toString()).contentType("application/json")
                    .content(json.writeValueAsString(Map.of("changeType", "PROJECT_NAME", "initiatorLevel", "CITY",
                            "approverId", provinceUserId, "reason", "审计验证", "projectName", "审计项目-" + outcome))))
                    .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
            var request = json.readTree(submitted).path("data").path("id").asText();
            if (outcome.equals("WITHDRAWN")) {
                mockMvc.perform(post("/api/v1/projects/approvals/{id}/withdraw", request)
                        .header("X-NDI-Actor-Id", cityUserId.toString())).andExpect(status().isOk());
            } else {
                mockMvc.perform(post("/api/v1/projects/approvals/{id}/decision", request)
                        .header("X-NDI-Actor-Id", provinceUserId.toString()).contentType("application/json")
                        .content(json.writeValueAsString(Map.of("approved", outcome.equals("APPROVED"), "opinion", "审核意见"))))
                        .andExpect(status().isOk());
            }
        }
        var result = mockMvc.perform(get("/api/v1/projects/{id}/operation-audit", project)
                .header("X-NDI-Actor-Id", cityUserId.toString())).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(7)).andReturn().getResponse().getContentAsString();
        var items = json.readTree(result).path("data").path("items");
        var types = new ArrayList<String>();
        items.forEach(item -> {
            types.add(item.path("eventType").asText());
            assertThat(item.path("operatorName").asText()).isNotBlank();
            assertThat(item.has("payload")).isFalse();
        });
        assertThat(types).contains("PROJECT_CREATED", "APPROVAL_SUBMITTED", "APPROVAL_REJECTED", "APPROVAL_WITHDRAWN", "MAJOR_CHANGE_APPROVED")
                .doesNotContain("APPROVAL_APPROVED");
        assertThat(types.stream().filter("APPROVAL_SUBMITTED"::equals).count()).isEqualTo(3);
        mockMvc.perform(get("/api/v1/projects/{id}/operation-audit", project)
                .header("X-NDI-Actor-Id", cityUserId.toString()).param("size", "101")).andExpect(status().isBadRequest());
    }

    @Test
    void movingInitiatorToAnotherCityRevokesReadsButKeepsPrivateWithdrawalAcknowledgement() throws Exception {
        var project = createProject();
        var request = approvalService.submitMajorChange(cityUserId, project, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "调动前提交", "范围内旧项目名称", null, null));
        var newCity = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,'调入市',true)",
                newCity.toString(), provinceId.toString(), newCity.toString().replace("-", ""));
        jdbc.update("UPDATE identity_user_account SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                newCity.toString(), cityUserId.toString());
        mockMvc.perform(get("/api/v1/projects/approvals/{id}", request.id())
                        .header("X-NDI-Actor-Id", cityUserId.toString())).andExpect(status().isForbidden());
        for (var path : List.of("submitted", "records")) {
            mockMvc.perform(get("/api/v1/projects/approvals/" + path)
                            .header("X-NDI-Actor-Id", cityUserId.toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        }
        mockMvc.perform(post("/api/v1/projects/approvals/{id}/withdraw", request.id())
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("WITHDRAWN"))
                .andExpect(jsonPath("$.data.originalProjectName").doesNotExist())
                .andExpect(jsonPath("$.data.projectId").doesNotExist())
                .andExpect(jsonPath("$.data.proposedProjectName").doesNotExist());
        assertThat(projectRepository.findById(project).orElseThrow().projectName()).isEqualTo("原项目");
    }

    @Test
    void scopedRecordsIncludeFinishedRequestsWithoutGrantingReviewAuthority() throws Exception {
        var project = createProject();
        var request = approvalService.submitMajorChange(cityUserId, project, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "记录查询验证", "审批通过后的名称", null, null));
        var otherLeader = UUID.randomUUID();
        addUser(otherLeader, "PROVINCE_REPORTER", false);
        mockMvc.perform(get("/api/v1/projects/approvals/{id}", request.id())
                        .header("X-NDI-Actor-Id", otherLeader.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.canReview").value(false));
        mockMvc.perform(post("/api/v1/projects/approvals/{id}/decision", request.id())
                        .header("X-NDI-Actor-Id", otherLeader.toString()).contentType("application/json")
                        .content("{\"approved\":true}"))
                .andExpect(status().isForbidden());
        var admin = UUID.randomUUID();
        addUser(admin, "SYSTEM_ADMIN", false);
        mockMvc.perform(get("/api/v1/projects/approvals/{id}", request.id()).header("X-NDI-Actor-Id", admin.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.canReview").value(false));
        mockMvc.perform(post("/api/v1/projects/approvals/{id}/decision", request.id())
                        .header("X-NDI-Actor-Id", admin.toString()).contentType("application/json").content("{\"approved\":true}"))
                .andExpect(status().isForbidden());
        approvalService.decide(provinceUserId, request.id(), true, null);
        mockMvc.perform(get("/api/v1/projects/approvals/records").param("status", "APPROVED")
                        .header("X-NDI-Actor-Id", otherLeader.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(request.id().toString()))
                .andExpect(jsonPath("$.data.items[0].canReview").value(false));
        mockMvc.perform(get("/api/v1/projects/approvals/records").param("status", "REJECTED")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mockMvc.perform(get("/api/v1/projects/approvals/records").param("status", "UNKNOWN")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isBadRequest());
    }
}
