package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.*;
import java.util.concurrent.*;
import jakarta.servlet.http.Cookie;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.NdiApplication;
import com.pluto.ndi.feedback.service.FeedbackService;
import com.pluto.ndi.feedback.dto.FeedbackModels.*;
import java.net.http.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.identity.dto.AccountImportRequest.Confirm;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.imports.ImportSourceStore;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.*;

@SpringBootTest(classes = NdiApplication.class, properties = {
        "ndi.auth.mode=SESSION", "ndi.auth.secure-cookie=false",
        "ndi.bootstrap.admin-login=admin-test", "ndi.bootstrap.admin-password=admin-test-password",
        "ndi.projects.inactivity.enabled=false", "ndi.approvals.reminders-enabled=false"
})
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
abstract class IdentityAdministrationScenarios extends ApplicationMySqlIT {

    @Autowired IdentityAdministrationService admin;
    @Autowired ApprovalPolicyService approvalPolicies;
    @Autowired IdentitySessionService sessions;
    @Autowired IdentityProfileService profiles;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired com.pluto.ndi.administration.service.ListColumnConfigurationService columnConfiguration;
    UUID administrator;
    UUID province;
    UUID city;
    String phone;
    final String password = "account-test-password";

    @BeforeEach void seed() {
        jdbc.update("UPDATE identity_user_account SET enabled=false WHERE login_name <> 'admin-test'");
        jdbc.update("UPDATE identity_user_account SET enabled=true WHERE login_name='admin-test'");
        administrator = UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM identity_user_account WHERE login_name='admin-test'", String.class));
        province = UUID.randomUUID(); city = UUID.randomUUID();
        phone = "138" + String.format("%08d", ThreadLocalRandom.current().nextInt(100000000));
        jdbc.update("INSERT INTO organization_province (id,province_code,province_name,enabled) VALUES (UUID_TO_BIN(?),?,'管理测试省',true)", province.toString(), province.toString().replace("-", ""));
        jdbc.update("INSERT INTO organization_city (id,province_id,city_code,city_name,enabled) VALUES (UUID_TO_BIN(?),UUID_TO_BIN(?),?,'管理测试市',true)", city.toString(), province.toString(), city.toString().replace("-", ""));
    }

    @Test void createsEditsSearchesAndAuditsWithoutLeakingCredentials() throws Exception {
        var created = admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        assertThat(created.passwordInitialized()).isTrue();
        assertThat(created.roleCodes()).containsExactly("CITY_REPORTER");
        var filtered = admin.list(administrator, phone, true, 0, 20);
        assertThat(filtered.getContent()).extracting(AdminAccountView::id).containsExactly(created.id());
        assertThat(admin.list(administrator, "%", null, 0, 20)).isEmpty();
        assertThat(sessions.login(phone, password).user().id()).isEqualTo(created.id());
        var updated = admin.update(administrator, created.id(), created.version(), new AdminAccountCommand(phone,
                " 修改后的负责人 ", " " + phone + "@EXAMPLE.TEST ", List.of("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER"), province, null));
        assertThat(updated.displayName()).isEqualTo("修改后的负责人");
        assertThat(updated.email()).isEqualTo(phone + "@example.test");
        assertThat(updated.roleCodes()).hasSize(2);
        assertThat(updated.version()).isGreaterThan(created.version());
        var cookie = loginCookie("admin-test", "admin-test-password");
        mvc.perform(get("/api/v1/admin/users").param("search", phone).cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(created.id().toString()))
                .andExpect(jsonPath("$.data.items[0].passwordHash").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type LIKE 'IDENTITY_ACCOUNT_%'", Integer.class, created.id().toString())).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT CAST(detail AS CHAR) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='IDENTITY_ACCOUNT_CREATED'", String.class, created.id().toString())).doesNotContain(password);
        var changes = json.readTree(jdbc.queryForObject("SELECT CAST(detail AS CHAR) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='IDENTITY_ACCOUNT_UPDATED'", String.class, created.id().toString()));
        assertThat(changes.path("before").path("cityId").asText()).isEqualTo(city.toString());
        assertThat(changes.path("after").path("cityId").isNull()).isTrue();
    }

    @Test void accountRegionFiltersShareTheSamePageAndCountPredicates() throws Exception {
        UUID otherCity = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city (id,province_id,city_code,city_name,enabled) VALUES (UUID_TO_BIN(?),UUID_TO_BIN(?),?,'管理另一市',true)",
                otherCity.toString(), province.toString(), otherCity.toString().replace("-", ""));
        var first = admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        admin.create(administrator, command("139" + phone.substring(3), "CITY_REPORTER", province, otherCity), password);
        var cookie = loginCookie("admin-test", "admin-test-password");
        String path = "/api/v1/admin/users";
        mvc.perform(get(path).cookie(cookie).param("provinceId", province.toString())
                        .param("role", "CITY_REPORTER").param("size", "1").param("page", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.totalPages").value(2))
                .andExpect(jsonPath("$.data.items[0].cityId").value(otherCity.toString()));
        mvc.perform(get(path).cookie(cookie).param("provinceId", province.toString())
                        .param("cityId", city.toString()).param("role", "CITY_REPORTER")
                        .param("enabled", "true").param("search", "测试负责人").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(first.id().toString()));
        assertThat(admin.list(administrator, phone, true, 0, 20, null, province, otherCity)).isEmpty();
        assertThat(admin.list(administrator, "", false, 0, 20, null, province, city)).isEmpty();
        var otherProvince = admin.configuration(administrator).provinces().stream()
                .filter(item -> !item.id().equals(province)).findFirst().orElseThrow().id();
        for (String invalid : List.of("bad-uuid", city.toString(), UUID.randomUUID().toString(), otherProvince.toString())) {
            mvc.perform(get(path).cookie(cookie).param("provinceId", invalid).param("cityId", city.toString()))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get(path).cookie(cookie).param("provinceId", province.toString()).param("cityId", "bad-uuid"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(path).cookie(cookie).param("cityId", city.toString())).andExpect(status().isBadRequest());
    }

    @Test void rejectsDuplicateNamesEmailsInvalidPhonesRolesAndCrossProvinceScope() {
        var first = admin.create(administrator, new AdminAccountCommand(phone, "测试", phone + "@example.test", List.of("CITY_REPORTER"), province, city), password);
        assertCode(() -> admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password), "IDENTITY_ACCOUNT_CONFLICT");
        assertCode(() -> admin.create(administrator, command("not-a-mobile", "SYSTEM_ADMIN", null, null), password), "IDENTITY_ACCOUNT_INVALID");
        assertCode(() -> admin.create(administrator, command("13912345678", "CITY_REPORTER", UUID.randomUUID(), city), password), "IDENTITY_ROLE_SCOPE_INVALID");
        assertCode(() -> admin.create(administrator, command("13912345678", "SYSTEM_ADMIN", province, null), password), "IDENTITY_ROLE_SCOPE_INVALID");
        assertCode(() -> admin.create(administrator, new AdminAccountCommand("13912345678", "测试", null,
                List.of("SYSTEM_ADMIN", "CITY_REPORTER"), province, city), password), "IDENTITY_ROLE_SCOPE_INVALID");
        var other = admin.create(administrator, command("13912345678", "GROUP_REVIEWER", null, null), password);
        assertCode(() -> admin.update(administrator, other.id(), other.version(), new AdminAccountCommand(other.loginName(), "不应保存", first.email(), List.of("GROUP_REVIEWER"), null, null)), "IDENTITY_ACCOUNT_CONFLICT");
        assertThat(admin.list(administrator, other.loginName(), null, 0, 20).getContent().getFirst().displayName()).isEqualTo("测试负责人");
    }

    @Test void rolePermissionConfigurationIsVersionedAndRestricted() throws Exception {
        admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var reader = loginCookie(phone, password);
        var manager = loginCookie("admin-test", "admin-test-password");
        String catalog = "/api/v1/admin/role-permissions";
        String role = catalog + "/CITY_REPORTER";
        mvc.perform(get(catalog).cookie(reader)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ROLE_PERMISSION_FORBIDDEN"));
        mvc.perform(get(catalog).cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roles.length()").value(10))
                .andExpect(jsonPath("$.data.records.SYSTEM_ADMIN.permissions").isArray());
        mvc.perform(get(catalog + "/DS_TECH").cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.permissions").value(org.hamcrest.Matchers.hasItems(
                        "capability.gewu_devices:view", "capability.gewu_devices:export")))
                .andExpect(jsonPath("$.data.permissions").value(org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.not(org.hamcrest.Matchers.isOneOf(
                                "capability.gewu_devices:edit", "capability.gewu_devices:import")))));
        mvc.perform(get(role).cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(1))
                .andExpect(jsonPath("$.data.permissions").value(org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.not(org.hamcrest.Matchers.isOneOf(
                                "capability.gewu_devices:delete", "capability.agent_reviews:delete")))));
        for (String invalid : List.of("opportunities:edit", "projects:edit", "admin:view")) {
            mvc.perform(csrf(put(role)).cookie(manager).contentType("application/json")
                            .content(json.writeValueAsString(Map.of("version", 1, "permissions", List.of(invalid)))))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(csrf(put(role)).cookie(manager).contentType("application/json")
                        .content("{\"version\":1,\"permissions\":[],\"admin\":true}"))
                .andExpect(status().isBadRequest());
        mvc.perform(csrf(put(role)).cookie(manager).contentType("application/json")
                        .content("{\"version\":1,\"permissions\":[]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.permissions").isEmpty());
        mvc.perform(csrf(post(role + "/reset")).cookie(manager).contentType("application/json")
                        .content("{\"version\":1}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROLE_PERMISSION_VERSION_CONFLICT"));
        mvc.perform(csrf(post(role + "/reset")).cookie(manager).contentType("application/json")
                        .content("{\"version\":2}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(3))
                .andExpect(jsonPath("$.data.permissions").value(org.hamcrest.Matchers.hasItem("opportunities:view")));
    }

    @Test void permissionSaveAndResetWithTheSameVersionHaveOneWinner() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");
        String role = "/api/v1/admin/role-permissions/GROUP_REVIEWER";
        var save = csrf(put(role)).cookie(manager).contentType("application/json")
                .content("{\"version\":1,\"permissions\":[\"opportunities:view\"]}");
        var reset = csrf(post(role + "/reset")).cookie(manager).contentType("application/json")
                .content("{\"version\":1}");
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var saveResult = executor.submit(() -> { start.await(); return mvc.perform(save).andReturn().getResponse().getStatus(); });
            var resetResult = executor.submit(() -> { start.await(); return mvc.perform(reset).andReturn().getResponse().getStatus(); });
            start.countDown();
            assertThat(List.of(saveResult.get(20, TimeUnit.SECONDS), resetResult.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        mvc.perform(get(role).cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(2));
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event
                WHERE resource_type = 'ROLE_PERMISSION_CONFIG' AND event_type IN ('SAVED', 'RESET')
                  AND JSON_UNQUOTE(detail->'$.roleCode') = 'GROUP_REVIEWER'
                """, Integer.class)).isEqualTo(1);
        mvc.perform(csrf(post(role + "/reset")).cookie(manager).contentType("application/json")
                        .content("{\"version\":2}")).andExpect(status().isOk());
    }

    @Test void failedAuditRollsBackPermissionVersionAndGrants() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");
        String role = "/api/v1/admin/role-permissions/GD_DPASS";
        var before = mvc.perform(get(role).cookie(manager)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        MYSQL.createAuditFailureTrigger("""
                CREATE DEFINER = 'ndi'@'%' TRIGGER reject_permission_audit BEFORE INSERT ON system_audit_event
                FOR EACH ROW
                BEGIN
                  IF NEW.resource_type = 'ROLE_PERMISSION_CONFIG' THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'test audit failure';
                  END IF;
                END
                """);
        try {
            mvc.perform(csrf(put(role)).cookie(manager).contentType("application/json")
                            .content("{\"version\":1,\"permissions\":[]}"))
                    .andExpect(status().is5xxServerError());
        } finally {
            jdbc.execute("DROP TRIGGER reject_permission_audit");
        }
        var after = mvc.perform(get(role).cookie(manager)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(after).path("data")).isEqualTo(json.readTree(before).path("data"));
    }

    @Test void defaultLedgerReadsAndImportEntrancesMatchExistingAuthorizationForEveryRole() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");
        String catalog = "/api/v1/admin/role-permissions";
        var response = mvc.perform(get(catalog).cookie(manager)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        var records = json.readTree(response).at("/data/records");
        var ledgers = Map.of(
                "opportunities", "/opportunities",
                "projects", "/formal-projects",
                "production", "/production/plans",
                "revenue", "/revenue/entries",
                "capability.gewu_devices", "/capability/gewu-devices",
                "capability.wangwu", "/capability/wangwu",
                "capability.agents_live", "/capability/agents-live",
                "capability.agents_development", "/capability/agents-development",
                "capability.agent_reviews", "/capability/agent-reviews");
        for (var role : com.pluto.ndi.identity.domain.AccountRole.values()) {
            Cookie session = manager;
            if (role != com.pluto.ndi.identity.domain.AccountRole.SYSTEM_ADMIN) {
                String login = "136" + String.format("%08d", ThreadLocalRandom.current().nextInt(100000000));
                UUID homeProvince = switch (role.scope()) {
                    case CITY, PROVINCE -> province;
                    default -> null;
                };
                var account = admin.create(administrator, command(login, role.name(), homeProvince,
                        role.scope() == com.pluto.ndi.identity.domain.AccountRole.Scope.CITY ? city : null), password);
                if (role.scope() == com.pluto.ndi.identity.domain.AccountRole.Scope.REVIEWER) {
                    admin.saveReviewerMappings(administrator, List.of(
                            new IdentityAdministrationService.ReviewerMappingCommand(
                                    account.id(), account.version(), List.of(province))));
                }
                session = loginCookie(login, password);
            }
            var keys = new HashSet<String>();
            records.path(role.name()).path("permissions").forEach(key -> keys.add(key.asText()));
            for (var ledger : ledgers.entrySet()) {
                var path = "/api/v1" + ledger.getValue();
                var imports = path + "/imports/task";
                assertRoleAccess(session, path, role.name(), keys.contains(ledger.getKey() + ":view"));
                if ("projects".equals(ledger.getKey())) {
                    assertRoleAccess(session, path + "/national-kpis", role.name(), keys.contains("projects:view"));
                    assertThat(keys.contains("projects:import")).isEqualTo(keys.contains("opportunities:import"));
                } else {
                    if ("opportunities".equals(ledger.getKey())) imports = "/api/v1/projects/imports/task";
                    assertRoleAccess(session, imports, role.name(), keys.contains(ledger.getKey() + ":import"));
                }
            }
            var expectedDeletes = new HashSet<String>();
            if ("SYSTEM_ADMIN".equals(role.name())) {
                ledgers.keySet().forEach(ledger -> expectedDeletes.add(ledger + ":delete"));
            }
            if (Set.of("SYSTEM_ADMIN", "GROUP_REVIEWER").contains(role.name())) {
                expectedDeletes.add("digital_mappings:delete");
                expectedDeletes.add("projects:delete");
                assertThat(keys).as(role.name()).contains("projects:create", "projects:edit", "projects:import");
            }
            assertThat(keys).as(role.name()).filteredOn(key -> key.endsWith(":delete"))
                    .containsExactlyInAnyOrderElementsOf(expectedDeletes);
        }
    }

    private void assertRoleAccess(Cookie session, String path, String role, boolean granted) throws Exception {
        assertThat(mvc.perform(get(path).cookie(session)).andReturn().getResponse().getStatus())
                .as("%s %s", role, path).isEqualTo(granted ? 200 : 403);
    }

    private String columnBody(List<String> fixed) throws Exception {
        var list = com.pluto.ndi.administration.domain.ListColumnCatalog.REVENUE;
        var before = columnConfiguration.read(administrator, list);
        var order = new java.util.ArrayList<>(fixed);
        before.defaultOrder().stream().filter(id -> !fixed.contains(id)).forEach(order::add);
        return json.writeValueAsString(Map.of("fixedFields", fixed, "defaultOrder", order,
                "sortableFields", List.of(), "version", before.version()));
    }

    @Test void fixedListColumnsAreOrderedAuditedAndRestrictedToAdministrators() throws Exception {
        admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var reader = loginCookie(phone, password);
        var manager = loginCookie("admin-test", "admin-test-password");
        String manage = "/api/v1/admin/list-columns";
        String list = "/api/v1/list-columns/REVENUE";
        mvc.perform(get(manage).cookie(reader)).andExpect(status().isForbidden());
        mvc.perform(get(manage).cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lists.length()").value(10));
        mvc.perform(get(list)).andExpect(status().isUnauthorized());
        var revenue = com.pluto.ndi.administration.domain.ListColumnCatalog.REVENUE;
        var beforeDenial = columnConfiguration.read(administrator, revenue);
        mvc.perform(csrf(put(manage + "/REVENUE")).cookie(reader).contentType("application/json")
                .content("{\"fixedFields\":[\"fee-month\"]}")).andExpect(status().isForbidden());
        mvc.perform(csrf(put(manage + "/REVENUE")).cookie(reader).contentType("application/json")
                .content(columnBody(List.of("fee-month")))).andExpect(status().isForbidden());
        assertThat(columnConfiguration.read(administrator, revenue)).isEqualTo(beforeDenial);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE event_type='LIST_CONFIGURATION_UPDATED'
                    AND JSON_VALUE(detail,'$.listId')='REVENUE'
                """, Integer.class)).isZero();
        for (String identity : List.of("NOT_A_LIST", "REVENUE")) {
            mvc.perform(csrf(put(manage + "/" + identity)).cookie(manager).contentType("application/json")
                    .content("{\"fixedFields\":[\"details\"]}")).andExpect(status().isBadRequest());
        }
        mvc.perform(csrf(put(manage + "/REVENUE")).cookie(manager).contentType("application/json")
                .content("{\"fixedFields\":[\"fee-month\",\"fee-month\"]}")).andExpect(status().isBadRequest());
        mvc.perform(csrf(put(manage + "/REVENUE")).cookie(manager).contentType("application/json")
                .content(columnBody(List.of("fee-month", "source-project")))).andExpect(status().isOk());
        mvc.perform(get(list).cookie(reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fixedFields[0]").value("fee-month"))
                .andExpect(jsonPath("$.data.fixedFields[1]").value("source-project"))
                .andExpect(jsonPath("$.data.fields").doesNotExist());
        mvc.perform(get("/api/v1/list-columns/PROJECTS").cookie(reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fixedFields.length()").value(0));
        mvc.perform(csrf(put(manage + "/REVENUE")).cookie(manager).contentType("application/json")
                .content(columnBody(List.of("source-project", "fee-month")))).andExpect(status().isOk());
        mvc.perform(get(list).cookie(reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fixedFields[0]").value("source-project"));
        jdbc.update("UPDATE list_column_configuration SET fixed_fields=JSON_ARRAY('source-project','old-field','fee-month') WHERE list_id='REVENUE'");
        mvc.perform(get(list).cookie(reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fixedFields.length()").value(2));
        mvc.perform(csrf(put(manage + "/REVENUE")).cookie(manager).contentType("application/json")
                .content(columnBody(List.of()))).andExpect(status().isOk());
        mvc.perform(get(list).cookie(reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fixedFields.length()").value(0));
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE event_type='LIST_CONFIGURATION_UPDATED'
                    AND actor_id=UUID_TO_BIN(?) AND JSON_VALUE(detail,'$.listId')='REVENUE'
                """, Integer.class, administrator.toString())).isEqualTo(3);
    }

    @Test void formalAndBenchmarkListColumnsEnforceHiddenLocksVersionAndReset() throws Exception {
        admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var reader = loginCookie(phone, password);
        var manager = loginCookie("admin-test", "admin-test-password");
        String manage = "/api/v1/admin/list-columns";

        var formal = com.pluto.ndi.administration.domain.ListColumnCatalog.FORMAL_PROJECTS;
        var initial = columnConfiguration.read(administrator, formal);
        assertThat(initial.lockedFields()).containsExactly("unifiedName");
        assertThat(initial.hiddenFields()).isEmpty();

        mvc.perform(get("/api/v1/list-columns/FORMAL_PROJECTS").cookie(reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lockedFields[0]").value("unifiedName"));
        mvc.perform(get("/api/v1/list-columns/BENCHMARKS").cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lockedFields[0]").value("name"));

        // 锁定主键不可隐藏
        mvc.perform(csrf(put(manage + "/FORMAL_PROJECTS")).cookie(manager).contentType("application/json")
                        .content(json.writeValueAsString(Map.of(
                                "fixedFields", List.of("unifiedName"),
                                "defaultOrder", initial.defaultOrder(),
                                "sortableFields", List.of(),
                                "hiddenFields", List.of("unifiedName"),
                                "version", initial.version()))))
                .andExpect(status().isBadRequest());

        // 固定列与隐藏列不可重叠
        mvc.perform(csrf(put(manage + "/FORMAL_PROJECTS")).cookie(manager).contentType("application/json")
                        .content(json.writeValueAsString(Map.of(
                                "fixedFields", List.of("unifiedName", "contractNo"),
                                "defaultOrder", initial.defaultOrder(),
                                "sortableFields", List.of(),
                                "hiddenFields", List.of("contractNo"),
                                "version", initial.version()))))
                .andExpect(status().isBadRequest());

        // 合法保存 hiddenFields 与顺序并递增 version
        mvc.perform(csrf(put(manage + "/FORMAL_PROJECTS")).cookie(manager).contentType("application/json")
                        .content(json.writeValueAsString(Map.of(
                                "fixedFields", List.of("unifiedName"),
                                "defaultOrder", initial.defaultOrder(),
                                "sortableFields", List.of(),
                                "hiddenFields", List.of("contractNo", "sourceOrg"),
                                "version", initial.version()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hiddenFields[0]").value("contractNo"))
                .andExpect(jsonPath("$.data.hiddenFields[1]").value("sourceOrg"))
                .andExpect(jsonPath("$.data.version").value(initial.version() + 1));

        // 过期版本号乐观锁冲突
        mvc.perform(csrf(put(manage + "/FORMAL_PROJECTS")).cookie(manager).contentType("application/json")
                        .content(json.writeValueAsString(Map.of(
                                "fixedFields", List.of("unifiedName"),
                                "defaultOrder", initial.defaultOrder(),
                                "sortableFields", List.of(),
                                "hiddenFields", List.of(),
                                "version", initial.version()))))
                .andExpect(status().isConflict());

        // 非管理员禁止重置默认
        mvc.perform(csrf(post(manage + "/FORMAL_PROJECTS/reset-default")).cookie(reader))
                .andExpect(status().isForbidden());

        // 管理员重置默认并递增版本号、写审计
        mvc.perform(csrf(post(manage + "/FORMAL_PROJECTS/reset-default")).cookie(manager).contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", initial.version()))))
                .andExpect(status().isConflict());
        mvc.perform(csrf(post(manage + "/FORMAL_PROJECTS/reset-default")).cookie(manager).contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", initial.version() + 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fixedFields.length()").value(0))
                .andExpect(jsonPath("$.data.hiddenFields.length()").value(0))
                .andExpect(jsonPath("$.data.version").value(initial.version() + 2));

        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE event_type='LIST_CONFIGURATION_RESET'
                    AND actor_id=UUID_TO_BIN(?) AND JSON_VALUE(detail,'$.listId')='FORMAL_PROJECTS'
                """, Integer.class, administrator.toString())).isEqualTo(1);
    }

    @Test void requiresCurrentVersionAndDoesNotOverwriteConcurrentPersonalEdits() {
        var user = admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        profiles.update(user.id(), "本人已更新", null);
        assertCode(() -> admin.update(administrator, user.id(), user.version(), command(phone, "PROVINCE_REPORTER", province, null)), "IDENTITY_VERSION_CONFLICT");
        assertCode(() -> admin.resetPassword(administrator, user.id(), user.version(), "changed-password"), "IDENTITY_VERSION_CONFLICT");
        assertThat(profiles.current(user.id()).displayName()).isEqualTo("本人已更新");
    }

    @Test void revokesSessionsWhenDisabledResetOrScopeChangedAndNeverResurrectsOldSessions() {
        var user = admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var first = sessions.login(phone, password).token();
        var disabled = admin.setEnabled(administrator, user.id(), user.version(), false);
        assertThat(sessions.resolveActor(first)).isEmpty();
        var enabled = admin.setEnabled(administrator, user.id(), disabled.version(), true);
        assertThat(sessions.resolveActor(first)).isEmpty();
        var second = sessions.login(phone, password).token();
        var reset = admin.resetPassword(administrator, user.id(), enabled.version(), "new-account-password");
        assertThat(sessions.resolveActor(second)).isEmpty();
        assertCode(() -> sessions.login(phone, password), "IDENTITY_INVALID_CREDENTIALS");
        var third = sessions.login(phone, "new-account-password").token();
        admin.update(administrator, user.id(), reset.version(), command(phone, "PROVINCE_REPORTER", province, null));
        assertThat(sessions.resolveActor(third)).isEmpty();
    }

    @Test void refusesAllNonAdministratorEndpointsAndRequiresCsrfAndVersion() throws Exception {
        var user = admin.create(administrator, command(phone, "GROUP_REVIEWER", null, null), password);
        var cookie = loginCookie(phone, password);
        mvc.perform(get("/api/v1/admin/users").cookie(cookie)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/configuration").cookie(cookie)).andExpect(status().isForbidden());
        mvc.perform(csrf(post("/api/v1/admin/cities")).cookie(cookie).contentType("application/json")
                .content(json.writeValueAsString(Map.of("provinceId", province, "name", "越权地市")))).andExpect(status().isForbidden());
        mvc.perform(csrf(post("/api/v1/admin/users")).cookie(cookie).contentType("application/json")
                .content(json.writeValueAsString(Map.of("account", command("13988888888", "SYSTEM_ADMIN", null, null), "password", password)))).andExpect(status().isForbidden());
        mvc.perform(csrf(patch("/api/v1/admin/users/" + user.id() + "/enabled")).cookie(cookie).contentType("application/json")
                .content(json.writeValueAsString(Map.of("version", user.version(), "enabled", false)))).andExpect(status().isForbidden());
        mvc.perform(csrf(post("/api/v1/admin/users/" + user.id() + "/reset-password")).cookie(cookie).contentType("application/json")
                .content(json.writeValueAsString(Map.of("version", user.version(), "newPassword", password)))).andExpect(status().isForbidden());
        var adminCookie = loginCookie("admin-test", "admin-test-password");
        mvc.perform(patch("/api/v1/admin/users/" + user.id() + "/enabled").cookie(adminCookie).contentType("application/json")
                .content("{\"enabled\":false}")).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
        mvc.perform(csrf(patch("/api/v1/admin/users/" + user.id() + "/enabled")).cookie(adminCookie).contentType("application/json")
                .content("{\"enabled\":false}")).andExpect(status().isBadRequest());
    }

    @Test void protectsSelfAndLastUsableAdministrator() {
        var self = admin.list(administrator, "admin-test", null, 0, 20).getContent().getFirst();
        assertCode(() -> admin.setEnabled(administrator, administrator, self.version(), false), "IDENTITY_SELF_ADMIN_PROTECTED");
        assertCode(() -> admin.update(administrator, administrator, self.version(), command("13966666666", "GROUP_REVIEWER", null, null)), "IDENTITY_SELF_ADMIN_PROTECTED");
        UUID passwordless = UUID.randomUUID();
        jdbc.update("INSERT INTO identity_user_account (id,login_name,display_name,enabled) VALUES (UUID_TO_BIN(?),?,'未开通管理员',true)", passwordless.toString(), "legacy-" + passwordless);
        jdbc.update("INSERT INTO identity_user_role (user_id,role_code) VALUES (UUID_TO_BIN(?),'SYSTEM_ADMIN')", passwordless.toString());
        assertCode(() -> admin.setEnabled(passwordless, administrator, self.version(), false), "IDENTITY_LAST_ADMIN_PROTECTED");
        assertThat(sessions.login("admin-test", "admin-test-password").user().id()).isEqualTo(administrator);
    }

    @Test void concurrentAdministratorsCannotDisableEachOtherAfterLosingTheirOwnPrivilege() throws Exception {
        var first = admin.create(administrator, command("13911111111", "SYSTEM_ADMIN", null, null), password);
        var second = admin.create(administrator, command("13922222222", "SYSTEM_ADMIN", null, null), password);
        jdbc.update("UPDATE identity_user_account SET enabled=false WHERE id=UUID_TO_BIN(?)", administrator.toString());
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var a = executor.submit(() -> outcome(start, first, second));
            var b = executor.submit(() -> outcome(start, second, first));
            start.countDown();
            assertThat(List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS))).containsExactlyInAnyOrder("OK", "IDENTITY_ADMIN_REQUIRED");
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM identity_user_account u JOIN identity_user_role r ON u.id=r.user_id WHERE u.enabled=true AND u.password_hash IS NOT NULL AND r.role_code='SYSTEM_ADMIN'", Integer.class)).isEqualTo(1);
    }

    @Test void createsCityWithParentScopeAndSerializesConcurrentDuplicateNames() throws Exception {
        String name = "新增测试市-" + phone;
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            Callable<String> create = () -> { start.await(); try { admin.createCity(administrator, province, name); return "OK"; }
                catch (BusinessException exception) { return exception.errorCode().code(); } };
            var a = executor.submit(create); var b = executor.submit(create); start.countDown();
            assertThat(List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS))).containsOnly("ORGANIZATION_CATALOG_READ_ONLY");
        }
        assertThat(admin.configuration(administrator).cities()).noneMatch(item -> item.name().equals(name));
        assertCode(() -> admin.createCity(administrator, UUID.randomUUID(), "无效市"), "ORGANIZATION_CATALOG_READ_ONLY");
    }

    @Test void approvalPolicyMigrationAndAdminApiWorkEndToEnd() throws Exception {
        var enabledApprover = admin.create(administrator, command(phone, "GROUP_REVIEWER", null, null), password);
        String disabledPhone = "137" + String.format("%08d", ThreadLocalRandom.current().nextInt(100000000));
        var disabledApprover = admin.create(administrator, command(disabledPhone, "PROVINCE_REPORTER", province, null), password);
        admin.setEnabled(administrator, disabledApprover.id(), disabledApprover.version(), false);

        var nonAdminCookie = loginCookie(phone, password);
        var adminCookie = loginCookie("admin-test", "admin-test-password");

        // 1. V94 deprecated keys cleaned from grant & default tables and rejected by role-permissions API
        Integer deprecatedGrantCount = jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_role_permission_grant
                WHERE permission_key LIKE 'approval.%' OR permission_key = 'revenue:direct_recognize'
                """, Integer.class);
        Integer deprecatedDefaultCount = jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_role_permission_default
                WHERE permission_key LIKE 'approval.%' OR permission_key = 'revenue:direct_recognize'
                """, Integer.class);
        assertThat(deprecatedGrantCount).isZero();
        assertThat(deprecatedDefaultCount).isZero();

        for (String deprecatedKey : List.of("approval.project_stage:approve", "revenue:direct_recognize")) {
            long roleVersion = json.readTree(mvc.perform(get("/api/v1/admin/role-permissions/GROUP_REVIEWER").cookie(adminCookie))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data").path("version").asLong();
            mvc.perform(csrf(put("/api/v1/admin/role-permissions/GROUP_REVIEWER")).cookie(adminCookie)
                            .contentType("application/json")
                            .content(json.writeValueAsString(Map.of("version", roleVersion, "permissions", List.of("revenue:view", deprecatedKey)))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("ROLE_PERMISSION_INVALID_KEY"));
        }

        // 2. Non-admin forbidden
        mvc.perform(get("/api/v1/admin/approval-policies").cookie(nonAdminCookie))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("APPROVAL_POLICY_FORBIDDEN"));

        // 3. Admin GET returns 10 roles, 60 rules, lossless defaults
        String snapshotJson = mvc.perform(get("/api/v1/admin/approval-policies").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roles.length()").value(10))
                .andExpect(jsonPath("$.data.rules.length()").value(60))
                .andReturn().getResponse().getContentAsString();
        var data = json.readTree(snapshotJson).path("data");
        long version = data.path("version").asLong();
        var rulesNode = data.path("rules");

        boolean formalGroupExempt = false;
        boolean revenueGroupExempt = false;
        for (var rule : rulesNode) {
            if ("SYSTEM_ADMIN".equals(rule.path("initiatorRoleCode").asText())) {
                assertThat(rule.path("mode").asText()).isEqualTo("EXEMPT");
            }
            if ("FORMAL_PROJECT".equals(rule.path("operationType").asText())
                    && "GROUP_REVIEWER".equals(rule.path("initiatorRoleCode").asText())) {
                formalGroupExempt = "EXEMPT".equals(rule.path("mode").asText());
            }
            if ("REVENUE_RECOGNITION".equals(rule.path("operationType").asText())
                    && "GROUP_REVIEWER".equals(rule.path("initiatorRoleCode").asText())) {
                revenueGroupExempt = "EXEMPT".equals(rule.path("mode").asText());
            }
        }
        assertThat(formalGroupExempt).isTrue();
        assertThat(revenueGroupExempt).isTrue();

        // 4. Reject disabled account with 400 APPROVAL_POLICY_ACCOUNT_DISABLED
        List<Map<String, Object>> withDisabled = json.convertValue(rulesNode, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        for (var r : withDisabled) {
            if ("AGENT_REVIEW".equals(r.get("operationType")) && "PROVINCE_REPORTER".equals(r.get("initiatorRoleCode"))) {
                r.put("mode", "REQUIRED");
                r.put("targetType", "ACCOUNT");
                r.put("targetRoleCodes", List.of());
                r.put("targetAccountIds", List.of(disabledApprover.id().toString()));
            }
        }
        mvc.perform(csrf(put("/api/v1/admin/approval-policies")).cookie(adminCookie)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version, "rules", withDisabled))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("APPROVAL_POLICY_ACCOUNT_DISABLED"));

        // 5. Reject stale version with 409 VERSION_CONFLICT
        List<Map<String, Object>> validUpdate = json.convertValue(rulesNode, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        for (var r : validUpdate) {
            if ("AGENT_REVIEW".equals(r.get("operationType")) && "PROVINCE_REPORTER".equals(r.get("initiatorRoleCode"))) {
                r.put("mode", "REQUIRED");
                r.put("targetType", "ACCOUNT");
                r.put("targetRoleCodes", List.of());
                r.put("targetAccountIds", List.of(enabledApprover.id().toString()));
            }
        }
        mvc.perform(csrf(put("/api/v1/admin/approval-policies")).cookie(adminCookie)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version + 99, "rules", validUpdate))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));

        // 6. Save succeeds, increments version, writes system_audit_event, and takes effect immediately
        int auditBefore = jdbc.queryForObject(
                "SELECT COUNT(*) FROM system_audit_event WHERE resource_type = 'APPROVAL_POLICY_CONFIG'", Integer.class);
        mvc.perform(csrf(put("/api/v1/admin/approval-policies")).cookie(adminCookie)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version, "rules", validUpdate))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(version + 1));

        int auditAfter = jdbc.queryForObject(
                "SELECT COUNT(*) FROM system_audit_event WHERE resource_type = 'APPROVAL_POLICY_CONFIG'", Integer.class);
        assertThat(auditAfter).isEqualTo(auditBefore + 1);

        var snapshot = approvalPolicies.resolvePolicySnapshot(
                admin.create(administrator, command("136" + String.format("%08d", ThreadLocalRandom.current().nextInt(100000000)), "PROVINCE_REPORTER", province, null), password).id(),
                com.pluto.ndi.identity.dto.ApprovalOperationType.AGENT_REVIEW);
        assertThat(snapshot.targetType()).isEqualTo(com.pluto.ndi.identity.dto.ApproverTargetType.ACCOUNT);
        assertThat(snapshot.accountIds()).containsExactly(enabledApprover.id());
        assertThat(approvalPolicies.canApprove(
                enabledApprover.id(), com.pluto.ndi.identity.dto.ApprovalOperationType.AGENT_REVIEW,
                snapshot, province, null, administrator)).isTrue();
    }

    @Test void importTemplateConfigurationEnforcesPermissionsLocksAuditAndExcelExport() throws Exception {
        admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var reporter = loginCookie(phone, password);
        var manager = loginCookie("admin-test", "admin-test-password");

        // 1. 非管理员无法访问后台模板配置接口
        mvc.perform(get("/api/v1/admin/import-templates").cookie(reporter)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/import-templates/FORMAL_PROJECTS").cookie(reporter)).andExpect(status().isForbidden());

        // 2. 管理员读取全部 11 套模板配置
        var listResp = mvc.perform(get("/api/v1/admin/import-templates").cookie(manager))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(11))
                .andReturn();
        assertThat(listResp.getResponse().getContentAsString()).contains("FORMAL_PROJECTS", "AGENT_REVIEWS", "GEWU_DEVICES").doesNotContain("GEWU_DEPLOYMENTS");

        // 3. 普通用户按导入权读取生效模板：历史快照仅管理员可读返回 403，有权限的正式项目可读返回 200
        mvc.perform(get("/api/v1/import-templates/HISTORICAL_SNAPSHOTS").cookie(reporter)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/import-templates/HISTORICAL_SNAPSHOTS").cookie(manager)).andExpect(status().isOk());

        // 4. 读取正式项目模板配置，校验锁定必填不可隐藏、409 乐观锁及合法保存写审计
        var getResp = mvc.perform(get("/api/v1/admin/import-templates/FORMAL_PROJECTS").cookie(manager))
                .andExpect(status().isOk())
                .andReturn();
        var data = json.readTree(getResp.getResponse().getContentAsString()).path("data");
        long version = data.path("version").asLong();
        var fields = new java.util.ArrayList<Map<String, Object>>();
        for (var node : data.path("fields")) {
            fields.add(new java.util.LinkedHashMap<>(Map.of(
                    "fieldKey", node.path("fieldKey").asText(),
                    "enabled", node.path("enabled").asBoolean(),
                    "customNote", node.path("customNote").asText())));
        }

        // 隐藏锁定必填列返回 400
        var hideLocked = new java.util.ArrayList<>(fields);
        hideLocked.set(0, Map.of("fieldKey", "统一项目名称", "enabled", false, "customNote", "不可隐藏"));
        mvc.perform(csrf(put("/api/v1/admin/import-templates/FORMAL_PROJECTS")).cookie(manager)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version, "fields", hideLocked))))
                .andExpect(status().isBadRequest());

        // 过期版本返回 409
        mvc.perform(csrf(put("/api/v1/admin/import-templates/FORMAL_PROJECTS")).cookie(manager)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version + 99, "fields", fields))))
                .andExpect(status().isConflict());

        // 合法修改：隐藏选填列“合同名称”并写入自定义备注
        var updatedFields = new java.util.ArrayList<Map<String, Object>>();
        for (var item : fields) {
            if ("合同名称".equals(item.get("fieldKey"))) {
                updatedFields.add(Map.of("fieldKey", "合同名称", "enabled", false, "customNote", "已隐藏"));
            } else if ("统一项目名称".equals(item.get("fieldKey"))) {
                updatedFields.add(Map.of("fieldKey", "统一项目名称", "enabled", true, "customNote", "自定义项目名称说明"));
            } else {
                updatedFields.add(item);
            }
        }
        int auditBefore = jdbc.queryForObject(
                "SELECT COUNT(*) FROM system_audit_event WHERE resource_type = 'IMPORT_TEMPLATE_CONFIGURATION'", Integer.class);
        mvc.perform(csrf(put("/api/v1/admin/import-templates/FORMAL_PROJECTS")).cookie(manager)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version, "fields", updatedFields))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(version + 1));

        // 5. 下载正式项目 Excel 模板，验证隐藏列不出现、自定义备注落第 2 行、三色表头与色标图例生效
        byte[] xlsx = mvc.perform(get("/api/v1/formal-projects/imports/template").cookie(manager))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(xlsx))) {
            var sheet = book.getSheet("正式项目");
            assertThat((int) sheet.getRow(0).getLastCellNum()).isEqualTo(fields.size() - 1);
            assertThat(sheet.getRow(1).getCell(0).getStringCellValue()).isEqualTo("【填写说明】自定义项目名称说明");
            assertThat(sheet.getRow(0).getCell(0).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("FFF1F0");
            assertThat(book.getSheet("填写说明")).isNotNull();
        }

        // 6. 一键恢复默认并验证审计记录增长 2 条
        mvc.perform(csrf(post("/api/v1/admin/import-templates/FORMAL_PROJECTS/reset-default")).cookie(manager)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("version", version + 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(version + 2));

        int auditAfter = jdbc.queryForObject(
                "SELECT COUNT(*) FROM system_audit_event WHERE resource_type = 'IMPORT_TEMPLATE_CONFIGURATION'", Integer.class);
        assertThat(auditAfter).isEqualTo(auditBefore + 2);
    }

    @Autowired RolePermissionConfigurationService exportPermissions;

    @Test void nineExportRoutesRespectFormatHeadersAndViewOnlySessions() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");
        var routes = Map.of(
                "/formal-projects/export", "客户名称,统一项目名称",
                "/production/plans/export.csv", "客户名称,项目名称",
                "/revenue/entries/export.csv", "办理状态,费用账期",
                "/capability/gewu-devices/export", "更新时间,项目名称",
                "/capability/gewu-devices/export.csv", "所属省分,项目名称",
                "/capability/wangwu/export.csv", "更新时间,具体名称",
                "/capability/agents-live/export.csv", "省分,智能体名称",
                "/capability/agents-development/export.csv", "状态,智能体名称",
                "/capability/agent-reviews/export.csv", "评审材料是否提交,智能体应用项目名称");
        var role = exportPermissions.get(administrator, "CITY_REPORTER");
        var views = com.pluto.ndi.identity.domain.RolePermissionKey.configurableKeys().stream()
                .filter(key -> key.endsWith(":view")).toList();
        var saved = exportPermissions.replace(administrator, role.roleCode(),
                new com.pluto.ndi.identity.dto.RolePermissionChange.Replace(role.version(), views));
        try {
            admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
            var viewer = loginCookie(phone, password);
            for (var entry : routes.entrySet()) {
                var path = "/api/v1" + entry.getKey();
                mvc.perform(get(path).cookie(viewer)).andExpect(status().isForbidden());
                mvc.perform(get(path).cookie(manager).param("format", "csv", "xlsx")).andExpect(status().isBadRequest());
                mvc.perform(get(path).cookie(manager).param("format", "xls")).andExpect(status().isBadRequest());
                for (var requested : List.of("default", "csv", "xlsx")) {
                    var request = get(path).cookie(manager).param("selectedFields", entry.getValue());
                    if (!requested.equals("default")) request.param("format", requested);
                    var format = requested.equals("default") ? (path.endsWith(".csv") ? "csv" : "xlsx") : requested;
                    var file = mvc.perform(request).andExpect(status().isOk())
                            .andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse();
                    assertThat(file.getHeader("Content-Disposition")).startsWith("attachment;").endsWith("." + format);
                    var labels = entry.getValue().split(",");
                    if ("csv".equals(format)) {
                        assertThat(file.getContentType()).isEqualTo("text/csv;charset=UTF-8");
                        assertThat(file.getContentAsString(java.nio.charset.StandardCharsets.UTF_8))
                                .startsWith("\uFEFF\"" + labels[0] + "\",\"" + labels[1] + "\"\r\n");
                    } else {
                        assertThat(file.getContentType()).isEqualTo("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                        try (var book = new XSSFWorkbook(new java.io.ByteArrayInputStream(file.getContentAsByteArray()))) {
                            var header = book.getSheetAt(0).getRow(0);
                            assertThat(header.getLastCellNum()).isEqualTo((short) 2);
                            assertThat(header.getCell(0).getStringCellValue()).isEqualTo(labels[0]);
                            assertThat(header.getCell(1).getStringCellValue()).isEqualTo(labels[1]);
                        }
                    }
                }
            }
            for (var path : List.of("/api/v1/projects/exports", "/api/v1/opportunities/exports")) {
                mvc.perform(csrf(post(path)).cookie(viewer).contentType("application/json").content("{}"))
                        .andExpect(status().isForbidden());
            }
        } finally {
            exportPermissions.replace(administrator, role.roleCode(),
                    new com.pluto.ndi.identity.dto.RolePermissionChange.Replace(saved.version(), role.permissions()));
        }
    }

    @Test void exportColumnSelectionEnforcesWhitelistOrderHiddenFieldsAndScope() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");

        // 1. 排产 CSV：默认导出向后兼容；传 fields / selectedFields 按序裁剪；非法字段 400 ProblemDetail
        String prodDefault = mvc.perform(get("/api/v1/production/plans/export.csv").cookie(manager))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(prodDefault.lines().findFirst().orElse("")).contains("\"项目名称\"", "\"备注\"", "\"三化类别\"");

        String prodCustom = mvc.perform(get("/api/v1/production/plans/export.csv")
                        .param("selectedFields", "customer,location,project")
                        .cookie(manager))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(prodCustom.lines().findFirst().orElse(""))
                .isEqualTo("\uFEFF\"客户名称\",\"省分\",\"地市\",\"项目名称\"");

        mvc.perform(get("/api/v1/production/plans/export.csv").param("fields", "project,nonexistent").cookie(manager))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // 管理员全局隐藏 PRODUCTION 的 remark 列后，显式导出 remark 或 备注 均返回 400，默认导出自动剔除 备注
        var prodConfig = columnConfiguration.read(administrator, com.pluto.ndi.administration.domain.ListColumnCatalog.PRODUCTION);
        mvc.perform(csrf(put("/api/v1/admin/list-columns/PRODUCTION")).cookie(manager)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of(
                                "fixedFields", prodConfig.fixedFields(),
                                "defaultOrder", prodConfig.defaultOrder(),
                                "sortableFields", prodConfig.sortableFields(),
                                "hiddenFields", List.of("remark"),
                                "version", prodConfig.version()))))
                .andExpect(status().isOk());
        try {
            mvc.perform(get("/api/v1/production/plans/export.csv").param("fields", "project,remark").cookie(manager))
                    .andExpect(status().isBadRequest());
            mvc.perform(get("/api/v1/production/plans/export.csv").param("fields", "项目名称,备注").cookie(manager))
                    .andExpect(status().isBadRequest());
            String prodWithoutHidden = mvc.perform(get("/api/v1/production/plans/export.csv").cookie(manager))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            assertThat(prodWithoutHidden.lines().findFirst().orElse("")).doesNotContain("\"备注\"");
        } finally {
            mvc.perform(csrf(post("/api/v1/admin/list-columns/PRODUCTION/reset-default")).cookie(manager)
                            .contentType("application/json").content("{}"))
                    .andExpect(status().isOk());
        }

        // 2. 计收与 6 个能力台账 CSV 均支持 fields 按序裁剪与非法字段 400
        String revCustom = mvc.perform(get("/api/v1/revenue/entries/export.csv")
                        .param("fields", "state,fee-month,source-project").cookie(manager))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(revCustom.lines().findFirst().orElse(""))
                .isEqualTo("\uFEFF\"办理状态\",\"费用账期\",\"项目名称\"");

        for (var entry : Map.of(
                "/api/v1/capability/gewu-devices/export.csv", "所属省分,项目名称",
                "/api/v1/capability/wangwu/export.csv", "updated-at,具体名称",
                "/api/v1/capability/agents-live/export.csv", "省分,智能体名称",
                "/api/v1/capability/agents-development/export.csv", "状态,智能体名称",
                "/api/v1/capability/agent-reviews/export.csv", "评审材料是否提交,智能体应用项目名称").entrySet()) {
            mvc.perform(get(entry.getKey()).param("fields", entry.getValue()).cookie(manager))
                    .andExpect(status().isOk());
            mvc.perform(get(entry.getKey()).param("fields", "invalid_col").cookie(manager))
                    .andExpect(status().isBadRequest());
        }

        // 3. 正式项目 XLSX：按序裁剪、隐藏列拦截与默认向后兼容
        byte[] formalCustom = mvc.perform(get("/api/v1/formal-projects/export")
                        .param("fields", "customerName,provinceCity,unifiedName").cookie(manager))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(formalCustom))) {
            var header = book.getSheetAt(0).getRow(0);
            assertThat((int) header.getLastCellNum()).isEqualTo(4);
            assertThat(header.getCell(0).getStringCellValue()).isEqualTo("客户名称");
            assertThat(header.getCell(1).getStringCellValue()).isEqualTo("签约计收归属省分");
            assertThat(header.getCell(2).getStringCellValue()).isEqualTo("归属地市");
            assertThat(header.getCell(3).getStringCellValue()).isEqualTo("统一项目名称");
        }
        mvc.perform(get("/api/v1/formal-projects/export").param("fields", "unifiedName,badField").cookie(manager))
                .andExpect(status().isBadRequest());

        // 4. 商机异步导出：全局隐藏列拦截 + fields 接口过滤
        var projConfig = columnConfiguration.read(administrator, com.pluto.ndi.administration.domain.ListColumnCatalog.PROJECTS);
        mvc.perform(csrf(put("/api/v1/admin/list-columns/PROJECTS")).cookie(manager)
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of(
                                "fixedFields", projConfig.fixedFields(),
                                "defaultOrder", projConfig.defaultOrder(),
                                "sortableFields", projConfig.sortableFields(),
                                "hiddenFields", List.of("co-creation-benchmark"),
                                "version", projConfig.version()))))
                .andExpect(status().isOk());
        try {
            mvc.perform(get("/api/v1/projects/exports/fields").cookie(manager))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[?(@.code=='coCreationBenchmark')]").isEmpty());
            mvc.perform(csrf(post("/api/v1/opportunities/exports")).cookie(manager)
                            .contentType("application/json")
                            .content("{\"selectedFields\":[\"projectName\",\"coCreationBenchmark\"]}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
        } finally {
            mvc.perform(csrf(post("/api/v1/admin/list-columns/PROJECTS/reset-default")).cookie(manager)
                            .contentType("application/json").content("{}"))
                    .andExpect(status().isOk());
        }
    }

    private String outcome(CountDownLatch start, AdminAccountView actor, AdminAccountView target) throws Exception {
        start.await();
        try { admin.setEnabled(actor.id(), target.id(), target.version(), false); return "OK"; }
        catch (BusinessException exception) { return exception.errorCode().code(); }
    }
    private AdminAccountCommand command(String login, String role, UUID provinceId, UUID cityId) {
        return new AdminAccountCommand(login, "测试负责人", null, List.of(role), provinceId, cityId);
    }
    private void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, String code) {
        var thrown = catchThrowable(action);
        assertThat(thrown).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) thrown).errorCode().code()).isEqualTo(code);
    }
    private MockHttpServletRequestBuilder csrf(MockHttpServletRequestBuilder builder) throws Exception {
        var response = mvc.perform(get("/api/v1/auth/csrf")).andReturn().getResponse();
        return builder.cookie(response.getCookie("XSRF-TOKEN")).header("X-XSRF-TOKEN", json.readTree(response.getContentAsString()).path("data").path("token").asText());
    }
    private Cookie loginCookie(String loginName, String value) throws Exception {
        return mvc.perform(csrf(post("/api/v1/auth/sessions")).contentType("application/json")
                .content(json.writeValueAsString(Map.of("loginName", loginName, "password", value))))
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie("ndi_session");
    }

    @Autowired AccountImportService imports;
    @Autowired ImportSourceStore sources;
    private static final String IMPORT = "/api/v1/admin/users/import";
    private static final String SECOND = "13711112222";

    private Batch preview(String... roles) throws Exception {
        try (var workbook = new XSSFWorkbook(new java.io.ByteArrayInputStream(imports.template(administrator)));
                var output = new java.io.ByteArrayOutputStream()) {
            var sheet = workbook.getSheetAt(0);
            for (int i = 0; i < roles.length; i++) {
                var row = sheet.createRow(i + 2);
                row.createCell(0).setCellValue(i == 0 ? phone : SECOND);
                row.createCell(1).setCellValue("导入测试");
                row.createCell(2).setCellValue(roles[i]);
                row.createCell(3).setCellValue("管理测试");
            }
            workbook.write(output);
            var task = imports.upload(administrator, "accounts.xlsx", output.toByteArray(), null, null);
            var config = new Configuration(sheet.getSheetName(), 1, Map.of("loginName","登录名",
                    "displayName","姓名","roleCodes","角色","province","所属省分","email","邮箱"));
            imports.save(administrator, task.id(), 0, 2, config, null);
            return imports.save(administrator, task.id(), 1, 3, config, null).batch();
        }
    }

    @Test void accountImportRejectsNonAdminForEveryRouteAndRechecksRevocation() throws Exception {
        var actor = admin.create(administrator, command(phone, "GROUP_REVIEWER", null, null), password);
        var cookie = loginCookie(phone, password);
        String batch = IMPORT + "/" + UUID.randomUUID();
        for (var request : List.of(get(IMPORT+"/task"), get(IMPORT+"/template"), get(batch),
                get(batch+"/failed-rows/original"), get("/api/v1/import-templates/ACCOUNTS"),
                csrf(post(IMPORT+"/task")), csrf(put(IMPORT+"/task")), csrf(delete(IMPORT+"/task")),
                csrf(put(batch+"/rows/3")), csrf(post(batch+"/confirm"))))
            mvc.perform(request.cookie(cookie)).andExpect(status().isForbidden());
        var owner = admin.create(administrator, command(SECOND, "SYSTEM_ADMIN", null, null), password);
        var id = preview("数科").batchId();
        assertThat(imports.current(owner.id())).isNull();
        assertCode(() -> imports.batch(owner.id(), id), "COMMON_CONFLICT");
        assertCode(() -> imports.confirmAccounts(actor.id(), id, new Confirm(List.of(3),password)), "IDENTITY_ADMIN_REQUIRED");
        jdbc.update("DELETE FROM identity_user_role WHERE user_id=UUID_TO_BIN(?)", administrator.toString());
        assertCode(() -> imports.confirmAccounts(administrator,id,new Confirm(List.of(3),password)), "IDENTITY_ADMIN_REQUIRED");
        jdbc.update("UPDATE identity_user_account SET enabled=false WHERE id=UUID_TO_BIN(?)", owner.id().toString());
        assertCode(() -> imports.current(owner.id()), "IDENTITY_ADMIN_REQUIRED");
    }

    @ParameterizedTest
    @CsvSource({"12345,false", "'',true"})
    void accountImportPreviewsKeywordRowsWithInvalidPhones(String invalidPhone, boolean reordered) throws Exception {
        try (var workbook = new XSSFWorkbook(new java.io.ByteArrayInputStream(imports.template(administrator)));
                var output = new java.io.ByteArrayOutputStream()) {
            var sheet = workbook.getSheetAt(0);
            int login = reordered ? 5 : 0;
            int email = reordered ? 0 : 5;
            sheet.getRow(0).getCell(login).setCellValue("登录名");
            sheet.getRow(0).getCell(email).setCellValue("邮箱");
            var invalid = sheet.createRow(2);
            invalid.createCell(login).setCellValue(invalidPhone);
            invalid.createCell(1).setCellValue("密码安全专员");
            invalid.createCell(2).setCellValue("数科");
            invalid.createCell(email).setCellValue("password.ops@example.com");
            var valid = sheet.createRow(3);
            valid.createCell(login).setCellValue(phone);
            valid.createCell(1).setCellValue("有效账号");
            valid.createCell(2).setCellValue("数科");
            workbook.write(output);
            var task = imports.upload(administrator, "accounts.xlsx", output.toByteArray(), null, null);
            var config = new Configuration(sheet.getSheetName(), 1, Map.of("loginName","登录名",
                    "displayName","姓名","roleCodes","角色","email","邮箱"));
            imports.save(administrator, task.id(), 0, 2, config, null);
            var batch = imports.save(administrator, task.id(), 1, 3, config, null).batch();
            assertThat(batch.rows()).extracting(Row::status).containsExactly("FAILED", "READY");
            assertThat(batch.rows().getFirst().errorsJson()).contains("11 位手机号");
            var id = batch.batchId();
            if (reordered) {
                var revised = imports.revise(administrator, id, 3, 0, Map.of("loginName", SECOND));
                assertThat(revised.validRows()).isEqualTo(2);
                assertThat(revised.rows().getFirst().sourceCellsJson()).contains("密码安全专员", "password.ops@example.com");
            }
            var result = imports.confirmAccounts(administrator, id, new Confirm(List.of(4), password));
            assertThat(result.importedRows()).isOne();
            assertThat(result.toString()).doesNotContain(password);
            assertThat(admin.list(administrator, SECOND, true, 0, 10)).isEmpty();
            assertThat(sessions.login(phone, password).user()).isNotNull();
        }
    }

    @Test void accountImportChecksOnlySelectionAndCleansSourceAfterCommit() throws Exception {
        var batch = preview("数科","接口人");
        assertThat(batch.validRows()).isEqualTo(2);
        assertThat(batch.rows().getFirst().warnings()).isNotEmpty();
        assertThat(batch.rows().getFirst().sourceCellsJson()).doesNotContain("管理测试");
        admin.create(administrator, command(SECOND, "SYSTEM_ADMIN", null, null), password);
        var source = jdbc.queryForMap("SELECT bucket_name,object_key,task_json FROM account_import_task");
        assertThat(source.get("task_json").toString()).doesNotContain(password);
        var id = batch.batchId();
        assertCode(() -> imports.confirmAccounts(administrator, UUID.randomUUID(),new Confirm(List.of(3),password)), "COMMON_CONFLICT");
        assertCode(() -> imports.confirmAccounts(administrator,id,new Confirm(List.of(3,4),password)), "IDENTITY_ACCOUNT_CONFLICT");
        assertThat(admin.list(administrator,phone,true,0,10)).isEmpty();
        var response = mvc.perform(csrf(post(IMPORT+"/"+id+"/confirm")).cookie(loginCookie("admin-test","admin-test-password"))
                        .contentType("application/json").content(json.writeValueAsBytes(Map.of(
                                "selectedRowNumbers",List.of(3),"initialPassword",password))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.importedRows").value(1))
                .andExpect(jsonPath("$.data.rows[1].status").value("SKIPPED")).andReturn();
        assertThat(response.getResponse().getContentAsString()).doesNotContain(password);
        var user = sessions.login(phone,password).user();
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_user_account WHERE id=UUID_TO_BIN(?) AND enabled
                AND province_id IS NULL AND city_id IS NULL AND password_hash<>?
                """,Integer.class,user.id().toString(),password)).isOne();
        var detail = jdbc.queryForObject("""
                SELECT detail FROM system_audit_event WHERE event_type='ACCOUNT_IMPORT_COMPLETED'
                AND resource_id=UUID_TO_BIN(?)
                """,String.class,id.toString());
        assertThat(detail).contains(id.toString(), user.id().toString()).doesNotContain(password);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?)"
                + " AND event_type='IDENTITY_ACCOUNT_CREATED'", Integer.class, user.id().toString())).isZero();
        assertThat(imports.current(administrator)).isNull();
        assertThatThrownBy(() -> sources.read(source.get("bucket_name").toString(),
                source.get("object_key").toString())).isInstanceOf(BusinessException.class);
    }

    @Test void forgedReadyAdminAndPasswordlessConfirmAreBlocked() throws Exception {
        var batch = preview("系统管理员","SYSTEM_ADMIN");
        assertThat(batch.failedRows()).isEqualTo(2);
        var id = batch.batchId();
        jdbc.update("UPDATE account_import_task SET task_json=JSON_SET(task_json,'$.batch.rows[0].status','READY')");
        assertCode(() -> imports.confirm(administrator, id, List.of(3)), "IDENTITY_IMPORT_INVALID");
        for (List<Integer> selection : List.of(List.<Integer>of(),List.of(3,3),List.of(3),List.of(4)))
            assertCode(() -> imports.confirmAccounts(administrator,id,new Confirm(selection,password)), "IDENTITY_IMPORT_INVALID");
        assertThat(admin.list(administrator,phone,true,0,10)).isEmpty();
        assertThat(imports.revise(administrator,id,3,0,Map.of("roleCodes","省分三化负责人")).validRows()).isOne();
    }

    @Test void simultaneousAccountConfirmationsCreateOnce() throws Exception {
        var id = preview("数科").batchId();
        var barrier = new CyclicBarrier(2);
        Callable<String> submit = () -> {
            barrier.await(10, TimeUnit.SECONDS);
            try {
                return imports.confirmAccounts(administrator,id,new Confirm(List.of(3),password)).status();
            } catch (BusinessException failure) { return failure.errorCode().code(); }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(submit);
            var two = pool.submit(submit);
            assertThat(List.of(one.get(20,TimeUnit.SECONDS),two.get(20,TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder("COMPLETED","COMMON_CONFLICT");
        }
    }

    @Test void databaseUniqueConstraintRollsBackEarlierRowsAndAudit() throws Exception {
        var id = preview("数科","集团").batchId();
        // MySQL 默认 ai_ci 唯一索引还会折叠重音，第二行写入时触发约束。
        imports.revise(administrator,id,3,0,Map.of("email","a@example.com"));
        imports.revise(administrator,id,4,0,Map.of("email","á@example.com"));
        assertCode(() -> imports.confirmAccounts(administrator,id,new Confirm(List.of(3,4),password)), "IDENTITY_ACCOUNT_CONFLICT");
        assertThat(admin.list(administrator,phone,true,0,10)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE detail->>'$.batchId'=?",
                Integer.class,id.toString())).isZero();
        imports.revise(administrator,id,4,1,Map.of("email","b@example.com"));
        assertThat(imports.confirmAccounts(administrator,id,new Confirm(List.of(3,4),password)).importedRows()).isEqualTo(2);
    }

    @Test void concurrentManualCreationIsVisibleAfterManagementLock(
            @Autowired org.springframework.transaction.PlatformTransactionManager transactions) throws Exception {
        var id = preview("数科","接口人").batchId();
        try (var pool = Executors.newSingleThreadExecutor()) {
            var started = new CountDownLatch(1);
            var result = new org.springframework.transaction.support.TransactionTemplate(transactions).execute(status -> {
                admin.create(administrator, command(SECOND,"GROUP_REVIEWER",null,null),password);
                var pending = pool.submit(() -> {
                    started.countDown();
                    return imports.confirmAccounts(administrator,id,new Confirm(List.of(3,4),password));
                });
                try {
                    assertThat(started.await(5,TimeUnit.SECONDS)).isTrue();
                } catch (InterruptedException failure) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(failure);
                }
                return pending;
            });
            assertThatThrownBy(() -> result.get(20,TimeUnit.SECONDS)).hasCauseInstanceOf(BusinessException.class)
                    .hasRootCauseMessage("账号或邮箱已被占用，请刷新后重试");
            assertThat(admin.list(administrator,phone,true,0,10)).isEmpty();
            assertThat(imports.batch(administrator,id).status()).isEqualTo("PREVIEWED");
        }
    }

    @Autowired FeedbackService feedback;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;

    @Test void feedbackSessionIsolationAndVersionedHandling() throws Exception {
        admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var owner = loginCookie(phone, password);
        var manager = loginCookie("admin-test", "admin-test-password");
        var mine = "/api/v1/feedback";
        var all = "/api/v1/admin/feedback";
        mvc.perform(get(all).cookie(owner)).andExpect(status().isForbidden());
        mvc.perform(post(mine).cookie(owner)).andExpect(status().isForbidden());
        var draft = mvc.perform(csrf(post(mine + "/uploads")).cookie(owner)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        var id = json.readTree(draft).at("/data/id").asText();
        var path = "/" + "x".repeat(300);
        var request = json.writeValueAsBytes(Map.of("category", "BUG", "content", "  需要改进%_  ",
                "uploadId", id, "pagePath", path));
        mvc.perform(get(all + "/" + id).cookie(manager)).andExpect(status().isNotFound());
        mvc.perform(csrf(post(mine)).cookie(manager).contentType("application/json").content(request))
                .andExpect(status().isNotFound());
        mvc.perform(csrf(post(mine)).cookie(owner).header("User-Agent", "X".repeat(600))
                .contentType("application/json").content(request)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.content").value("需要改进%_"))
                .andExpect(jsonPath("$.data.status").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.data.userAgent").doesNotExist());
        mvc.perform(csrf(post(mine)).cookie(owner).contentType("application/json").content(request))
                .andExpect(status().isConflict());
        mvc.perform(get(mine + "/" + id).cookie(manager)).andExpect(status().isNotFound());
        mvc.perform(get(mine).cookie(manager)).andExpect(jsonPath("$.data.totalElements").value(0));
        var list = mvc.perform(get(all).cookie(manager).param("status", "PENDING").param("keyword", phone)
                .param("size", "1")).andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].pagePath").value(path.substring(0, 255)))
                .andExpect(jsonPath("$.data.items[0].userAgent").value("X".repeat(512)))
                .andReturn().getResponse().getContentAsString();
        long version = json.readTree(list).at("/data/items/0/versionNo").asLong();
        var url = all + "/" + id;
        mvc.perform(csrf(patch(url)).cookie(manager).contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("status", "EVALUATING", "versionNo", version, "adminReply", "已收到"))))
                .andExpect(status().isOk());
        var stale = "{\"status\":null,\"versionNo\":" + version + "}";
        mvc.perform(csrf(patch(url)).cookie(manager).contentType("application/json").content(stale))
                .andExpect(status().isConflict());
        mvc.perform(csrf(delete(url)).cookie(manager).param("versionNo", Long.toString(version)))
                .andExpect(status().isConflict());
        for (var state : List.of("\"ADOPTED\"", "\"RESOLVED\"", "\"REJECTED\"", "null")) {
            mvc.perform(csrf(patch(url)).cookie(manager).contentType("application/json")
                    .content("{\"status\":" + state + ",\"versionNo\":" + (++version) + "}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.adminReply").value("已收到"));
        }
        mvc.perform(get(mine + "/" + id).cookie(owner)).andExpect(jsonPath("$.data.adminReply").value("已收到"));
        mvc.perform(csrf(delete(url)).cookie(manager).param("versionNo", Long.toString(version + 1)))
                .andExpect(status().isNoContent());
        mvc.perform(get(mine + "/" + id).cookie(owner)).andExpect(status().isNotFound());
        assertThat(feedbackEvents(id)).containsExactlyInAnyOrder(
                "DRAFT_CREATED", "FEEDBACK_CREATED", "FEEDBACK_HANDLED", "FEEDBACK_HANDLED",
                "FEEDBACK_HANDLED", "FEEDBACK_HANDLED", "FEEDBACK_HANDLED", "FEEDBACK_DELETED");
    }

    private List<String> feedbackEvents(String id) {
        return jdbc.queryForList("SELECT event_type FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?)",
                String.class, id);
    }

    @Test void feedbackWebpOwnershipRollbackAndDeletion() throws Exception {
        var owner = admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password).id();
        var first = feedback.reserve(owner).id();
        var second = feedback.reserve(owner).id();
        var bytes = Base64.getDecoder().decode("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA");
        var hash = HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        var body = new Upload("test.webp", "image/webp", bytes.length, hash);
        var intent = feedback.begin(owner, first, body);
        var doc = intent.documentId();
        var submit = new Submit(first, "SUGGESTION", "改进图片上传", null);
        assertCode(() -> feedback.submit(owner, submit, null), "DOCUMENT_INVALID_UPLOAD");
        assertCode(() -> feedback.remove(owner, second, doc), "DOCUMENT_NOT_FOUND");
        assertCode(() -> feedback.complete(administrator, first, doc), "COMMON_NOT_FOUND");
        var put = HttpRequest.newBuilder(storageUri(intent.uploadUrl())).PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        intent.requiredHeaders().forEach(put::header);
        try (var http = HttpClient.newHttpClient()) {
            assertThat(http.send(put.build(), HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);
        }
        var image = feedback.complete(owner, first, doc);
        assertThat(feedback.complete(owner, first, doc)).isEqualTo(image);
        var extra = feedback.begin(owner, first, body);
        feedback.remove(owner, first, extra.documentId());
        assertThat(feedback.submit(owner, submit, null).images()).containsExactly(image);
        feedback.submit(owner, new Submit(second, "BUG", "第二个测试记录", null), null);
        assertCode(() -> feedback.begin(owner, first, body), "COMMON_CONFLICT");
        assertCode(() -> feedback.remove(owner, first, doc), "COMMON_CONFLICT");
        assertCode(() -> feedback.downloadMine(administrator, first, doc), "COMMON_NOT_FOUND");
        assertCode(() -> feedback.downloadAdmin(owner, first, doc), "AUTH_FORBIDDEN");
        assertCode(() -> feedback.downloadAdmin(administrator, second, doc), "DOCUMENT_NOT_FOUND");
        assertThat(feedback.downloadMine(owner, first, doc).downloadUrl()).isNotBlank();
        var version = feedback.getAdmin(administrator, first).versionNo();
        new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(tx -> {
            feedback.delete(administrator, first, version);
            tx.setRollbackOnly();
        });
        assertThat(feedbackEvents(first.toString())).containsExactlyInAnyOrder(
                "DRAFT_CREATED", "IMAGE_UPLOAD_STARTED", "IMAGE_UPLOADED", "IMAGE_UPLOAD_STARTED",
                "IMAGE_DELETED", "FEEDBACK_CREATED");
        var signed = feedback.downloadAdmin(administrator, first, doc);
        try (var http = HttpClient.newHttpClient()) {
            var getImage = HttpRequest.newBuilder(storageUri(signed.downloadUrl())).GET().build();
            assertThat(http.send(getImage, HttpResponse.BodyHandlers.ofByteArray()).body()).isEqualTo(bytes);
            feedback.delete(administrator, first, version);
            assertThat(http.send(getImage, HttpResponse.BodyHandlers.discarding()).statusCode()).isNotEqualTo(200);
        }
        assertCode(() -> feedback.downloadMine(owner, first, doc), "COMMON_NOT_FOUND");
        assertCode(() -> feedback.downloadAdmin(administrator, first, doc), "COMMON_NOT_FOUND");
        assertThat(feedbackEvents(first.toString())).containsExactlyInAnyOrder(
                "DRAFT_CREATED", "IMAGE_UPLOAD_STARTED", "IMAGE_UPLOADED", "IMAGE_UPLOAD_STARTED",
                "IMAGE_DELETED", "FEEDBACK_CREATED", "FEEDBACK_DELETED");
    }

    @Test void feedbackConcurrentUploadReservesOnlyOneLastSlot() throws Exception {
        var draft = feedback.reserve(administrator).id();
        var upload = new Upload("test.png", "image/png", 12, "a".repeat(64));
        for (int i = 0; i < 4; i++) feedback.begin(administrator, draft, upload);
        var gate = new CyclicBarrier(2);
        Callable<String> attempt = () -> {
            gate.await(10, TimeUnit.SECONDS);
            try {
                feedback.begin(administrator, draft, upload);
                return "OK";
            } catch (BusinessException ex) {
                return ex.errorCode().code();
            }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var left = pool.submit(attempt);
            var right = pool.submit(attempt);
            assertThat(List.of(left.get(), right.get())).containsExactlyInAnyOrder("OK", "DOCUMENT_INVALID_UPLOAD");
        }
    }

    @Test void feedbackConcurrentManagersCannotOverwriteOneAnother() throws Exception {
        var id = feedback.submit(administrator, new Submit(null, "BUG", "提交并发处理意见", null), null).id();
        var gate = new CyclicBarrier(2);
        Callable<String> attempt = () -> {
            var command = json.readValue("{\"status\":\"ADOPTED\",\"versionNo\":0}", Handle.class);
            gate.await(10, TimeUnit.SECONDS);
            try {
                feedback.handle(administrator, id, command);
                return "OK";
            } catch (BusinessException ex) {
                return ex.errorCode().code();
            }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var left = pool.submit(attempt);
            var right = pool.submit(attempt);
            assertThat(List.of(left.get(), right.get())).containsExactlyInAnyOrder("OK", "COMMON_CONFLICT");
        }
        assertThat(feedback.getAdmin(administrator, id).versionNo()).isEqualTo(1);
    }

    private static final String LOGS = "/api/v1/admin/operation-logs";

    @Test void operationLogsCheckLiveRoleAndRejectMutations() throws Exception {
        admin.create(administrator, command(phone, "CITY_REPORTER", province, city), password);
        var reader = loginCookie(phone, password);
        var manager = loginCookie("admin-test", "admin-test-password");
        var detail = LOGS + "/" + UUID.randomUUID();
        for (String path : List.of(LOGS, detail, LOGS + "/export")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).cookie(reader)).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("AUTH_FORBIDDEN"));
        }
        mvc.perform(get(detail).cookie(manager)).andExpect(status().isNotFound());
        for (var request : List.of(post(LOGS), put(detail), patch(detail), delete(detail))) {
            mvc.perform(csrf(request).cookie(manager)).andExpect(status().isForbidden());
        }
        jdbc.update("UPDATE identity_user_role SET role_code='CITY_REPORTER' WHERE user_id=UUID_TO_BIN(?) AND role_code='SYSTEM_ADMIN'",
                administrator.toString());
        for (String path : List.of(LOGS, detail, LOGS + "/export")) {
            mvc.perform(get(path).cookie(manager)).andExpect(status().isForbidden());
        }
    }

    @Test void legacyLoginFailureWithoutActorMatchesFailureOnly() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");
        String id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO system_audit_event(id,resource_type,event_type,detail,occurred_at,client_ip)
                VALUES(UUID_TO_BIN(?),'IDENTITY_ACCOUNT','IDENTITY_LOGIN_FAILED',
                       JSON_OBJECT('nested',JSON_ARRAY(JSON_OBJECT('access_token','hidden-raw'))),NOW(),'192.0.2.123')
                """, id);
        mvc.perform(get(LOGS).cookie(manager).param("allTime", "true").param("keyword", "192.0.2.123")
                        .param("module", "AUTH").param("actionType", "LOGIN").param("result", "FAILURE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(id))
                .andExpect(jsonPath("$.data.items[0].result").value("FAILURE"));
        mvc.perform(get(LOGS).cookie(manager).param("allTime", "true").param("keyword", "192.0.2.123")
                        .param("result", "SUCCESS")).andExpect(jsonPath("$.data.totalElements").value(0));
        mvc.perform(get(LOGS + "/" + id).cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.detail.nested[0].access_token").value("***"));
    }

    @Test void operationLogsMixLegacyAndSnapshotsWithStableBeijingPagingAndOneExportAudit() throws Exception {
        var manager = loginCookie("admin-test", "admin-test-password");
        var target = UUID.randomUUID().toString();
        String first = "00000000-0000-4000-8000-000000000001";
        String second = "00000000-0000-4000-8000-000000000002";
        var midnight = java.time.Instant.parse("2020-01-01T16:00:00Z").getEpochSecond();
        for (String id : List.of(first, second, UUID.randomUUID().toString())) {
            jdbc.update("""
                    INSERT INTO system_audit_event(id,actor_id,resource_type,resource_id,event_type,detail,occurred_at)
                    VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),'PROJECT',UUID_TO_BIN(?),'BENCHMARK',
                           JSON_OBJECT('after',JSON_OBJECT('password','hidden-raw','value',17)),FROM_UNIXTIME(?))
                    """, id, administrator.toString(), target, id.equals(first) || id.equals(second) ? midnight : midnight + 86400);
        }
        jdbc.update("""
                UPDATE system_audit_event SET module='BENCHMARK',action_type='UPDATE',result='SUCCESS',
                    actor_login_snapshot='admin-test-old', actor_name_snapshot='=formula',summary='token=hidden-raw',
                    target_label=?,request_id='old-request' WHERE id=UUID_TO_BIN(?)
                """, target + "%_", second);
        long before = jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Long.class);
        mvc.perform(get(LOGS).cookie(manager).param("keyword", target))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mvc.perform(get(LOGS).cookie(manager).param("allTime", "true").param("keyword", target))
                .andExpect(jsonPath("$.data.totalElements").value(3));
        mvc.perform(get(LOGS).cookie(manager).param("allTime", "true").param("keyword", target + "%_"))
                .andExpect(jsonPath("$.data.totalElements").value(1));
        var query = new org.springframework.util.LinkedMultiValueMap<String, String>();
        Map.of("from", "2020-01-02", "to", "2020-01-02", "actor", " admin-test ", "module", "BENCHMARK",
                "actionType", "UPDATE", "result", "SUCCESS", "keyword", target).forEach(query::add);
        mvc.perform(get(LOGS).cookie(manager).params(query).param("size", "1"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.totalElements").value(2)).andExpect(jsonPath("$.data.totalPages").value(2))
                .andExpect(jsonPath("$.data.items[0].id").value(second))
                .andExpect(jsonPath("$.data.items[0].actorLogin").value("admin-test-old"))
                .andExpect(jsonPath("$.data.items[0].summary").value("***"));
        mvc.perform(get(LOGS).cookie(manager).params(query).param("size", "1").param("page", "1"))
                .andExpect(jsonPath("$.data.items[0].id").value(first))
                .andExpect(jsonPath("$.data.items[0].actorLogin").value("admin-test"))
                .andExpect(jsonPath("$.data.items[0].targetLabel").value(target))
                .andExpect(jsonPath("$.data.items[0].summary").value("BENCHMARK"));
        mvc.perform(get(LOGS + "/" + second).cookie(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.requestId").value("old-request"))
                .andExpect(jsonPath("$.data.id").value(second))
                .andExpect(jsonPath("$.data.detail.after.password").value("***"))
                .andExpect(jsonPath("$.data.detail.after.value").value(17));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Long.class)).isEqualTo(before);
        var csv = mvc.perform(get(LOGS + "/export").cookie(manager).params(query))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(csv).contains("'=formula", "admin-test-old", "BENCHMARK").doesNotContain("hidden-raw", "old-request");
        assertThat(csv.lines().count()).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Long.class)).isEqualTo(before + 1);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE resource_type='OPERATION_LOG' AND module='ADMIN'
                    AND action_type='EXPORT' AND detail->>'$.count'='2' AND actor_id=UUID_TO_BIN(?)
                """, Integer.class, administrator.toString())).isOne();
    }
}
