package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import jakarta.servlet.http.Cookie;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.NdiApplication;
import com.pluto.ndi.identity.service.IdentityBootstrapService;
import com.pluto.ndi.shared.security.SessionCookieSupport;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.*;

@SpringBootTest(classes = NdiApplication.class, properties = {
        "ndi.auth.mode=SESSION", "ndi.auth.secure-cookie=false",
        "ndi.bootstrap.admin-login=bootstrap-admin", "ndi.bootstrap.admin-password=bootstrap-test-password",
        "ndi.projects.inactivity.enabled=false", "ndi.approvals.reminders-enabled=false"
})
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
abstract class IdentitySessionScenarios extends ApplicationMySqlIT {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder passwords;
    @Autowired ObjectMapper json;
    @Autowired IdentityBootstrapService bootstrap;
    UUID user;
    String login;
    final String password = "session-test-password";
    @Test void governanceRequiresSessionCsrfAndLiveGrants() throws Exception {
        var current=login(password);
        String url="/api/v1/formal-projects/governance/";
        mvc.perform(get(url+"overview").cookie(current)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lastBackfill").doesNotExist());
        mvc.perform(withCsrf(post(url+"backfill")).cookie(current)).andExpect(status().isForbidden());
        replaceRoles("UNKNOWN");
        mvc.perform(get(url+"overview").cookie(current)).andExpect(status().isForbidden());
        String id=UUID.randomUUID().toString();
        for (String path : java.util.List.of("invalid-biz-no/"+id+"/fix","missing-province/"+id+"/fix",
                "attribution-conflict/"+id+"/resolve","negative-net/"+id+"/recalculate","backfill")) {
            String body=path.startsWith("invalid") ? "{\"businessNo\":\"AB\"}" : "{\"provinceId\":\""+id+"\"}";
            mvc.perform(post(url+path).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
            mvc.perform(withCsrf(post(url+path)).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden());
        }
    }

    @Test void mergePreviewRequiresCsrfAndLiveEditGrant() throws Exception {
        var current = login(password);
        String url = "/api/v1/formal-projects/merges/preview";
        String body = """
                {"targetId":"%s","sourceId":"%s","adoptSourceName":false}
                """.formatted(UUID.randomUUID(), UUID.randomUUID());
        mvc.perform(post(url).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
        mvc.perform(withCsrf(post(url)).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FORMAL_MISSING"));
        replaceRoles("UNKNOWN");
        mvc.perform(withCsrf(post(url)).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
    }


    @Test void mergeWritesRequireCsrfAndLiveGrants() throws Exception {
        var current = login(password);
        replaceRoles("UNKNOWN");
        var submit = "/api/v1/formal-projects/merges";
        var decide = "/api/v1/approvals/formal-projects/"+UUID.randomUUID()+"/decision";
        var request = """
                {"targetId":"%s","sourceId":"%s","adoptSourceName":false,"mergeReason":"重复"}
                """.formatted(UUID.randomUUID(),UUID.randomUUID());
        var rollback = submit+"/"+UUID.randomUUID()+"/rollback";
        mvc.perform(get(submit).cookie(current)).andExpect(status().isForbidden());
        for (var url : java.util.List.of(submit,decide,rollback)) {
            var body = url.equals(rollback) ? "{\"reason\":\"误合并\"}" : url.equals(submit) ? request : "{\"version\":0,\"decision\":\"APPROVED\"}";
            mvc.perform(post(url).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
            mvc.perform(withCsrf(post(url)).cookie(current).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden());
        }
    }

    @BeforeEach void seed() {
        user = UUID.randomUUID(); login = "session-" + user;
        jdbc.update("INSERT INTO identity_user_account (id, login_name, display_name, enabled, password_hash) "
                + "VALUES (UUID_TO_BIN(?), ?, '认证测试用户', true, ?)", user.toString(), login, passwords.encode(password));
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'GROUP_REVIEWER')", user.toString());
    }

    @Test void enforcesSessionModeAndCsrfWithoutExposingSecrets() throws Exception {
        mvc.perform(get("/api/v1/auth/mode")).andExpect(jsonPath("$.data.mode").value("SESSION"));
        mvc.perform(get("/api/v1/auth/me").header("X-NDI-Actor-Id", user)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/projects/dev/actors")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/sessions").contentType(MediaType.APPLICATION_JSON)
                .content(credentials(password))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
        var session = login(password);
        assertThat(session.getValue()).hasSize(43);
        mvc.perform(get("/api/v1/auth/me").cookie(session)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.loginName").value(login)).andExpect(jsonPath("$.data.passwordHash").doesNotExist());
        String hash = jdbc.queryForObject("SELECT token_hash FROM identity_user_session WHERE user_id = UUID_TO_BIN(?)", String.class, user.toString());
        assertThat(hash).hasSize(64).isNotEqualTo(session.getValue());
        var result = mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                .header("X-Forwarded-For", "192.0.2.51, 10.0.0.1")
                .content(credentials("wrong-password"))).andExpect(status().isUnauthorized()).andReturn();
        assertThat(result.getResponse().getContentAsString()).doesNotContain(password, hash, session.getValue());
        var failure = jdbc.queryForObject("""
                SELECT detail FROM system_audit_event
                WHERE event_type='IDENTITY_LOGIN_FAILED' AND result='FAILURE' AND module='AUTH'
                  AND action_type='LOGIN' AND target_label=? AND client_ip='192.0.2.51'
                  AND actor_id IS NULL AND resource_id IS NULL AND request_id IS NULL
                  AND actor_login_snapshot IS NULL AND actor_name_snapshot IS NULL AND actor_roles_snapshot IS NULL
                """, String.class, login);
        assertThat(json.readTree(failure)).isEqualTo(json.valueToTree(Map.of("reason", "INVALID_CREDENTIALS")));
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE actor_id=UUID_TO_BIN(?) AND event_type='IDENTITY_LOGIN'
                  AND actor_login_snapshot=? AND actor_name_snapshot IS NOT NULL AND actor_roles_snapshot IS NOT NULL
                  AND request_id IS NOT NULL AND result='SUCCESS'
                """, Integer.class, user.toString(), login)).isPositive();
    }

    @Test void permissionsStayInTheSessionSnapshotWhileRequestsUseTheCurrentGrant() throws Exception {
        var current = login(password);
        var manager = mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "loginName", "bootstrap-admin", "password", "bootstrap-test-password"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie(SessionCookieSupport.COOKIE_NAME);
        String config = "/api/v1/admin/role-permissions/GROUP_REVIEWER";
        try {
            mvc.perform(get("/api/v1/auth/me").cookie(current)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.permissions").value(org.hamcrest.Matchers.hasItem("opportunities:view")));
            mvc.perform(withCsrf(put(config)).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"version\":1,\"permissions\":[]}"))
                    .andExpect(status().isOk());
            for (var ledger : java.util.List.of("/api/v1/projects", "/api/v1/opportunities")) {
                mvc.perform(get(ledger).cookie(current)).andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.code").value("ROLE_PERMISSION_FORBIDDEN"));
            }
            for (String endpoint : java.util.List.of("/api/v1/auth/me", "/api/v1/projects/me")) {
                mvc.perform(get(endpoint).cookie(current)).andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.roleLabels[0]").value("集团"))
                        .andExpect(jsonPath("$.data.organizationScopeLabel").value("全国"))
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.data.permissions").value(org.hamcrest.Matchers.hasItem("opportunities:view")));
                mvc.perform(get(endpoint).cookie(login(password))).andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.roleLabels[0]").value("集团"))
                        .andExpect(jsonPath("$.data.organizationScopeLabel").value("全国"))
                        .andExpect(jsonPath("$.data.permissions").isEmpty());
            }
        } finally {
            var read = mvc.perform(get(config).cookie(manager)).andReturn().getResponse().getContentAsString();
            long version = json.readTree(read).at("/data/version").asLong();
            mvc.perform(withCsrf(post(config + "/reset")).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(java.util.Map.of("version", version))))
                    .andExpect(status().isOk());
        }
    }

    @Test void deliveryRoleCanUseGrantedDeviceActionsUntilTheGrantIsReset() throws Exception {
        jdbc.update("UPDATE identity_user_role SET role_code='DS_TECH' WHERE user_id=UUID_TO_BIN(?)", user.toString());
        var current = login(password);
        var manager = mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "loginName", "bootstrap-admin", "password", "bootstrap-test-password"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie(SessionCookieSupport.COOKIE_NAME);
        var parent = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO capability_gewu_deployment (id, province_id, city_id, details, updated_at)
                SELECT UUID_TO_BIN(?), province_id, id, JSON_OBJECT('项目名称', '权限测试'), UTC_TIMESTAMP(6)
                FROM organization_city WHERE enabled = TRUE ORDER BY id LIMIT 1
                """, parent.toString());
        String records = "/api/v1/capability/gewu-deployments/" + parent + "/devices";
        String imports = "/api/v1/capability/gewu-devices/imports/task";
        String config = "/api/v1/admin/role-permissions/DS_TECH";
        var fields = new java.util.HashMap<String, String>();
        for (String field : com.pluto.ndi.capabilities.device.domain.DeviceFields.REQUIRED) fields.put(field, "测试");
        fields.put("当月新增接入设备数量", "2");
        fields.put("日均数据采集量（条）", "100");
        fields.put("设备是否可直接连网", "是");
        String input = json.writeValueAsString(java.util.Map.of("month", "2026-12", "fields", fields));
        mvc.perform(get(imports).cookie(current)).andExpect(status().isForbidden());
        mvc.perform(withCsrf(post(records)).cookie(current).contentType(MediaType.APPLICATION_JSON).content(input))
                .andExpect(status().isForbidden());
        mvc.perform(withCsrf(put(config)).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":1,"permissions":["capability.gewu_devices:view",
                                    "capability.gewu_devices:edit","capability.gewu_devices:import"]}
                                """)).andExpect(status().isOk());
        try {
            mvc.perform(get(imports).cookie(current)).andExpect(status().isOk());
            var created = mvc.perform(withCsrf(post(records)).cookie(current)
                            .contentType(MediaType.APPLICATION_JSON).content(input))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            String id = json.readTree(created).at("/data/id").asText();
            mvc.perform(withCsrf(delete(records + "/" + id)).param("version", "0").cookie(current))
                    .andExpect(status().isForbidden());
        } finally {
            mvc.perform(withCsrf(post(config + "/reset")).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"version\":2}")).andExpect(status().isOk());
        }
        mvc.perform(get(imports).cookie(current)).andExpect(status().isForbidden());
        mvc.perform(withCsrf(post(records)).cookie(current).contentType(MediaType.APPLICATION_JSON).content(input))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/auth/me").cookie(current)).andExpect(status().isOk());
    }

    @Test void nationalReadDoesNotExpandCityWriteOrBatchDeletion() throws Exception {
        var locations = jdbc.query("""
                SELECT BIN_TO_UUID(province_id), BIN_TO_UUID(id)
                FROM organization_city WHERE enabled ORDER BY province_id, id LIMIT 2
                """, (rs, row) -> java.util.List.of(rs.getString(1), rs.getString(2)));
        var home = locations.getFirst();
        var outside = locations.getLast();
        jdbc.update("UPDATE identity_user_role SET role_code='DS_INTELLIGENCE' WHERE user_id=UUID_TO_BIN(?)", user.toString());
        jdbc.update("UPDATE identity_user_account SET province_id=UUID_TO_BIN(?),city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                home.getFirst(), home.getLast(), user.toString());
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'CITY_REPORTER')", user.toString());
        var actor = login(password);
        var manager = mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "loginName", "bootstrap-admin", "password", "bootstrap-test-password"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getCookie(SessionCookieSupport.COOKIE_NAME);
        String plans = "/api/v1/production/plans";
        var local = productionPlan(home);
        var remote = productionPlan(outside);
        String localId = createdPlan(actor, local);
        String outsideId = createdPlan(manager, remote);
        mvc.perform(get(plans + "/" + outsideId).cookie(actor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.writable").value(false));
        mvc.perform(withCsrf(put(plans + "/" + outsideId)).cookie(actor).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("version", 0, "plan", remote))))
                .andExpect(status().isForbidden());
        mvc.perform(withCsrf(post(plans)).cookie(actor).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(productionPlan(outside))))
                .andExpect(status().isForbidden());

        String batch = "/api/v1/record-deletions/PRODUCTION";
        var own = java.util.Map.of("id", localId, "version", 0);
        var other = java.util.Map.of("id", outsideId, "version", 0);
        String body = json.writeValueAsString(Map.of("records", List.of(own)));
        String management = "/api/v1/admin/record-deletions/PRODUCTION";
        for (String endpoint : List.of(batch, management)) {
            mvc.perform(post(endpoint).cookie(manager).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
            mvc.perform(post(endpoint).cookie(manager, new Cookie("XSRF-TOKEN", "expected"))
                            .header("X-XSRF-TOKEN", "wrong").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_CSRF_INVALID"));
            var retired = mvc.perform(withCsrf(post(endpoint + "/filtered")).cookie(manager)
                            .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
            assertThat(retired.getResponse().getRedirectedUrl()).isNull();
            assertThat(retired.getHandler()).isNotInstanceOf(org.springframework.web.method.HandlerMethod.class);
            assertThat(retired.getResolvedException())
                    .isInstanceOf(org.springframework.web.servlet.resource.NoResourceFoundException.class);
            mvc.perform(get(plans + "/" + localId).cookie(manager)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.version").value(0));
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?)
                    AND event_type='PRODUCTION_PLAN_DELETED'
                    """, Integer.class, localId)).isZero();
            for (String id : List.of(localId, UUID.randomUUID().toString())) {
                boolean stale = id.equals(localId);
                String invalid = json.writeValueAsString(Map.of("records", List.of(Map.of("id", id, "version", 1))));
                mvc.perform(withCsrf(post(endpoint)).cookie(manager).contentType(MediaType.APPLICATION_JSON).content(invalid))
                        .andExpect(stale ? status().isConflict() : status().isNotFound())
                        .andExpect(jsonPath("$.code").value(stale ? "PRODUCTION_CONFLICT" : "PRODUCTION_NOT_FOUND"));
            }
            mvc.perform(withCsrf(post(endpoint)).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("records", List.of(own, own)))))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BATCH_DELETE_INVALID"));
        }
        mvc.perform(withCsrf(post(batch)).cookie(actor).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("records", java.util.List.of(own)))))
                .andExpect(status().isForbidden());
        String config = "/api/v1/admin/role-permissions/CITY_REPORTER";
        var catalog = mvc.perform(get(config).cookie(manager)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        var saved = json.readTree(catalog).path("data");
        long version = saved.path("version").asLong();
        var grants = new java.util.ArrayList<String>();
        saved.path("permissions").forEach(key -> grants.add(key.asText()));
        grants.add("production:delete");
        mvc.perform(withCsrf(put(config)).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("version", version, "permissions", grants))))
                .andExpect(status().isOk());
        try {
            mvc.perform(withCsrf(post(management)).cookie(actor).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BATCH_DELETE_FORBIDDEN"));
            mvc.perform(withCsrf(post(batch)).cookie(actor).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(java.util.Map.of("records", java.util.List.of(own, other)))))
                    .andExpect(status().isForbidden());
            mvc.perform(get(plans + "/" + localId).cookie(actor)).andExpect(status().isOk());
            mvc.perform(withCsrf(post(batch)).cookie(actor).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(java.util.Map.of("records", java.util.List.of(own)))))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data").value(1));
            mvc.perform(get(plans + "/" + localId).cookie(actor)).andExpect(status().isNotFound());
            assertThat(jdbc.queryForObject("SELECT deleted_at IS NOT NULL FROM production_plan WHERE id=UUID_TO_BIN(?)",
                    Boolean.class, localId)).isTrue();
        } finally {
            mvc.perform(withCsrf(post(config + "/reset")).cookie(manager).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(java.util.Map.of("version", version + 1))))
                    .andExpect(status().isOk());
        }
        String retained = createdPlan(manager, productionPlan(home));
        String selection = json.writeValueAsString(Map.of("records", List.of(Map.of("id", retained, "version", 0))));
        mvc.perform(withCsrf(post(batch)).cookie(actor).contentType(MediaType.APPLICATION_JSON).content(selection))
                .andExpect(status().isForbidden());
        mvc.perform(get(plans + "/" + retained).cookie(manager)).andExpect(status().isOk());
        mvc.perform(withCsrf(delete("/api/v1/auth/sessions/current")).cookie(manager)).andExpect(status().isOk());
        for (String endpoint : List.of(batch, management))
            mvc.perform(withCsrf(post(endpoint)).cookie(manager).contentType(MediaType.APPLICATION_JSON).content(selection))
                    .andExpect(status().isUnauthorized());
    }

    private java.util.Map<String, Object> productionPlan(java.util.List<String> location) {
        return java.util.Map.of("reviewerName", "测试接口人", "planMonth", "2026-12",
                "provinceId", location.getFirst(), "cityId", location.getLast(),
                "projectName", "权限测试-" + UUID.randomUUID(), "networkOrderAmount", 10);
    }

    private String createdPlan(Cookie account, java.util.Map<String, Object> plan) throws Exception {
        var response = mvc.perform(withCsrf(post("/api/v1/production/plans")).cookie(account)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(plan)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(response).at("/data/id").asText();
    }

    @Test void concurrentMeRequestsInitializeOneSnapshotForAnUpgradedSession() throws Exception {
        var session = login(password);
        jdbc.update("UPDATE identity_user_session SET permission_snapshot=NULL WHERE user_id=UUID_TO_BIN(?)", user.toString());
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> {
                start.await();
                return mvc.perform(get("/api/v1/auth/me").cookie(session)).andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString();
            });
            var second = pool.submit(() -> {
                start.await();
                return mvc.perform(get("/api/v1/projects/me").cookie(session)).andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString();
            });
            start.countDown();
            var one = json.readTree(first.get(20, java.util.concurrent.TimeUnit.SECONDS)).at("/data/permissions");
            var two = json.readTree(second.get(20, java.util.concurrent.TimeUnit.SECONDS)).at("/data/permissions");
            assertThat(one.isArray()).isTrue();
            assertThat(two).isEqualTo(one);
            assertThat(jdbc.queryForObject("""
                    SELECT JSON_LENGTH(permission_snapshot) FROM identity_user_session WHERE user_id=UUID_TO_BIN(?)
                    """, Integer.class, user.toString())).isEqualTo(one.size());
        }
    }

    @Test void logsOutOnlyThePresentedSessionAndRejectsExpiredDisabledOrRevokedCredentials() throws Exception {
        var first = login(password); var second = login(password);
        mvc.perform(withCsrf(delete("/api/v1/auth/sessions/current")).cookie(first)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").cookie(first)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/auth/me").cookie(second)).andExpect(status().isOk());
        jdbc.update("UPDATE identity_user_account SET enabled=false WHERE id=UUID_TO_BIN(?)", user.toString());
        mvc.perform(get("/api/v1/auth/me").cookie(second)).andExpect(status().isUnauthorized());
        jdbc.update("UPDATE identity_user_account SET enabled=true, credential_version=credential_version+1 WHERE id=UUID_TO_BIN(?)", user.toString());
        mvc.perform(get("/api/v1/auth/me").cookie(second)).andExpect(status().isUnauthorized());
        var third = login(password);
        jdbc.update("UPDATE identity_user_session SET expires_at='2000-01-01 00:00:00' WHERE user_id=UUID_TO_BIN(?)", user.toString());
        mvc.perform(get("/api/v1/auth/me").cookie(third)).andExpect(status().isUnauthorized());
    }

    @Test void refusesDisabledAndUninitializedAccountsWithTheSameGenericFailure() throws Exception {
        jdbc.update("UPDATE identity_user_account SET enabled=false WHERE id=UUID_TO_BIN(?)", user.toString());
        mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                .content(credentials(password))).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("IDENTITY_INVALID_CREDENTIALS"));
        jdbc.update("UPDATE identity_user_account SET enabled=true,password_hash=NULL WHERE id=UUID_TO_BIN(?)", user.toString());
        mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                .content(credentials(password))).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("IDENTITY_INVALID_CREDENTIALS"));
        mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("loginName", "missing-" + user, "password", password))))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("IDENTITY_INVALID_CREDENTIALS"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM identity_user_session WHERE user_id=UUID_TO_BIN(?)", Integer.class, user.toString())).isZero();
    }

    @Test void changesPasswordWithoutAcceptingWrongOrUnchangedPasswordAndRevokesEverySession() throws Exception {
        var first = login(password); var second = login(password);
        mvc.perform(withCsrf(post("/api/v1/auth/password")).cookie(first).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("currentPassword", "wrong", "newPassword", "new-test-password"))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("IDENTITY_CURRENT_PASSWORD_INVALID"));
        mvc.perform(withCsrf(post("/api/v1/auth/password")).cookie(first).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("currentPassword", password, "newPassword", password))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("IDENTITY_PASSWORD_INVALID"));
        mvc.perform(withCsrf(post("/api/v1/auth/password")).cookie(first).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("currentPassword", password, "newPassword", "new-test-password"))))
                .andExpect(status().isOk()).andExpect(cookie().maxAge(SessionCookieSupport.COOKIE_NAME, 0));
        mvc.perform(get("/api/v1/auth/me").cookie(first)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/auth/me").cookie(second)).andExpect(status().isUnauthorized());
        login("new-test-password");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE actor_id=UUID_TO_BIN(?) AND event_type='IDENTITY_PASSWORD_CHANGED'", Integer.class, user.toString())).isEqualTo(1);
    }

    @Test void derivesRoleAndScopeFromAssignmentsWithoutExposingMissingIds() throws Exception {
        var provinces = jdbc.query("""
                SELECT BIN_TO_UUID(id), province_name FROM organization_province
                WHERE enabled ORDER BY id LIMIT 2
                """, (rs, row) -> java.util.List.of(rs.getString(1), rs.getString(2)));
        assertThat(provinces).hasSize(2);
        var first = provinces.getFirst();
        jdbc.update("UPDATE identity_user_account SET province_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                first.getFirst(), user.toString());
        replaceRoles("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER");
        var cookie = login(password);
        var response = mvc.perform(get("/api/v1/auth/me").cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.organizationScopeLabel").value(first.getLast()))
                .andReturn().getResponse();
        var data = json.readTree(response.getContentAsByteArray()).path("data");
        var expected = java.util.Map.of("PROVINCE_REPORTER", "省分三化负责人",
                "PROVINCE_DIGITAL_LEADER", "省分数字化负责人");
        assertThat(data.path("roleLabels").size()).isEqualTo(2);
        for (int i = 0; i < 2; i++) {
            assertThat(data.path("roleLabels").get(i).asText())
                    .isEqualTo(expected.get(data.path("roleCodes").get(i).asText()));
        }
        replaceRoles("CITY_REPORTER");
        mvc.perform(get("/api/v1/auth/me").cookie(login(password)))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("本地市范围"));
        jdbc.update("""
                UPDATE identity_user_account u JOIN organization_city c ON c.city_code='440100'
                SET u.province_id=c.province_id, u.city_id=c.id WHERE u.id=UUID_TO_BIN(?)
                """, user.toString());
        mvc.perform(get("/api/v1/auth/me").cookie(login(password)))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("广东省 / 广州市"));
        replaceRoles("INTERFACE_REVIEWER");
        mvc.perform(get("/api/v1/auth/me").cookie(login(password)))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("未配置负责范围"));
        for (var province : provinces.reversed()) {
            jdbc.update("INSERT INTO identity_reviewer_province (reviewer_id,province_id) VALUES (UUID_TO_BIN(?),UUID_TO_BIN(?))",
                    user.toString(), province.getFirst());
        }
        mvc.perform(get("/api/v1/auth/me").cookie(login(password)))
                .andExpect(jsonPath("$.data.organizationScopeLabel")
                        .value("负责省分：" + first.getLast() + "、" + provinces.getLast().getLast()));
        replaceRoles("UNKNOWN");
        mvc.perform(get("/api/v1/auth/me").cookie(login(password)))
                .andExpect(jsonPath("$.data.roleLabels[0]").value("UNKNOWN"))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("未配置组织范围"));
    }

    private void replaceRoles(String... codes) {
        jdbc.update("DELETE FROM identity_user_role WHERE user_id=UUID_TO_BIN(?)", user.toString());
        for (String code : codes) {
            jdbc.update("INSERT INTO identity_user_role (user_id,role_code) VALUES (UUID_TO_BIN(?),?)",
                    user.toString(), code);
        }
    }

    @Test void updatesOnlyOwnProfileWithUniqueEmailAndLeavesAuthorizationUnchanged() throws Exception {
        var session = mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                .content(credentials(password))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.roleLabels[0]").value("集团"))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("全国"))
                .andExpect(jsonPath("$.data.permissions").doesNotExist())
                .andReturn().getResponse().getCookie(SessionCookieSupport.COOKIE_NAME);
        String email = user + "@example.test";
        mvc.perform(withCsrf(put("/api/v1/auth/me")).cookie(session).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("displayName", "修改后的姓名", "email", email.toUpperCase(),
                        "roleLabels", java.util.List.of("系统管理员"), "organizationScopeLabel", "伪造范围"))))
                .andExpect(jsonPath("$.data.roleLabels[0]").value("集团"))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("全国"))
                .andExpect(jsonPath("$.data.permissions").doesNotExist())
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.displayName").value("修改后的姓名"))
                .andExpect(jsonPath("$.data.email").value(email)).andExpect(jsonPath("$.data.roleCodes[0]").value("GROUP_REVIEWER"));
        jdbc.update("INSERT INTO identity_user_account (id,login_name,display_name,enabled,email) VALUES (UUID_TO_BIN(?),?,'其他用户',true,?)",
                UUID.randomUUID().toString(), "other-" + user, "other-" + email);
        mvc.perform(withCsrf(put("/api/v1/auth/me")).cookie(session).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("displayName", "不应保存", "email", "other-" + email))))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/v1/auth/me").cookie(session)).andExpect(jsonPath("$.data.displayName").value("修改后的姓名"))
                .andExpect(jsonPath("$.data.roleLabels[0]").value("集团"))
                .andExpect(jsonPath("$.data.organizationScopeLabel").value("全国"));
    }

    @Test void bootstrapsAdministratorIdempotentlyWithoutOverwritingPassword() throws Exception {
        String before = jdbc.queryForObject("SELECT password_hash FROM identity_user_account WHERE login_name='bootstrap-admin'", String.class);
        bootstrap.initialize();
        assertThat(jdbc.queryForObject("SELECT password_hash FROM identity_user_account WHERE login_name='bootstrap-admin'", String.class)).isEqualTo(before);
        assertThat(passwords.matches("bootstrap-test-password", before)).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE event_type='IDENTITY_ADMIN_BOOTSTRAPPED'", Integer.class)).isEqualTo(1);
    }

    private String credentials(String value) throws Exception {
        return json.writeValueAsString(java.util.Map.of("loginName", login, "password", value));
    }
    private Cookie login(String value) throws Exception {
        var response = mvc.perform(withCsrf(post("/api/v1/auth/sessions")).contentType(MediaType.APPLICATION_JSON)
                .content(credentials(value))).andExpect(status().isCreated()).andReturn().getResponse();
        assertThat(response.getHeader("Set-Cookie")).contains("HttpOnly", "SameSite=Lax");
        assertThat(response.getContentAsString()).doesNotContain("passwordHash", "token", "credentialVersion");
        return response.getCookie(SessionCookieSupport.COOKIE_NAME);
    }
    @Test void ordinaryAuthenticatedRequestsKeepCsrfStableAcrossParallelPageReads() throws Exception {
        var session=login(password);
        var issued=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn().getResponse();
        var cookie=issued.getCookie("XSRF-TOKEN");
        var token=json.readTree(issued.getContentAsString()).path("data").path("token").asText();
        assertThat(cookie).isNotNull();
        for(int i=0;i<3;i++) {
            var read=mvc.perform(get("/api/v1/auth/me").cookie(session,cookie)).andExpect(status().isOk()).andReturn().getResponse();
            assertThat(read.getHeaders("Set-Cookie")).noneMatch(value->value.startsWith("XSRF-TOKEN="));
        }
        mvc.perform(put("/api/v1/auth/me").cookie(session,cookie).header("X-XSRF-TOKEN",token).contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"稳定令牌测试\",\"email\":null}")).andExpect(status().isOk());
        mvc.perform(put("/api/v1/auth/me").cookie(session,cookie).contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"无令牌\",\"email\":null}")).andExpect(status().isForbidden());
    }

    private MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder) throws Exception {
        var response = mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn().getResponse();
        var token = json.readTree(response.getContentAsString()).path("data").path("token").asText();
        return builder.cookie(response.getCookie("XSRF-TOKEN")).header("X-XSRF-TOKEN", token);
    }
}
