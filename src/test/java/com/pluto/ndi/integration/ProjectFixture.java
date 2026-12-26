package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.NdiApplication;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.DocumentDirectory;
import com.pluto.ndi.documents.service.ExportFileDirectory;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.projects.service.CreateProjectCommand;
import com.pluto.ndi.projects.service.ProjectApprovalService;
import com.pluto.ndi.projects.service.ProjectApprovalInboxService;
import com.pluto.ndi.projects.service.ProjectApprovalNotificationService;
import com.pluto.ndi.projects.service.ProjectApprovalReminderWriter;
import com.pluto.ndi.projects.service.ProjectApprovalReminderJob;
import com.pluto.ndi.projects.service.ProjectProgressService;
import com.pluto.ndi.projects.service.ProjectDocumentService;
import com.pluto.ndi.projects.service.ProjectProfileService;
import com.pluto.ndi.projects.service.ProjectWorkbenchService;
import com.pluto.ndi.projects.service.ProjectActivityService;
import com.pluto.ndi.projects.service.ProjectMapService;
import com.pluto.ndi.projects.service.ProjectMapBoundaryClient;
import com.pluto.ndi.projects.service.ProjectService;
import com.pluto.ndi.projects.service.ProjectExportService;
import com.pluto.ndi.projects.service.ProjectExportWorker;
import com.pluto.ndi.projects.service.ProjectStageService;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(classes = NdiApplication.class)
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
abstract class ProjectFixture extends ApplicationMySqlIT {

    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper json;
    @Autowired ProjectService projectService;
    @Autowired ProjectApprovalService approvalService;
    @Autowired ApprovalPolicyService approvalPolicyService;
    @Autowired ProjectRepository projectRepository;
    @Autowired ProjectApprovalRequestRepository approvalRepository;
    @Autowired ProjectStageService stageService;
    @Autowired ProjectApprovalInboxService inboxService;
    @Autowired ProjectApprovalNotificationService notificationService;
    @Autowired ProjectApprovalReminderWriter reminderWriter;
    @Autowired ProjectApprovalReminderJob reminderJob;
    @Autowired ProjectProgressService progressService;
    @Autowired ProjectDocumentService projectDocumentService;
    @Autowired ProjectProfileService profileService;
    @Autowired ProjectWorkbenchService workbenchService;
    @Autowired ProjectActivityService activityService;
    @Autowired ProjectMapService mapService;
    @Autowired ProjectExportService exportService;
    @Autowired ProjectExportWorker exportWorker;
    @MockitoBean DocumentDirectory documentDirectory;
    @MockitoBean ExportFileDirectory exportFileDirectory;
    @MockitoBean ProjectMapBoundaryClient mapBoundaryClient;

    UUID provinceId;
    UUID cityId;
    UUID cityUserId;
    UUID provinceUserId;
    UUID interfaceUserId;
    int createdProjectCount;

    @BeforeEach
    void seedIdentity() {
        createdProjectCount = 0;
        provinceId = UUID.randomUUID();
        cityId = UUID.randomUUID();
        cityUserId = UUID.randomUUID();
        provinceUserId = UUID.randomUUID();
        interfaceUserId = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_province (id, province_code, province_name, enabled) VALUES (UUID_TO_BIN(?), ?, ?, true)",
                provinceId.toString(), provinceId.toString().replace("-", ""), "测试省分");
        jdbc.update("INSERT INTO organization_city (id, province_id, city_code, city_name, enabled) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, true)",
                cityId.toString(), provinceId.toString(), cityId.toString().replace("-", ""), "测试地市");
        addUser(cityUserId, "CITY_REPORTER", true);
        addUser(provinceUserId, "PROVINCE_REPORTER", false);
        addUser(interfaceUserId, "INTERFACE_REVIEWER", false);
    }

    UUID createProject() {
        createdProjectCount += 1;
        var projectName = createdProjectCount == 1 ? "原项目" : "原项目-" + createdProjectCount;
        return projectService.createProject(cityUserId, new CreateProjectCommand(
                provinceId, cityId, projectName, "客户", "P01", "客户需要系统升级",
                new BigDecimal("100.00"), provinceUserId, "客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("NETWORK", new BigDecimal("60.00"))),
                "已开展交流", "准备下一次沟通", null, true, "集成测试：独立业务项目"
        )).id();
    }

    void setSignedProject(UUID projectId, String contractNo) {
        jdbc.update("UPDATE project_project SET current_stage_code = 'LEGACY_SIGNED', contract_no = ?, signed_amount = 80.00, version_no = version_no + 1 WHERE id = UUID_TO_BIN(?)",
                contractNo, projectId.toString());
    }

    UUID createAvailableDocument(UUID projectId, String purpose) {
        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO document_object (
                    id, scope_type, scope_id, purpose_code, bucket_name, staging_object_key, object_key,
                    original_name, media_type, byte_size, sha256_hex, status, uploaded_by, created_at, completed_at
                ) VALUES (
                    UUID_TO_BIN(?), 'PROJECT', UUID_TO_BIN(?), ?, 'ndi-documents', ?, ?,
                    '材料.pdf', 'application/pdf', 3, ?, 'AVAILABLE', UUID_TO_BIN(?), NOW(6), NOW(6)
                )
                """, id.toString(), projectId.toString(), purpose,
                "staging/" + id, "objects/" + id, "0".repeat(64), cityUserId.toString());
        return id;
    }

    void addUser(UUID userId, String roleCode, boolean cityUser) {
        jdbc.update("INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled) VALUES (UUID_TO_BIN(?), ?, ?, UUID_TO_BIN(?), ?, true)",
                userId.toString(), userId.toString(), roleCode, provinceId.toString(),
                cityUser ? uuidBytes(cityId) : null);
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), ?)",
                userId.toString(), roleCode);
        if (roleCode.equals("INTERFACE_REVIEWER")) jdbc.update("INSERT INTO identity_reviewer_province (reviewer_id, province_id) VALUES (UUID_TO_BIN(?),UUID_TO_BIN(?))", userId.toString(), provinceId.toString());
    }

    void addUserInProvince(UUID userId, UUID userProvinceId, UUID userCityId, String roleCode) {
        jdbc.update("""
                INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled)
                VALUES (UUID_TO_BIN(?), ?, ?, UUID_TO_BIN(?), UUID_TO_BIN(?), true)
                """, userId.toString(), userId.toString(), roleCode,
                userProvinceId == null ? null : userProvinceId.toString(),
                userCityId == null ? null : userCityId.toString());
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), ?)",
                userId.toString(), roleCode);
        if (roleCode.equals("INTERFACE_REVIEWER") && userProvinceId != null) jdbc.update("INSERT INTO identity_reviewer_province (reviewer_id, province_id) VALUES (UUID_TO_BIN(?),UUID_TO_BIN(?))", userId.toString(), userProvinceId.toString());
    }

    byte[] uuidBytes(UUID value) {
        var buffer = java.nio.ByteBuffer.allocate(16);
        buffer.putLong(value.getMostSignificantBits());
        buffer.putLong(value.getLeastSignificantBits());
        return buffer.array();
    }
}
