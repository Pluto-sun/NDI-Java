package com.pluto.ndi.integration;

import com.pluto.ndi.shared.excel.ExportFormat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectExportStatus;
import com.pluto.ndi.projects.service.CreateProjectCommand;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.ProjectQuery;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.mockito.ArgumentCaptor;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.spy;
import static org.mockito.ArgumentMatchers.eq;

abstract class ProjectSearchAndExportScenarios extends ProjectFixture {

    @Test
    void projectListCombinesFiltersWithActorScope() throws Exception {
        var activeId = createProject();
        var terminatedId = createProject();
        var termination = approvalService.submitMajorChange(cityUserId, terminatedId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户停止项目", null, null, null));
        approvalService.decide(provinceUserId, termination.id(), true, null);
        var activeCode = projectRepository.findById(activeId).orElseThrow().projectCode();

        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("projectName", "原项目")
                        .param("industryCode", "p01")
                        .param("includeTerminated", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(activeId.toString()));
        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("stage", "TERMINATED")
                        .param("projectCode", activeCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));
        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("provinceId", UUID.randomUUID().toString()))
                .andExpect(status().isBadRequest());

        var otherProvince = UUID.randomUUID();
        var otherCity = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_province (id, province_code, province_name, enabled) VALUES (UUID_TO_BIN(?), ?, ?, true)",
                otherProvince.toString(), otherProvince.toString().replace("-", ""), "其他省分");
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, true)",
                otherCity.toString(), provinceId.toString(), otherCity.toString().replace("-", ""), "另一地市");
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("provinceIds", otherProvince.toString(), provinceId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(activeId.toString()));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("stageMode", "all")
                        .param("provinceIds", otherProvince.toString(), provinceId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("stageMode", "all")
                        .param("provinceIds", provinceId.toString()).param("cityIds", otherCity.toString(), cityId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("provinceIds", otherProvince.toString()).param("cityIds", cityId.toString()))
                .andExpect(status().isBadRequest());

        jdbc.update("UPDATE project_project SET project_name = '进度%目标' WHERE id = UUID_TO_BIN(?)",
                activeId.toString());
        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("projectName", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1));
    }

    @Test
    void bothSubmissionRoutesValidateFormatsAndServeOnlyThePersistedWorkbook() throws Exception {
        createProject();
        for (var path : List.of("/api/v1/projects/exports", "/api/v1/opportunities/exports")) {
            for (var body : List.of("{\"format\":null}", "{\"format\":\"\"}", "{\"format\":\"CSV\"}",
                    "{\"format\":\"csv\",\"format\":\"xlsx\"}", "{\"fields\":null}", "{\"selectedFields\":[]}")) {
                mockMvc.perform(post(path).header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json").content(body)).andExpect(status().isBadRequest());
            }
            var response = mockMvc.perform(post(path).header("X-NDI-Actor-Id", cityUserId.toString())
                    .contentType("application/json").content("""
                            {"format":"xlsx","stageMode":"all","projectName":"原项目","selectedFields":["name","projectCode"]}
                            """)).andExpect(status().isAccepted()).andExpect(jsonPath("$.data.format").value("xlsx"))
                    .andReturn().getResponse().getContentAsByteArray();
            var id = UUID.fromString(new ObjectMapper().readTree(response).at("/data/id").asText());
            exportWorker.runPending();
            mockMvc.perform(get("/api/v1/projects/exports/{id}", id).header("X-NDI-Actor-Id", cityUserId.toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.format").value("xlsx"))
                    .andExpect(jsonPath("$.data.status").value("COMPLETED"));
            var bytes = ArgumentCaptor.forClass(byte[].class);
            verify(exportFileDirectory).storeExport(eq(id), eq(ExportFormat.XLSX), bytes.capture());
            when(exportFileDirectory.openExport(id, ExportFormat.XLSX))
                    .thenReturn(new java.io.ByteArrayInputStream(bytes.getValue()));
            var file = mockMvc.perform(get("/api/v1/projects/exports/{id}/download", id).param("format", "csv")
                            .header("X-NDI-Actor-Id", cityUserId.toString()))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(header().string("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .andExpect(header().string("Content-Disposition", "attachment; filename=\"projects-" + id + ".xlsx\""))
                    .andReturn().getResponse().getContentAsByteArray();
            try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(file))) {
                var sheet = book.getSheetAt(0);
                assertThat(sheet.getRow(0).getCell(0).getStringCellValue()).isEqualTo("项目名称");
                assertThat(sheet.getRow(0).getCell(1).getStringCellValue()).isEqualTo("项目编号");
                assertThat(sheet.getRow(1).getCell(0).getStringCellValue()).contains("原项目");
            }
        }
    }

    @Test
    void exportUsesScopedQueryAndAuditsDownload() throws Exception {
        createProject();
        var response = mockMvc.perform(post("/api/v1/projects/exports")
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("{\"projectName\":\"原项目\",\"industryCode\":\"P01\",\"includeTerminated\":false}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        var taskId = UUID.fromString(new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(response).path("data").path("id").asText());
        exportWorker.runPending();
        assertThat(exportService.find(cityUserId, taskId).status()).isEqualTo(ProjectExportStatus.COMPLETED);
        var csvBytes = ArgumentCaptor.forClass(byte[].class);
        verify(exportFileDirectory).storeExport(eq(taskId), eq(ExportFormat.CSV), csvBytes.capture());
        assertThat(new String(csvBytes.getValue(), StandardCharsets.UTF_8)).contains("原项目");

        var input = spy(new java.io.ByteArrayInputStream(csvBytes.getValue()));
        when(exportFileDirectory.openExport(taskId, ExportFormat.CSV)).thenReturn(input);
        mockMvc.perform(get("/api/v1/projects/exports/{exportId}/download", taskId)
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/csv;charset=UTF-8"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"projects-" + taskId + ".csv\""))
                .andExpect(header().doesNotExist("Location"))
                .andExpect(content().bytes(csvBytes.getValue()));
        verify(input).close();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_export_download WHERE export_id = UUID_TO_BIN(?)",
                Integer.class, taskId.toString())).isEqualTo(1);
        mockMvc.perform(get("/api/v1/projects/exports/{exportId}/download", taskId)
                        .header("X-NDI-Actor-Id", provinceUserId.toString()))
                .andExpect(status().isForbidden());

        var anotherCityId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, '调岗地市', true)",
                anotherCityId.toString(), provinceId.toString(), anotherCityId.toString().replace("-", ""));
        jdbc.update("UPDATE identity_user_account SET city_id = UUID_TO_BIN(?) WHERE id = UUID_TO_BIN(?)",
                anotherCityId.toString(), cityUserId.toString());
        mockMvc.perform(get("/api/v1/projects/exports/{exportId}/download", taskId)
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isForbidden());
    }

    @Test
    void advancedFiltersShareLiteralMatchingScopeAndExportWithoutDuplicateExperts() throws Exception {
        var projectId = createProject();
        jdbc.update("UPDATE project_project SET signing_subject_code='DS_SIGN', city_account_manager_name='客户%_经理' WHERE id=UUID_TO_BIN(?)", projectId.toString());
        jdbc.update("UPDATE identity_user_account SET display_name='省分%_负责人' WHERE id=(SELECT province_leader_user_id FROM project_project WHERE id=UUID_TO_BIN(?))", projectId.toString());
        jdbc.update("INSERT INTO project_support_expert(project_id,sort_order,expert_name) VALUES(UUID_TO_BIN(?),0,'测试%_专家甲'),(UUID_TO_BIN(?),1,'测试%_专家乙')", projectId.toString(), projectId.toString());
        var filter = new ProjectQuery(null, null, null, null, null, null, true,
                " ds_sign ", " %_ ", "客户%_", "测试%_", "原项目");
        assertThat(projectService.findProjects(cityUserId, filter, org.springframework.data.domain.PageRequest.of(0, 1)).getTotalElements()).isEqualTo(1);
        assertThat(projectService.countProjects(cityUserId, filter)).isEqualTo(1);
        for (var field : List.of("provinceLeaderName", "cityAccountManagerName", "productSupportExpertName", "keyword")) {
            mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                            .param(field, "不匹配的条件"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        }
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("signingSubjectCode", "PROVINCE_SIGN"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("signingSubjectCode", "DS_SIGN").param("provinceLeaderName", "%_")
                        .param("cityAccountManagerName", "客户%_").param("productSupportExpertName", "测试%_")
                        .param("keyword", "原项目").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(projectId.toString()));
        var task = exportService.submit(cityUserId, filter);
        exportWorker.runPending();
        assertThat(exportService.find(cityUserId, task.id()).rowCount()).isEqualTo(1);
        var csv = ArgumentCaptor.forClass(byte[].class);
        verify(exportFileDirectory).storeExport(eq(task.id()), eq(ExportFormat.CSV), csv.capture());
        assertThat(new String(csv.getValue(), StandardCharsets.UTF_8)).contains("原项目");
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("provinceLeaderName", "不匹配的负责人"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("signingSubjectCode", "INVALID"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/v1/projects/exports").header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json").content("{\"signingSubjectCode\":\"INVALID\"}"))
                .andExpect(status().isBadRequest());
        var otherCity = UUID.randomUUID();
        var otherReporter = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id,province_id,city_code,city_name,enabled) VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,'筛选隔离市',true)", otherCity.toString(), provinceId.toString(), otherCity.toString().replace("-", ""));
        addUserInProvince(otherReporter, provinceId, otherCity, "CITY_REPORTER");
        assertThat(projectService.countProjects(otherReporter, filter)).isZero();
    }

    @Test
    void administratorCanExportWithoutHavingProjectCreatePermission() {
        var administratorId = UUID.randomUUID();
        addUserInProvince(administratorId, null, null, "SYSTEM_ADMIN");
        var export = exportService.submit(administratorId, ProjectQuery.all());
        assertThat(export.status()).isEqualTo(ProjectExportStatus.PENDING);
        jdbc.update("DELETE FROM project_export_task WHERE id = UUID_TO_BIN(?)", export.id().toString());
        var denied = catchThrowable(() -> projectService.createProject(administratorId, new CreateProjectCommand(
                provinceId, cityId, "管理员不得创建", "客户", "P01", "客户需求",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("20.00"))),
                "项目交流", "继续跟进")));
        assertThat(((BusinessException) denied).errorCode()).isEqualTo(ProjectErrorCode.CREATION_FORBIDDEN);
    }

    @Test
    void exportFieldsArePersistedOrderedValidatedAndEnrichedWithinScope() throws Exception {
        var project = createProject();
        jdbc.update("INSERT INTO project_support_expert(project_id,sort_order,expert_name) VALUES(UUID_TO_BIN(?),0,'专家乙'),(UUID_TO_BIN(?),1,'专家甲')", project.toString(), project.toString());
        jdbc.update("UPDATE project_activity_state SET last_activity_at='2030-01-01 00:00:00' WHERE project_id=UUID_TO_BIN(?)", project.toString());
        var fields = List.of("productSupportExpertNames", "projectName", "province", "city", "provinceLeaderName", "signingSubjectCode", "currentStageName", "cityAccountManagerName", "customerIndustry", "categories", "updatedAt");
        var result = mockMvc.perform(post("/api/v1/projects/exports").header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json").content(json.writeValueAsString(Map.of("projectName", "原项目", "fields", fields))))
                .andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
        var task = UUID.fromString(json.readTree(result).path("data").path("id").asText());
        assertThat(exportService.find(cityUserId, task).fields()).containsExactlyElementsOf(fields);
        exportWorker.runPending();
        var csv = ArgumentCaptor.forClass(byte[].class);
        verify(exportFileDirectory).storeExport(eq(task), eq(ExportFormat.CSV), csv.capture());
        assertThat(new String(csv.getValue(), StandardCharsets.UTF_8)).startsWith("\uFEFF产品单位支撑专家,项目名称,省分,地市,省分负责人,签约主体,项目阶段,地市客户经理,客户所属行业,三化类别,最近更新时间\r\n")
                .contains("专家乙、专家甲", "PROVINCE_SIGN", "方案交流", "客户经理", "5G工业专网", "2030-01-01T00:00:00Z");
        assertThat(exportService.find(cityUserId, task).rowCount()).isEqualTo(1);
        mockMvc.perform(get("/api/v1/projects/exports/fields").header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(25));
        for (var invalid : List.of(List.<String>of(), List.of("unknown"), List.of("projectName", "projectName"))) {
            mockMvc.perform(post("/api/v1/projects/exports").header("X-NDI-Actor-Id", cityUserId.toString())
                            .contentType("application/json").content(json.writeValueAsString(Map.of("fields", invalid))))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_INVALID_EXPORT_FIELDS"));
        }
        mockMvc.perform(get("/api/v1/projects/exports/{id}", task).header("X-NDI-Actor-Id", provinceUserId.toString()))
                .andExpect(status().isForbidden());
    }

    @Test
    void legacyTasksKeepDefaultFieldsAndInvalidTaskFieldsFailWithoutBlockingQueue() {
        createProject();
        var legacy = exportService.submit(cityUserId, ProjectQuery.all());
        jdbc.update("UPDATE project_export_task SET filter_json=JSON_REMOVE(filter_json,'$._exportFormat'),selected_fields=NULL WHERE id=UUID_TO_BIN(?)", legacy.id().toString());
        assertThat(exportService.find(cityUserId, legacy.id()).format()).isEqualTo("csv");
        assertThat(exportService.find(cityUserId, legacy.id()).fields()).hasSize(13).contains("coCreationBenchmark","industryProduct");
        exportWorker.runPending();
        assertThat(exportService.find(cityUserId, legacy.id()).status()).isEqualTo(ProjectExportStatus.COMPLETED);
        var malformed = exportService.submit(cityUserId, ProjectQuery.all());
        jdbc.update("UPDATE project_export_task SET filter_json=JSON_SET(filter_json,'$._exportFormat','xls') WHERE id=UUID_TO_BIN(?)",
                malformed.id().toString());
        exportWorker.runPending();
        assertThat(jdbc.queryForObject("SELECT status FROM project_export_task WHERE id=UUID_TO_BIN(?)",
                String.class, malformed.id().toString())).isEqualTo("FAILED");
        var bad = exportService.submit(cityUserId, ProjectQuery.all());
        jdbc.update("UPDATE project_export_task SET selected_fields=CAST('[\"unknown\"]' AS JSON) WHERE id=UUID_TO_BIN(?)", bad.id().toString());
        exportWorker.runPending();
        assertThat(exportService.find(cityUserId, bad.id()).status()).isEqualTo(ProjectExportStatus.FAILED);
        var good = exportService.submit(cityUserId, ProjectQuery.all(), List.of("projectName"));
        exportWorker.runPending();
        assertThat(exportService.find(cityUserId, good.id()).status()).isEqualTo(ProjectExportStatus.COMPLETED);
    }

    @Test
    void dateFiltersUseShanghaiDaysIncludeLastMicrosecondAndMatchExport() throws Exception {
        var first = createProject();
        var last = createProject();
        var next = createProject();
        var previous = createProject();
        var unknown = createProject();
        jdbc.update("UPDATE project_project SET opportunity_date=? WHERE id=UUID_TO_BIN(?)", "2026-06-30 16:00:00.000000", first.toString());
        jdbc.update("UPDATE project_project SET opportunity_date=? WHERE id=UUID_TO_BIN(?)", "2026-07-01 15:59:59.999999", last.toString());
        jdbc.update("UPDATE project_project SET opportunity_date=? WHERE id=UUID_TO_BIN(?)", "2026-07-01 16:00:00.000000", next.toString());
        jdbc.update("UPDATE project_project SET opportunity_date=? WHERE id=UUID_TO_BIN(?)", "2026-06-30 15:59:59.999999", previous.toString());
        jdbc.update("UPDATE project_project SET opportunity_date=NULL WHERE id=UUID_TO_BIN(?)", unknown.toString());
        var date = LocalDate.of(2026, 7, 1);
        var filter = new ProjectQuery(null, null, null, null, null, null, true,
                null, null, null, null, null, date, date);
        assertThat(projectService.countProjects(cityUserId, filter)).isEqualTo(2);
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("opportunityDateStart", "2026-07-01").param("opportunityDateEnd", "2026-07-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString()).param("opportunityDateStart", "2026-07-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(3));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString()).param("opportunityDateEnd", "2026-07-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(3));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("opportunityDateStart", "1000-01-01").param("opportunityDateEnd", "9999-12-31"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(4));
        mockMvc.perform(get("/api/v1/projects").header("X-NDI-Actor-Id", cityUserId.toString())
                        .param("opportunityDateStart", "2026-07-02").param("opportunityDateEnd", "2026-07-01"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_INVALID_DATE_RANGE"));
        mockMvc.perform(post("/api/v1/projects/exports").header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json").content("{\"opportunityDateStart\":\"2026-07-02\",\"opportunityDateEnd\":\"2026-07-01\"}"))
                .andExpect(status().isBadRequest());
        var task = exportService.submit(cityUserId, filter);
        exportWorker.runPending();
        assertThat(exportService.find(cityUserId, task.id()).rowCount()).isEqualTo(2);
        var csv = ArgumentCaptor.forClass(byte[].class);
        verify(exportFileDirectory).storeExport(eq(task.id()), eq(ExportFormat.CSV), csv.capture());
        assertThat(new String(csv.getValue(), StandardCharsets.UTF_8)).contains("原项目-2").doesNotContain("原项目-3", "原项目-4", "原项目-5");
    }

    @Test
    void productMultiSelectUsesCategoryMembershipForListCountAndExport() throws Exception {
        var first = createProject();
        var second = createProject();
        var excluded = createProject();
        setSignedProject(first, "产品筛选合同");
        jdbc.update("""
                INSERT INTO project_category_amount(id,project_id,category_code,expected_amount)
                VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),'GEWU',0)
                """, first.toString());
        jdbc.update("UPDATE project_category_amount SET category_code='GEWU' WHERE project_id=UUID_TO_BIN(?)",
                second.toString());
        jdbc.update("UPDATE project_category_amount SET category_code='WANGWU' WHERE project_id=UUID_TO_BIN(?)",
                excluded.toString());
        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString()).param("productCodes", "NETWORK", "GEWU")
                        .param("stageMode", "all").param("size", "1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.items.length()").value(1));
        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString()).param("productCodes", "NETWORK", "GEWU")
                        .param("stage", "LEGACY_SIGNED")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(first.toString()));
        mockMvc.perform(get("/api/v1/projects")
                        .header("X-NDI-Actor-Id", cityUserId.toString()).param("productCodes", "unknown"))
                .andExpect(status().isBadRequest());
        var accepted = mockMvc.perform(post("/api/v1/projects/exports")
                        .header("X-NDI-Actor-Id", cityUserId.toString()).contentType("application/json")
                        .content(json.writeValueAsString(Map.of("stageMode", "all", "productCodes", List.of("NETWORK", "GEWU"),
                                "fields", List.of("projectName", "currentStageName")))))
                .andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
        var task = UUID.fromString(json.readTree(accepted).path("data").path("id").asText());
        exportWorker.runPending();
        var csv = ArgumentCaptor.forClass(byte[].class);
        verify(exportFileDirectory).storeExport(eq(task), eq(ExportFormat.CSV), csv.capture());
        assertThat(exportService.find(cityUserId, task).rowCount()).isEqualTo(2);
        assertThat(new String(csv.getValue(), StandardCharsets.UTF_8))
                .contains("已签约（旧）", "原项目-2").doesNotContain("原项目-3");
    }
}
