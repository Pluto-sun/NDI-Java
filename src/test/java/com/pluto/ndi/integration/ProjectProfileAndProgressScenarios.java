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

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectNarrative;
import com.pluto.ndi.projects.service.CreateProjectCommand;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.AppendProgressCommand;
import com.pluto.ndi.projects.service.UpdateProjectProfileCommand;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.dao.DataIntegrityViolationException;

abstract class ProjectProfileAndProgressScenarios extends ProjectFixture {

    @Test
    void appendsAndCorrectsProgressWithoutInvalidatingPendingApproval() throws Exception {
        var projectId = createProject();
        var original = progressService.findProgress(cityUserId, projectId, PageRequest.of(0, 20))
                .getContent().getFirst();
        assertThat(original.progressDate()).isNotNull();
        assertThat(original.ownerName()).isEqualTo("PROVINCE_REPORTER");
        var version = projectRepository.findById(projectId).orElseThrow().versionNo();
        var request = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户正式名称变化", "更新后的名称", null, null));

        var added = progressService.append(interfaceUserId, projectId,
                new AppendProgressCommand("  接口人补充进展  ", "下一步联络客户", null));
        var correction = progressService.append(provinceUserId, projectId,
                new AppendProgressCommand("原始交流记录更正", "重新确认需求", original.id()));

        assertThat(added.progressContent()).isEqualTo("接口人补充进展");
        assertThat(added.progressDate()).isNotNull();
        assertThat(correction.correctsProgressId()).isEqualTo(original.id());
        assertThat(progressService.findProgress(cityUserId, projectId, PageRequest.of(0, 20)).getContent())
                .extracting(progress -> progress.id()).contains(original.id(), added.id(), correction.id());
        assertThat(projectRepository.findById(projectId).orElseThrow().versionNo()).isEqualTo(version);
        assertThat(approvalService.decide(provinceUserId, request.id(), true, null).status())
                .isEqualTo(ApprovalStatus.APPROVED);
        assertThat(projectService.findDetail(interfaceUserId, projectId).projectName()).isEqualTo("更新后的名称");
        assertThat(projectService.findDetail(cityUserId, projectId).customerNeed()).isEqualTo("客户需要系统升级");
        assertThat(progressService.findMilestones(interfaceUserId, projectId, PageRequest.of(0, 20)).getTotalElements())
                .isEqualTo(1);

        mockMvc.perform(get("/api/v1/projects/{projectId}", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projectName").value("更新后的名称"));
        mockMvc.perform(get("/api/v1/projects/{projectId}/progress", projectId)
                        .header("X-NDI-Actor-Id", interfaceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(3));
        mockMvc.perform(post("/api/v1/projects/{projectId}/progress", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("{\"progressContent\":\"接口新增进展\",\"nextAction\":\"继续跟进\","
                                + "\"progressDate\":\"2026-06-18\",\"ownerName\":\" 张经理 \","
                                + "\"dueDate\":\"2026-06-30\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.progressContent").value("接口新增进展"))
                .andExpect(jsonPath("$.data.progressDate").value("2026-06-18"))
                .andExpect(jsonPath("$.data.ownerName").value("张经理"))
                .andExpect(jsonPath("$.data.dueDate").value("2026-06-30"));
        mockMvc.perform(post("/api/v1/projects/{projectId}/progress", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("{\"progressContent\":\"沿用旧客户端\",\"nextAction\":\"继续跟进\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.progressDate").isNotEmpty())
                .andExpect(jsonPath("$.data.ownerName").doesNotExist());
        mockMvc.perform(post("/api/v1/projects/{projectId}/progress", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("{\"progressContent\":\"   \",\"nextAction\":\"继续跟进\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updatesOnlyNormalProfileFieldsAndConflictsWithEarlierPendingApproval() throws Exception {
        var projectId = createProject();
        var original = projectService.findDetail(cityUserId, projectId);
        var pending = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.PROJECT_NAME, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户调整项目名称", "审批中的新名称", null, null));
        var command = new UpdateProjectProfileCommand(original.versionNo(), "  新客户  ", "P01",
                "  客户增加上线要求  ", provinceUserId, "  新客户经理  ",
                List.of(" 张专家 ", "李专家"));

        var updated = profileService.update(cityUserId, projectId, command);
        assertThat(updated.versionNo()).isEqualTo(original.versionNo() + 1);
        assertThat(updated.customerName()).isEqualTo("新客户");
        assertThat(updated.customerNeed()).isEqualTo("客户增加上线要求");
        assertThat(updated.cityAccountManagerName()).isEqualTo("新客户经理");
        assertThat(updated.productSupportExpertNames()).containsExactly("张专家", "李专家");
        assertThat(updated.projectName()).isEqualTo(original.projectName());
        assertThat(updated.totalAmount()).isEqualByComparingTo(original.totalAmount());
        assertThat(updated.currentStageCode()).isEqualTo(original.currentStageCode());
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_change_event
                WHERE project_id = UUID_TO_BIN(?) AND event_type = 'PROJECT_PROFILE_UPDATED'
                """, Integer.class, projectId.toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT JSON_UNQUOTE(JSON_EXTRACT(payload, '$.before.customerName'))
                FROM project_change_event
                WHERE project_id = UUID_TO_BIN(?) AND event_type = 'PROJECT_PROFILE_UPDATED'
                """, String.class, projectId.toString())).isEqualTo(original.customerName());
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_support_expert WHERE project_id = UUID_TO_BIN(?)
                """, Integer.class, projectId.toString())).isEqualTo(2);

        var noChange = profileService.update(provinceUserId, projectId,
                new UpdateProjectProfileCommand(updated.versionNo(), "新客户", "P01",
                        "客户增加上线要求", provinceUserId, "新客户经理"));
        assertThat(noChange.versionNo()).isEqualTo(updated.versionNo());
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_change_event
                WHERE project_id = UUID_TO_BIN(?) AND event_type = 'PROJECT_PROFILE_UPDATED'
                """, Integer.class, projectId.toString())).isEqualTo(1);
        assertThat(approvalService.decide(provinceUserId, pending.id(), true, null).status())
                .isEqualTo(ApprovalStatus.CONFLICT);

        mockMvc.perform(put("/api/v1/projects/{projectId}/profile", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("""
                                {"expectedVersion":%d,"customerName":"新客户","industryCode":"P01",
                                 "customerNeed":"客户增加上线要求","provinceLeaderUserId":"%s",
                                 "cityAccountManagerName":"新客户经理"}
                                """.formatted(updated.versionNo(), provinceUserId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.versionNo").value(updated.versionNo()));
    }

    @Test
    void changesOnlyExpertNamesAndCanClearThem() {
        var projectId = createProject();
        var original = projectService.findDetail(cityUserId, projectId);
        var withExperts = profileService.update(cityUserId, projectId,
                new UpdateProjectProfileCommand(original.versionNo(), original.customerName(),
                        original.industryCode(), original.customerNeed(), original.provinceLeaderUserId(),
                        original.cityAccountManagerName(), List.of("张专家", "李专家")));
        assertThat(withExperts.versionNo()).isEqualTo(original.versionNo() + 1);
        assertThat(withExperts.productSupportExpertNames()).containsExactly("张专家", "李专家");

        var cleared = profileService.update(cityUserId, projectId,
                new UpdateProjectProfileCommand(withExperts.versionNo(), withExperts.customerName(),
                        withExperts.industryCode(), withExperts.customerNeed(), withExperts.provinceLeaderUserId(),
                        withExperts.cityAccountManagerName(), List.of()));
        assertThat(cleared.versionNo()).isEqualTo(withExperts.versionNo() + 1);
        assertThat(cleared.productSupportExpertNames()).isEmpty();
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_support_expert WHERE project_id = UUID_TO_BIN(?)
                """, Integer.class, projectId.toString())).isZero();
    }

    @Test
    void createsAndMaintainsPlanningAttributesWithVersionedAudit() {
        var created = projectService.createProject(cityUserId, new CreateProjectCommand(
                provinceId, cityId, "规划项目-" + UUID.randomUUID(), "客户", "P01", "客户需求",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                "完成初步交流", "继续讨论", null, true, "独立规划项目", "PROVINCE_SIGN",
                List.of(), "2026-11", List.of("FLEXIBLE_PRODUCTION", "QUALITY_TRACEABILITY")));
        var original = projectService.findDetail(cityUserId, created.id());
        assertThat(original.plannedBidMonth()).isEqualTo(java.time.LocalDate.of(2026, 11, 1));
        assertThat(original.applicationScenarioCodes())
                .containsExactly("FLEXIBLE_PRODUCTION", "QUALITY_TRACEABILITY");

        var updated = profileService.update(cityUserId, created.id(), new UpdateProjectProfileCommand(
                original.versionNo(), original.customerName(), original.industryCode(), original.customerNeed(),
                original.provinceLeaderUserId(), original.cityAccountManagerName(),
                original.productSupportExpertNames(), "", List.of("ENERGY_CONTROL")));
        assertThat(updated.versionNo()).isEqualTo(original.versionNo() + 1);
        assertThat(updated.plannedBidMonth()).isNull();
        assertThat(updated.applicationScenarioCodes()).containsExactly("ENERGY_CONTROL");
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_application_scenario WHERE project_id = UUID_TO_BIN(?)
                """, Integer.class, created.id().toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_change_event
                WHERE project_id = UUID_TO_BIN(?) AND event_type = 'PROJECT_PROFILE_UPDATED'
                """, Integer.class, created.id().toString())).isEqualTo(1);

        var invalid = catchThrowable(() -> profileService.update(cityUserId, created.id(),
                new UpdateProjectProfileCommand(updated.versionNo(), updated.customerName(),
                        updated.industryCode(), updated.customerNeed(), updated.provinceLeaderUserId(),
                        updated.cityAccountManagerName(), updated.productSupportExpertNames(),
                        "2026-13", List.of())));
        assertThat(((BusinessException) invalid).errorCode()).isEqualTo(ProjectErrorCode.INVALID_PLANNING_FIELDS);
    }

    @Test
    void preservesNarrativeThroughCreateAndVersionedProfileUpdate() {
        var created = projectService.createProject(cityUserId, new CreateProjectCommand(
                provinceId, cityId, "资料项目-" + UUID.randomUUID(), "客户", "P01", "客户需求",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                "完成初步交流", "继续讨论", null, true, "独立资料项目", "PROVINCE_SIGN",
                List.of(), null, List.of(), new ProjectNarrative(" 原始建设 ", " 产品方案 ", " 备注 ")));
        var original = projectService.findDetail(cityUserId, created.id());
        assertThat(original.constructionContentRaw()).isEqualTo("原始建设");
        assertThat(original.productPromotionContent()).isEqualTo("产品方案");
        assertThat(original.remark()).isEqualTo("备注");

        var updated = profileService.update(cityUserId, created.id(), new UpdateProjectProfileCommand(
                original.versionNo(), original.customerName(), original.industryCode(), original.customerNeed(),
                original.provinceLeaderUserId(), original.cityAccountManagerName(),
                original.productSupportExpertNames(), null, null,
                new ProjectNarrative("", "新产品方案", "")));
        assertThat(updated.versionNo()).isEqualTo(original.versionNo() + 1);
        assertThat(updated.constructionContentRaw()).isEqualTo("客户需求");
        assertThat(updated.productPromotionContent()).isEqualTo("新产品方案");
        assertThat(updated.remark()).isNull();
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_change_event
                WHERE project_id = UUID_TO_BIN(?) AND event_type = 'PROJECT_PROFILE_UPDATED'
                """, Integer.class, created.id().toString())).isEqualTo(1);

        var invalid = catchThrowable(() -> profileService.update(cityUserId, created.id(),
                new UpdateProjectProfileCommand(updated.versionNo(), updated.customerName(),
                        updated.industryCode(), updated.customerNeed(), updated.provinceLeaderUserId(),
                        updated.cityAccountManagerName(), null, null, null,
                        new ProjectNarrative(null, "x".repeat(4001), null))));
        assertThat(((BusinessException) invalid).errorCode()).isEqualTo(ProjectErrorCode.INVALID_NARRATIVE);
    }

    @Test
    void protectsNormalProfileUpdateWithRoleVersionReferenceAndTerminalChecks() throws Exception {
        var projectId = createProject();
        var version = projectRepository.findById(projectId).orElseThrow().versionNo();
        var valid = new UpdateProjectProfileCommand(version, "客户", "P01", "新需求", provinceUserId, "客户经理");

        var interfaceAttempt = catchThrowable(() -> profileService.update(interfaceUserId, projectId, valid));
        assertThat(((BusinessException) interfaceAttempt).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);
        var adminId = UUID.randomUUID();
        addUserInProvince(adminId, null, null, "SYSTEM_ADMIN");
        var adminAttempt = catchThrowable(() -> profileService.update(adminId, projectId, valid));
        assertThat(((BusinessException) adminAttempt).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);
        var otherCityId = UUID.randomUUID();
        var otherCityUserId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, '其他地市', true)",
                otherCityId.toString(), provinceId.toString(), otherCityId.toString().replace("-", ""));
        jdbc.update("INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled) VALUES (UUID_TO_BIN(?), ?, '其他地市人员', UUID_TO_BIN(?), UUID_TO_BIN(?), true)",
                otherCityUserId.toString(), otherCityUserId.toString(), provinceId.toString(), otherCityId.toString());
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'CITY_REPORTER')",
                otherCityUserId.toString());
        var otherCityAttempt = catchThrowable(() -> profileService.update(otherCityUserId, projectId, valid));
        assertThat(((BusinessException) otherCityAttempt).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);

        var stale = catchThrowable(() -> profileService.update(cityUserId, projectId,
                new UpdateProjectProfileCommand(version + 1, "客户", "P01", "新需求", provinceUserId, "客户经理")));
        assertThat(((BusinessException) stale).errorCode()).isEqualTo(ProjectErrorCode.VERSION_CONFLICT);
        var invalidIndustry = catchThrowable(() -> profileService.update(cityUserId, projectId,
                new UpdateProjectProfileCommand(version, "客户", "XXX", "新需求", provinceUserId, "客户经理")));
        assertThat(((BusinessException) invalidIndustry).errorCode()).isEqualTo(ProjectErrorCode.INVALID_INDUSTRY);
        var invalidLeader = catchThrowable(() -> profileService.update(cityUserId, projectId,
                new UpdateProjectProfileCommand(version, "客户", "P01", "新需求", interfaceUserId, "客户经理")));
        assertThat(((BusinessException) invalidLeader).errorCode()).isEqualTo(ProjectErrorCode.INVALID_PROVINCE_LEADER);

        var termination = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户停止项目", null, null, null));
        approvalService.decide(provinceUserId, termination.id(), true, null);
        var terminal = catchThrowable(() -> profileService.update(cityUserId, projectId,
                new UpdateProjectProfileCommand(version + 1, "客户", "P01", "新需求", provinceUserId, "客户经理")));
        assertThat(((BusinessException) terminal).errorCode()).isEqualTo(ProjectErrorCode.TERMINATED_READ_ONLY);

        mockMvc.perform(put("/api/v1/projects/{projectId}/profile", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("{\"expectedVersion\":1,\"customerName\":\"客户\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsCrossProjectCorrectionAndMakesTerminatedProjectReadOnly() throws Exception {
        var projectId = createProject();
        var otherProjectId = createProject();
        var otherProgressId = progressService.findProgress(cityUserId, otherProjectId, PageRequest.of(0, 20))
                .getContent().getFirst().id();
        var foreignCorrection = catchThrowable(() -> progressService.append(cityUserId, projectId,
                new AppendProgressCommand("错误更正", "继续联系", otherProgressId)));
        assertThat(foreignCorrection).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) foreignCorrection).errorCode()).isEqualTo(ProjectErrorCode.PROGRESS_NOT_FOUND);
        var databaseCrossProject = catchThrowable(() -> jdbc.update("""
                INSERT INTO project_progress (
                    id, project_id, progress_content, next_action, occurred_at, actor_id, corrects_progress_id
                ) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), '跨项目更正', '不应保存', NOW(6), UUID_TO_BIN(?), UUID_TO_BIN(?))
                """, UUID.randomUUID().toString(), projectId.toString(), cityUserId.toString(), otherProgressId.toString()));
        assertThat(databaseCrossProject).isInstanceOf(DataIntegrityViolationException.class);

        var otherCityId = UUID.randomUUID();
        var otherCityUserId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, '其他地市', true)",
                otherCityId.toString(), provinceId.toString(), otherCityId.toString().replace("-", ""));
        jdbc.update("INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled) VALUES (UUID_TO_BIN(?), ?, '其他地市人员', UUID_TO_BIN(?), UUID_TO_BIN(?), true)",
                otherCityUserId.toString(), otherCityUserId.toString(), provinceId.toString(), otherCityId.toString());
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'CITY_REPORTER')",
                otherCityUserId.toString());
        var otherCityAppend = catchThrowable(() -> progressService.append(otherCityUserId, projectId,
                new AppendProgressCommand("跨市进展", "不应保存", null)));
        assertThat(otherCityAppend).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) otherCityAppend).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);
        var otherCityRead = catchThrowable(() -> projectService.findDetail(otherCityUserId, projectId));
        assertThat(otherCityRead).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) otherCityRead).errorCode().code()).isEqualTo("ROLE_PERMISSION_FORBIDDEN");

        var adminId = UUID.randomUUID();
        addUser(adminId, "SYSTEM_ADMIN", false);
        var adminAppend = catchThrowable(() -> progressService.append(adminId, projectId,
                new AppendProgressCommand("管理员进展", "继续联系", null)));
        assertThat(adminAppend).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) adminAppend).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);

        var termination = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户终止", null, null, null));
        approvalService.decide(provinceUserId, termination.id(), true, null);
        var terminatedAppend = catchThrowable(() -> progressService.append(interfaceUserId, projectId,
                new AppendProgressCommand("终止后补写", "不应保存", null)));
        assertThat(terminatedAppend).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) terminatedAppend).errorCode()).isEqualTo(ProjectErrorCode.TERMINATED_READ_ONLY);
        assertThat(progressService.findProgress(interfaceUserId, projectId, PageRequest.of(0, 20)).getTotalElements())
                .isEqualTo(1);
        assertThat(progressService.findMilestones(interfaceUserId, projectId, PageRequest.of(0, 20)).getTotalElements())
                .isEqualTo(2);
        mockMvc.perform(post("/api/v1/projects/{projectId}/progress", projectId)
                        .header("X-NDI-Actor-Id", interfaceUserId.toString())
                        .contentType("application/json")
                        .content("{\"progressContent\":\"再次补写\",\"nextAction\":\"不应保存\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROJECT_TERMINATED_READ_ONLY"));
    }
}
