package com.pluto.ndi.integration;

import com.pluto.ndi.administration.dto.RegisterDeletion.Selected;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.service.CreateProjectCommand;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.UpdateProjectProfileCommand;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import static org.mockito.Mockito.verify;

abstract class ProjectCreationScenarios extends ProjectFixture {

    @Test
    void draftIsPrivateAndConsumedWhenProjectIsCreated() throws Exception {
        var response = mockMvc.perform(post("/api/v1/projects/drafts")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("{\"title\":\"待完善项目\",\"data\":{\"projectName\":\"待完善项目\"}}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        var draftId = UUID.fromString(json.readTree(response).path("data").path("id").asText());
        mockMvc.perform(get("/api/v1/projects/drafts")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1));
        mockMvc.perform(get("/api/v1/projects/drafts")
                        .header("X-NDI-Actor-Id", provinceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));
        mockMvc.perform(put("/api/v1/projects/drafts/{draftId}", draftId)
                        .header("X-NDI-Actor-Id", provinceUserId.toString())
                        .contentType("application/json")
                        .content("{\"title\":\"不允许\",\"data\":{}}"))
                .andExpect(status().isNotFound());

        var foreignDraft = catchThrowable(() -> projectService.createProject(provinceUserId,
                new CreateProjectCommand(provinceId, cityId, "不能消费别人草稿", "客户", "P01", "客户需求",
                        new BigDecimal("100.00"), provinceUserId, "客户经理",
                        List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                        "首次交流", "下一步", draftId, false, null)));
        assertThat(((BusinessException) foreignDraft).errorCode()).isEqualTo(ProjectErrorCode.DRAFT_NOT_FOUND);

        projectService.createProject(cityUserId, new CreateProjectCommand(
                provinceId, cityId, "草稿正式项目", "客户", "P01", "客户需求",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                "首次交流", "下一步", draftId, false, null));
        mockMvc.perform(get("/api/v1/projects/drafts")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));
    }

    @Test
    void preventsSameCityProjectWithNormalizedName() throws Exception {
        createProject();
        mockMvc.perform(get("/api/v1/projects/duplicate-check")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("cityId", cityId.toString())
                        .param("projectName", "原－项目"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("STRONG_DUPLICATE"));
        var failure = catchThrowable(() -> projectService.createProject(cityUserId,
                new CreateProjectCommand(provinceId, cityId, "原－项目", "客户", "P01", "客户需求",
                        new BigDecimal("100.00"), provinceUserId, "客户经理",
                        List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                        "首次交流", "下一步")));
        assertThat(((BusinessException) failure).errorCode()).isEqualTo(ProjectErrorCode.DUPLICATE_PROJECT);
    }

    @Test
    void selectedDeletionRollsBackOnPendingAndPreservesArchivedProjectHistory() throws Exception {
        var admin = UUID.randomUUID();
        addUser(admin, "SYSTEM_ADMIN", false);
        var ids = List.of(createProject(), createProject()).stream().sorted().toList();
        var removable = ids.getFirst();
        var pending = ids.getLast();
        approvalService.submitMajorChange(cityUserId, pending, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "等待审批", "待审批项目改名", null, null));
        var prior = approvalService.submitMajorChange(cityUserId, removable, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "保留审批历史", "历史项目改名", null, null));
        approvalService.decide(provinceUserId, prior.id(), false, "验收驳回");

        var first = new Selected(removable, projectRepository.findById(removable).orElseThrow().versionNo());
        var last = new Selected(pending, projectRepository.findById(pending).orElseThrow().versionNo());
        mockMvc.perform(post("/api/v1/admin/record-deletions/PROJECTS")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json").content(json.writeValueAsString(Map.of("records", List.of(first)))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BATCH_DELETE_FORBIDDEN"));
        new BatchDeletionChecks(mockMvc, json, jdbc, admin).verify("PROJECTS", first, last, "PROJECT_DELETED", () -> {
            for (var item : List.of(first, last))
                assertThat(projectRepository.findById(item.id()).orElseThrow().versionNo()).isEqualTo(item.version());
        });
        assertThat(projectRepository.findById(pending)).isPresent();
        assertThat(projectRepository.findById(removable)).isEmpty();
        assertThat(approvalRepository.findById(prior.id())).isPresent();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_progress WHERE project_id=UUID_TO_BIN(?)",
                Integer.class, removable.toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event
                WHERE resource_id=UUID_TO_BIN(?) AND event_type='PROJECT_DELETED'
                """, Integer.class, removable.toString())).isEqualTo(1);
    }

    @Test
    void signingSubjectDefaultsToProvinceAndAcceptsDigitalServices() {
        var defaultId = createProject();
        assertThat(projectRepository.findById(defaultId).orElseThrow().signingSubjectCode())
                .isEqualTo("PROVINCE_SIGN");

        var digital = projectService.createProject(cityUserId, new CreateProjectCommand(
                provinceId, cityId, "数科签约项目", "客户", "P01", "客户需求",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                "首次交流", "下一步", null, false, null, "DS_SIGN"));
        assertThat(projectRepository.findById(digital.id()).orElseThrow().signingSubjectCode())
                .isEqualTo("DS_SIGN");

        var invalid = catchThrowable(() -> projectService.createProject(cityUserId, new CreateProjectCommand(
                provinceId, cityId, "错误签约主体项目", "客户", "P01", "客户需求",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                "首次交流", "下一步", null, false, null, "UNKNOWN")));
        assertThat(((BusinessException) invalid).errorCode()).isEqualTo(ProjectErrorCode.INVALID_SIGNING_SUBJECT);
    }

    @Test
    void allowsMultipleSolutionSupportPeopleAndRejectsOutOfScopeAccount() throws Exception {
        var projectId = createProject();
        var version = projectRepository.findById(projectId).orElseThrow().versionNo();
        var endpoint = "/api/v1/projects/" + projectId + "/people";
        var wrong = UUID.randomUUID();
        addUserInProvince(wrong, null, null, "GROUP_REVIEWER");
        var people = """
                {"expectedVersion":%s,"people":[
                    {"name":"支撑甲","responsibility":"SOLUTION_SUPPORT","userId":"%s"},
                    {"name":"支撑乙","responsibility":"SOLUTION_SUPPORT"}]}
                """;
        mockMvc.perform(get(endpoint + "/accounts").header("X-NDI-Actor-Id", interfaceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem(wrong.toString()))));
        mockMvc.perform(put(endpoint).header("X-NDI-Actor-Id", interfaceUserId.toString())
                        .contentType("application/json").content(people.formatted(version, wrong)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put(endpoint).header("X-NDI-Actor-Id", interfaceUserId.toString())
                        .contentType("application/json").content(people.formatted(version, cityUserId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.responsiblePersons[*].responsibility")
                        .value(org.hamcrest.Matchers.contains("SOLUTION_SUPPORT", "SOLUTION_SUPPORT")));
        var configured = projectService.findDetail(cityUserId, projectId);
        mockMvc.perform(put("/api/v1/projects/{projectId}/profile", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("""
                                {"expectedVersion":%d,"customerName":"客户","industryCode":"P01",
                                 "customerNeed":"客户需要系统升级","cityAccountManagerName":"新增旧版客户经理"}
                                """.formatted(configured.versionNo())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.responsiblePersons[*].responsibility")
                        .value(org.hamcrest.Matchers.contains("SOLUTION_SUPPORT", "SOLUTION_SUPPORT", "CITY_MANAGER")));
    }

    @Test
    void creationAttributesRoundTripAndValidateBothOwnerFieldNames() throws Exception {
        for (var ownerField : List.of("initialProgressOwnerName", "progressOwnerName")) {
            var payload = new java.util.LinkedHashMap<String, Object>();
            payload.put("provinceId", provinceId);
            payload.put("cityId", cityId);
            payload.put("projectName", "属性项目-" + UUID.randomUUID());
            payload.put("customerName", "客户");
            payload.put("industryCode", "P01");
            payload.put("customerNeed", "需要升级");
            payload.put("totalAmount", 100);
            payload.put("provinceLeaderUserId", provinceUserId);
            payload.put("cityAccountManagerName", "客户经理");
            payload.put("categoryAmounts", List.of(Map.of("categoryCode", "NETWORK", "expectedAmount", 60)));
            payload.put("initialProgress", "完成交流");
            payload.put("nextAction", "下一次沟通");
            payload.put("confirmNew", true);
            payload.put("duplicateReason", "集成测试：分别验证新旧字段名");
            payload.put("importanceCode", "X".repeat(30));
            payload.put(ownerField, "人".repeat(100));
            var response = mockMvc.perform(post("/api/v1/projects")
                    .header("X-NDI-Actor-Id", cityUserId.toString()).contentType("application/json")
                    .content(json.writeValueAsBytes(payload)))
                    .andExpect(status().isCreated()).andExpect(jsonPath("$.data.importanceCode").value("X".repeat(30)))
                    .andReturn();
            var id = UUID.fromString(json.readTree(response.getResponse().getContentAsString()).path("data").path("id").asText());
            assertThat(progressService.findProgress(cityUserId, id, PageRequest.of(0, 20))
                    .getContent().getFirst().ownerName()).isEqualTo("人".repeat(100));
            mockMvc.perform(get("/api/v1/projects/{id}", id).header("X-NDI-Actor-Id", cityUserId.toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.importanceCode").value("X".repeat(30)));
            mockMvc.perform(get("/api/v1/projects").param("keyword", payload.get("projectName").toString())
                    .header("X-NDI-Actor-Id", cityUserId.toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].importanceCode").value("X".repeat(30)));
            payload.put("projectName", "拒绝属性-" + UUID.randomUUID());
            payload.put(ownerField, "人".repeat(101));
            mockMvc.perform(post("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                    .contentType("application/json").content(json.writeValueAsBytes(payload)))
                    .andExpect(status().isBadRequest());
            payload.put(ownerField, "负责人");
            payload.put("importanceCode", "X".repeat(31));
            mockMvc.perform(post("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                    .contentType("application/json").content(json.writeValueAsBytes(payload)))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void disabledLeaderRemainsVisibleButCannotBeSelectedForNewResponsibility() throws Exception {
        var project = createProject();
        jdbc.update("UPDATE identity_user_account SET display_name='停用责任人',enabled=false WHERE id=UUID_TO_BIN(?)", provinceUserId.toString());
        var detail = projectService.findDetail(cityUserId, project);
        assertThat(detail.provinceLeaderName()).isEqualTo("停用责任人");
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].provinceId").value(provinceId.toString()))
                .andExpect(jsonPath("$.data.items[0].cityId").value(cityId.toString()))
                .andExpect(jsonPath("$.data.items[0].provinceLeaderName").value("停用责任人"))
                .andExpect(jsonPath("$.data.items[0].signingSubjectCode").value("PROVINCE_SIGN"))
                .andExpect(jsonPath("$.data.items[0].attributionMonth").isNotEmpty());
        mockMvc.perform(get("/api/v1/projects/{id}", project).header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.provinceLeaderName").value("停用责任人"));
        var denied = catchThrowable(() -> profileService.update(cityUserId, project, new UpdateProjectProfileCommand(
                detail.versionNo(), detail.customerName(), detail.industryCode(), detail.customerNeed(),
                provinceUserId, detail.cityAccountManagerName())));
        assertThat(((BusinessException) denied).errorCode()).isEqualTo(ProjectErrorCode.INVALID_PROVINCE_LEADER);
        var replacement = UUID.randomUUID();
        addUser(replacement, "PROVINCE_REPORTER", false);
        jdbc.update("UPDATE identity_user_account SET display_name='接替负责人' WHERE id=UUID_TO_BIN(?)", replacement.toString());
        var updated = profileService.update(cityUserId, project, new UpdateProjectProfileCommand(
                detail.versionNo(), detail.customerName(), detail.industryCode(), detail.customerNeed(),
                replacement, detail.cityAccountManagerName()));
        assertThat(updated.provinceLeaderName()).isEqualTo("接替负责人");
    }
}
