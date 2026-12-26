package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.domain.ProjectExportStatus;
import com.pluto.ndi.projects.service.CreateProjectCommand;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.AppendProgressCommand;
import com.pluto.ndi.projects.service.ProjectQuery;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import static org.mockito.Mockito.when;

abstract class ProjectWorkbenchScenarios extends ProjectFixture {

    @Test
    void workbenchUsesCurrentApprovedValuesAndExplicitTerminationFilter() throws Exception {
        var activeId = createProject();
        var terminatedId = createProject();
        var amountChange = approvalService.submitMajorChange(cityUserId, activeId, new MajorChangeCommand(
                MajorChangeType.TOTAL_AMOUNT, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户增加预算", null, new BigDecimal("150.00"), null));
        var termination = approvalService.submitMajorChange(cityUserId, terminatedId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户终止项目", null, null, null));

        var beforeDecisions = workbenchService.overview(cityUserId, false);
        assertThat(beforeDecisions.projectCount()).isEqualTo(2);
        assertThat(beforeDecisions.totalExpectedAmount()).isEqualByComparingTo("200.00");
        assertThat(beforeDecisions.stages()).hasSize(4);
        approvalService.decide(provinceUserId, amountChange.id(), true, null);
        approvalService.decide(provinceUserId, termination.id(), true, null);

        var defaultOverview = workbenchService.overview(cityUserId, false);
        assertThat(defaultOverview.projectCount()).isEqualTo(1);
        assertThat(defaultOverview.totalExpectedAmount()).isEqualByComparingTo("150.00");
        assertThat(defaultOverview.stages()).extracting(stage -> stage.stageCode())
                .containsExactly("SOLUTION_EXCHANGE", "BIDDING", "CONVERTED", "LEGACY_SIGNED");
        assertThat(defaultOverview.stages().getFirst().projectCount()).isEqualTo(1);
        var includingTerminated = workbenchService.overview(interfaceUserId, true);
        assertThat(includingTerminated.projectCount()).isEqualTo(2);
        assertThat(includingTerminated.totalExpectedAmount()).isEqualByComparingTo("250.00");
        assertThat(includingTerminated.stages()).hasSize(5);
        assertThat(includingTerminated.stages().get(4).stageCode()).isEqualTo("TERMINATED");
        assertThat(includingTerminated.stages().get(4).projectCount()).isEqualTo(1);

        mockMvc.perform(get("/api/v1/projects/workbench/overview")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projectCount").value(1))
                .andExpect(jsonPath("$.data.stages.length()").value(4));
        mockMvc.perform(get("/api/v1/projects/workbench/overview?includeTerminated=true")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projectCount").value(2))
                .andExpect(jsonPath("$.data.stages[4].projectCount").value(1));
    }

    @Test
    void recentActivitiesRespectCityScopeAndExcludePendingChanges() throws Exception {
        var projectId = createProject();
        var secondCityId = UUID.randomUUID();
        var secondCityUserId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, '第二地市', true)",
                secondCityId.toString(), provinceId.toString(), secondCityId.toString().replace("-", ""));
        addUserInProvince(secondCityUserId, provinceId, secondCityId, "CITY_REPORTER");
        var otherProjectId = projectService.createProject(secondCityUserId, new CreateProjectCommand(
                provinceId, secondCityId, "异地项目", "客户", "P01", "升级需求",
                new BigDecimal("90.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("30.00"))),
                "初次交流", "继续跟进")).id();
        progressService.append(cityUserId, projectId, new AppendProgressCommand("推进方案", "准备招标", null));
        var pending = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TOTAL_AMOUNT, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户追加预算", null, new BigDecimal("120.00"), null));

        var beforeApproval = activityService.recent(cityUserId);
        assertThat(beforeApproval).hasSize(2);
        assertThat(beforeApproval).extracting(item -> item.projectId()).containsOnly(projectId);
        assertThat(beforeApproval).extracting(item -> item.summary())
                .contains("追加项目进展").noneMatch(item -> item.contains("重大变更"));
        assertThat(activityService.recent(provinceUserId)).extracting(item -> item.projectId())
                .contains(projectId, otherProjectId);

        approvalService.decide(provinceUserId, pending.id(), true, null);
        mockMvc.perform(get("/api/v1/projects/workbench/recent-activities")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].projectId").value(projectId.toString()))
                .andExpect(jsonPath("$.data[0].summary").value("重大变更审批通过"));
        assertThat(activityService.recent(secondCityUserId)).extracting(item -> item.projectId())
                .containsOnly(otherProjectId);
    }

    @Test
    void workbenchRespectsCityScopeAndReturnsZeroForEmptyScope() throws Exception {
        createProject();
        var otherCityId = UUID.randomUUID();
        var otherCityUserId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, '其他地市', true)",
                otherCityId.toString(), provinceId.toString(), otherCityId.toString().replace("-", ""));
        jdbc.update("INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled) VALUES (UUID_TO_BIN(?), ?, '其他地市人员', UUID_TO_BIN(?), UUID_TO_BIN(?), true)",
                otherCityUserId.toString(), otherCityUserId.toString(), provinceId.toString(), otherCityId.toString());
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'CITY_REPORTER')",
                otherCityUserId.toString());

        var empty = workbenchService.overview(otherCityUserId, false);
        assertThat(empty.projectCount()).isZero();
        assertThat(empty.totalExpectedAmount()).isEqualByComparingTo("0");
        assertThat(empty.stages()).allSatisfy(stage -> assertThat(stage.projectCount()).isZero());
        projectService.createProject(otherCityUserId, new CreateProjectCommand(
                provinceId, otherCityId, "其他地市项目", "客户", "P01", "独立需求",
                new BigDecimal("70.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("30.00"))),
                "完成初次沟通", "继续跟进"));
        assertThat(workbenchService.overview(cityUserId, false).projectCount()).isEqualTo(1);
        assertThat(workbenchService.overview(otherCityUserId, false).projectCount()).isEqualTo(1);
        assertThat(workbenchService.overview(provinceUserId, false).projectCount()).isEqualTo(2);
        assertThat(mapService.current(cityUserId, null, false, null).regions())
                .filteredOn(region -> region.id().equals(otherCityId))
                .singleElement().satisfies(region -> {
                    assertThat(region.authorized()).isFalse();
                    assertThat(region.projectCount()).isZero();
                    assertThat(region.expectedAmount()).isEqualByComparingTo("0");
                    assertThat(region.categoryTotals().network()).isZero();
                });
        assertThat(mapService.current(provinceUserId, null, false, null).regions())
                .filteredOn(region -> region.id().equals(otherCityId))
                .singleElement().satisfies(region -> {
                    assertThat(region.expectedAmount()).isEqualByComparingTo("70.00");
                    assertThat(region.categoryTotals().network()).isEqualByComparingTo("30.00");
                });
        assertThat(workbenchService.overview(interfaceUserId, false).totalExpectedAmount())
                .isEqualByComparingTo("170.00");

        var adminId = UUID.randomUUID();
        addUser(adminId, "SYSTEM_ADMIN", false);
        assertThat(workbenchService.overview(adminId, false).projectCount()).isGreaterThanOrEqualTo(2);
    }

    @Test
    void nationalReadersCanViewAcrossProvincesWithoutBusinessWritePermission() throws Exception {
        var localProjectId = createProject();
        var otherProvinceId = UUID.randomUUID();
        var otherCityId = UUID.randomUUID();
        var otherLeaderId = UUID.randomUUID();
        var otherCityUserId = UUID.randomUUID();
        var groupUserId = UUID.randomUUID();
        var adminUserId = UUID.randomUUID();
        var otherProjectName = "跨省项目-" + otherCityId;
        jdbc.update("INSERT INTO organization_province (id, province_code, province_name, enabled) VALUES (UUID_TO_BIN(?), ?, ?, true)",
                otherProvinceId.toString(), otherProvinceId.toString().replace("-", ""), "跨省测试省分");
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, true)",
                otherCityId.toString(), otherProvinceId.toString(), otherCityId.toString().replace("-", ""), "跨省测试地市");
        addUserInProvince(otherLeaderId, otherProvinceId, null, "PROVINCE_REPORTER");
        addUserInProvince(otherCityUserId, otherProvinceId, otherCityId, "CITY_REPORTER");
        var otherProjectId = projectService.createProject(otherCityUserId, new CreateProjectCommand(
                otherProvinceId, otherCityId, otherProjectName, "客户", "P01", "跨省需求",
                new BigDecimal("70.00"), otherLeaderId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("30.00"))),
                "完成初次沟通", "继续跟进")).id();
        addUserInProvince(groupUserId, null, null, "GROUP_REVIEWER");
        addUserInProvince(adminUserId, null, null, "SYSTEM_ADMIN");

        var otherProvinceQuery = new ProjectQuery(null, otherProjectName, null, null,
                otherProvinceId, null, true);
        assertThat(projectService.findProjects(groupUserId, otherProvinceQuery, PageRequest.of(0, 20))
                .getContent()).extracting(project -> project.id()).containsExactly(otherProjectId);
        assertThat(projectService.findProjects(adminUserId, otherProvinceQuery, PageRequest.of(0, 20))
                .getContent()).extracting(project -> project.id()).containsExactly(otherProjectId);
        assertThat(projectService.findProjects(provinceUserId, otherProvinceQuery, PageRequest.of(0, 20))
                .getContent()).isEmpty();
        assertThat(projectService.findDetail(groupUserId, localProjectId).id()).isEqualTo(localProjectId);
        assertThat(projectService.findDetail(groupUserId, otherProjectId).id()).isEqualTo(otherProjectId);
        for (var role : List.of("DS_TECH", "DS_INTELLIGENCE", "GD_DPASS")) {
            var nationalUserId = UUID.randomUUID();
            addUserInProvince(nationalUserId, null, null, role);
            assertThat(projectService.findDetail(nationalUserId, otherProjectId).id()).isEqualTo(otherProjectId);
        }
        assertThat(workbenchService.breakdown(groupUserId, false).cities())
                .extracting(city -> city.cityId()).contains(cityId, otherCityId);
        var map = mapService.current(groupUserId, null, false, null);
        assertThat(map.level()).isEqualTo("NATIONAL");
        assertThat(map.regions()).filteredOn(region -> region.id().equals(provinceId)
                || region.id().equals(otherProvinceId))
                .extracting(region -> region.projectCount()).containsExactlyInAnyOrder(1L, 1L);
        assertThat(mapService.current(cityUserId, null, false, null).level()).isEqualTo("PROVINCE");
        var foreignMap = catchThrowable(() -> mapService.current(cityUserId, otherProvinceId, false, null));
        assertThat(((BusinessException) foreignMap).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);
        when(mapBoundaryClient.fetch("100000"))
                .thenReturn("{\"type\":\"FeatureCollection\",\"features\":[]}".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(get("/api/v1/projects/workbench/map/boundaries/100000")
                        .header("X-NDI-Actor-Id", groupUserId.toString()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/projects/workbench/map/boundaries/100000")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/projects/workbench/map/boundaries/not-a-code")
                        .header("X-NDI-Actor-Id", groupUserId.toString()))
                .andExpect(status().isBadRequest());
        assertThat(workbenchService.overview(adminUserId, false).projectCount())
                .isGreaterThan(workbenchService.overview(provinceUserId, false).projectCount());
        var export = exportService.submit(groupUserId, otherProvinceQuery);
        assertThat(exportService.find(groupUserId, export.id()).status()).isEqualTo(ProjectExportStatus.PENDING);
        jdbc.update("DELETE FROM project_export_task WHERE id = UUID_TO_BIN(?)", export.id().toString());
        var denied = catchThrowable(() -> progressService.append(groupUserId, otherProjectId,
                new AppendProgressCommand("不可写入", "不可写入", null)));
        assertThat(((BusinessException) denied).errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN);
        jdbc.update("UPDATE project_project SET current_stage_code = 'TERMINATED' WHERE id = UUID_TO_BIN(?)",
                localProjectId.toString());
        assertThat(mapService.current(groupUserId, null, false, null).regions())
                .filteredOn(region -> region.id().equals(provinceId))
                .singleElement().satisfies(region -> assertThat(region.projectCount()).isZero());
        assertThat(mapService.current(groupUserId, null, true, ProjectStage.TERMINATED).regions())
                .filteredOn(region -> region.id().equals(provinceId))
                .singleElement().satisfies(region -> assertThat(region.projectCount()).isEqualTo(1));
    }

    @Test
    void workbenchBreakdownKeepsScopeTotalsAndShowsAssignedApprovalBadge() throws Exception {
        var activeId = createProject();
        var terminatedId = createProject();
        var otherCityId = UUID.randomUUID();
        var otherCityUserId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, '第二地市', true)",
                otherCityId.toString(), provinceId.toString(), otherCityId.toString().replace("-", ""));
        jdbc.update("INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled) VALUES (UUID_TO_BIN(?), ?, '第二地市人员', UUID_TO_BIN(?), UUID_TO_BIN(?), true)",
                otherCityUserId.toString(), otherCityUserId.toString(), provinceId.toString(), otherCityId.toString());
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'CITY_REPORTER')",
                otherCityUserId.toString());
        projectService.createProject(otherCityUserId, new CreateProjectCommand(
                provinceId, otherCityId, "第二地市项目", "客户", "P02", "化工升级需求",
                new BigDecimal("70.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("GEWU", new BigDecimal("30.00"))),
                "已开展交流", "继续跟进"));

        var termination = approvalService.submitMajorChange(cityUserId, terminatedId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户终止项目", null, null, null));
        approvalService.decide(provinceUserId, termination.id(), true, null);
        var pending = approvalService.submitMajorChange(cityUserId, activeId, new MajorChangeCommand(
                MajorChangeType.TOTAL_AMOUNT, ProjectInitiatorLevel.CITY, provinceUserId,
                "预算调整", null, new BigDecimal("120.00"), null));

        var province = workbenchService.breakdown(provinceUserId, false);
        assertThat(province.cities()).hasSize(2);
        assertThat(province.industries()).hasSize(2);
        assertThat(province.cities().stream().mapToLong(item -> item.projectCount()).sum()).isEqualTo(2);
        assertThat(province.industries().stream().map(item -> item.expectedAmount())
                .reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo("170.00");
        assertThat(province.industries().getFirst().industryName()).isEqualTo("能源");
        assertThat(province.cities().getFirst().cityName()).isEqualTo("测试地市");
        assertThat(workbenchService.breakdown(cityUserId, false).cities()).hasSize(1);
        assertThat(workbenchService.breakdown(otherCityUserId, false).industries()).extracting("industryCode")
                .containsExactly("P02");
        assertThat(workbenchService.breakdown(otherCityUserId, false).cities()).extracting("cityId")
                .containsExactly(otherCityId);
        assertThat(workbenchService.breakdown(provinceUserId, true).industries().getFirst().expectedAmount())
                .isEqualByComparingTo("200.00");

        var approverOverview = workbenchService.overview(provinceUserId, false);
        assertThat(approverOverview.approvals().pendingCount()).isEqualTo(1);
        assertThat(approverOverview.approvals().overdueCount()).isZero();
        assertThat(workbenchService.overview(cityUserId, false).approvals().pendingCount()).isZero();
        jdbc.update("UPDATE project_approval_request SET due_at = DATE_SUB(NOW(6), INTERVAL 1 HOUR) WHERE id = UUID_TO_BIN(?)",
                pending.id().toString());
        assertThat(workbenchService.overview(provinceUserId, false).approvals().overdueCount()).isEqualTo(1);

        mockMvc.perform(get("/api/v1/projects/workbench/breakdown")
                        .header("X-NDI-Actor-Id", provinceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cities.length()").value(2))
                .andExpect(jsonPath("$.data.industries.length()").value(2));
        mockMvc.perform(get("/api/v1/projects/workbench/breakdown")
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cities.length()").value(1));
        mockMvc.perform(get("/api/v1/projects/workbench/overview")
                        .header("X-NDI-Actor-Id", provinceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.approvals.pendingCount").value(1))
                .andExpect(jsonPath("$.data.approvals.overdueCount").value(1))
                .andExpect(jsonPath("$.data.approvals.inboxApiPath").value("/api/v1/projects/approvals/inbox"));
        approvalService.decide(provinceUserId, pending.id(), true, null);
    }

    @Test
    void mapCombinesStageMetricsWithinActorScopeAndRejectsAmbiguousFilters() throws Exception {
        createProject();
        var bidding = createProject();
        var terminated = createProject();
        jdbc.update("UPDATE project_project SET current_stage_code='BIDDING' WHERE id=UUID_TO_BIN(?)", bidding.toString());
        jdbc.update("UPDATE project_project SET current_stage_code='TERMINATED' WHERE id=UUID_TO_BIN(?)", terminated.toString());
        var combined = mapService.viewStages(cityUserId, null, null, false,
                List.of(ProjectStage.SOLUTION_EXCHANGE, ProjectStage.BIDDING));
        assertThat(combined.stageCodes()).containsExactly("BIDDING", "SOLUTION_EXCHANGE");
        assertThat(combined.stageCode()).isNull();
        assertThat(combined.regions()).filteredOn(region -> region.id().equals(cityId)).singleElement()
                .satisfies(region -> {
                    assertThat(region.projectCount()).isEqualTo(2);
                    assertThat(region.expectedAmount()).isEqualByComparingTo("200.00");
                    assertThat(region.categoryTotals().network()).isEqualByComparingTo("120.00");
                });
        mockMvc.perform(get("/api/v1/projects/workbench/map")
                .header("X-NDI-Actor-Id", cityUserId.toString()).param("stage", "BIDDING"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.stageCode").value("BIDDING"))
                .andExpect(jsonPath("$.data.stageCodes[0]").value("BIDDING"));
        mockMvc.perform(get("/api/v1/projects/workbench/map")
                .header("X-NDI-Actor-Id", cityUserId.toString()).param("stage", "SOLUTION_EXCHANGE", "BIDDING"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.stageCodes.length()").value(2));
        for (var stages : List.of(new String[]{"BIDDING", "BIDDING"},
                new String[]{"BIDDING", "TERMINATED"}, new String[]{"UNKNOWN"})) {
            mockMvc.perform(get("/api/v1/projects/workbench/map")
                    .header("X-NDI-Actor-Id", cityUserId.toString()).param("stage", stages))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(get("/api/v1/projects/workbench/map")
                .header("X-NDI-Actor-Id", cityUserId.toString()).param("stage", "BIDDING", "TERMINATED")
                .param("includeTerminated", "true")).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/projects/workbench/map")
                .header("X-NDI-Actor-Id", cityUserId.toString()).param("stage", "SOLUTION_EXCHANGE", "BIDDING")
                .param("provinceId", UUID.randomUUID().toString())).andExpect(status().isForbidden());
    }
}
