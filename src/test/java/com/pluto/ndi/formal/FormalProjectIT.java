package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.mapper.FormalMergeMapper;
import com.pluto.ndi.formal.dto.FormalBatch.Confirm;
import com.pluto.ndi.formal.service.ConversionLedger;
import com.pluto.ndi.formal.service.FormalBatchService;
import com.pluto.ndi.formal.service.FormalRevenueBackfillService;
import com.pluto.ndi.formal.service.FormalRevenueSyncService;
import com.pluto.ndi.formal.service.FormalRevenueSyncService.SyncOutcome;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class FormalProjectIT extends ApplicationMySqlIT {
    @Nested
    class DeletionPreview {
        private static final String URL = "/api/v1/formal-projects/delete-preview";
        private static final String MATCH = "?keyword=MATCH";

        private String token(UUID actor) throws Exception {
            var response = preview(actor, MATCH).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.token").isNotEmpty()).andReturn().getResponse();
            return json.readTree(response.getContentAsByteArray()).at("/data/token").asText();
        }

        private org.springframework.test.web.servlet.ResultActions execute(UUID actor, String params, String body)
                throws Exception {
            return MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(post("/api/v1/formal-projects/delete-filtered" + params)
                            .header("X-NDI-Actor-Id", actor).contentType("application/json").content(body));
        }

        private String confirmed(String token) throws Exception {
            return json.writeValueAsString(Map.of("confirmation", "确认删除", "token", token));
        }

        @Test void deletesAllMatchesOnceAndAuditsFilter() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var first = project(province, "MATCH-A");
            project(province, "MATCH-B");
            project(province, "OTHER");
            var linked = opportunity(admin, province);
            jdbc.update("UPDATE formal_project SET opportunity_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    linked.toString(), first.toString());
            jdbc.update("UPDATE formal_project SET sign_date=MAKEDATE(?,1)", service.kpi(admin).year());
            assertEquals(3, service.kpi(admin).projectCount());
            var filter = new FormalData.Filter("MATCH", null, null, null, null, null, null, null, null);
            assertEquals(2, service.list(admin, filter, 0, 1).totalPages());
            var body = confirmed(token(admin));
            execute(admin, MATCH, body).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.deleted").value(2));
            execute(admin, MATCH, body).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_PREVIEW_EXPIRED"));
            assertEquals(0, service.list(admin, filter, 0, 1).totalElements());
            assertEquals(1, service.kpi(admin).projectCount());
            assertEquals(linked.toString(), jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(opportunity_id) FROM formal_project WHERE id=UUID_TO_BIN(?)",
                    String.class, first.toString()));
            assertEquals(0, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event WHERE resource_type='FORMAL_PROJECT' AND event_type='DELETE'
                    """, Integer.class));
            assertEquals(2, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM formal_project WHERE ref_no LIKE 'MATCH%' AND deleted_at IS NOT NULL
                    """, Integer.class));
            assertEquals(1, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM formal_project WHERE ref_no='OTHER' AND deleted_at IS NULL
                    """, Integer.class));
            assertEquals(1, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event WHERE actor_id=UUID_TO_BIN(?)
                      AND event_type='FORMAL_FILTERED_DELETED' AND detail->>'$.filter.keyword'='MATCH'
                      AND detail->>'$.deleted'='2'
                    """, Integer.class, admin.toString()));
        }

        @Test void validatesActorFilterAndExactConfirmationBeforeTakingTicket() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            project(service.reference(admin).provinces().getFirst().id(), "MATCH-A");
            var body = confirmed(token(admin));
            execute(user("GROUP_REVIEWER", null), MATCH, "{").andExpect(status().isForbidden());
            execute(user("SYSTEM_ADMIN", null), MATCH, body).andExpect(status().isConflict());
            execute(admin, "?keyword=OTHER", body).andExpect(status().isConflict());
            execute(admin, "", body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detail").value("请至少应用一个有效筛选条件"));
            execute(admin, MATCH, confirmed("made-up")).andExpect(status().isConflict());
            for (var invalid : List.of("", "{", "{}", confirmed(" "), body + "{}", body.replace("确认删除", "确认删除 "))) {
                execute(admin, MATCH, invalid).andExpect(status().isBadRequest());
            }
            for (var key : List.of("projects:view", "projects:delete")) {
                jdbc.update("""
                        UPDATE identity_role_permission_grant SET deleted_at=NOW()
                        WHERE role_code='SYSTEM_ADMIN' AND permission_key=?
                        """, key);
                execute(admin, MATCH, body).andExpect(status().isForbidden());
                jdbc.update("""
                        UPDATE identity_role_permission_grant SET deleted_at=NULL
                        WHERE role_code='SYSTEM_ADMIN' AND permission_key=?
                        """, key);
            }
            execute(admin, MATCH, body).andExpect(status().isOk());
        }

        @Test void onlyOneConcurrentRequestConsumesTicket() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            project(service.reference(admin).provinces().getFirst().id(), "MATCH-A");
            var body = confirmed(token(admin));
            var gate = new java.util.concurrent.CyclicBarrier(2);
            try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
                java.util.concurrent.Callable<Integer> attempt = () -> {
                    gate.await(10, java.util.concurrent.TimeUnit.SECONDS);
                    return execute(admin, MATCH, body).andReturn().getResponse().getStatus();
                };
                var results = pool.invokeAll(List.of(attempt, attempt));
                assertEquals(java.util.Set.of(200, 409), java.util.Set.of(results.getFirst().get(), results.getLast().get()));
            }
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM formal_approval WHERE kind='DELETE'", Integer.class));
        }

        @Test void equalCountSwapAndLateAliasRejectWholeBatch() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var first = project(province, "MATCH-A");
            project(province, "MATCH-B");
            var body = confirmed(token(admin));
            new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
                jdbc.update("UPDATE formal_project SET ref_no='OTHER' WHERE id=UUID_TO_BIN(?)", first.toString());
                project(province, "MATCH-C");
            });
            execute(admin, MATCH, body).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_PREVIEW_EXPIRED"));
            var next = confirmed(token(admin));
            jdbc.update("""
                    INSERT INTO formal_ref_alias(id,ref_no,owner_id,created_at)
                    SELECT UUID_TO_BIN(UUID()),'OLD',id,NOW() FROM formal_project WHERE ref_no='MATCH-C'
                    """);
            execute(admin, MATCH, next).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_CONFLICT"));
            assertNoDeletion();
        }

        private void assertNoDeletion() {
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM formal_project WHERE deleted_at IS NOT NULL", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM formal_approval WHERE kind='DELETE'", Integer.class));
            assertEquals(0, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event WHERE resource_type IN ('FORMAL_PROJECT','FORMAL_APPROVAL')
                    """, Integer.class));
        }

        @Test void failureOnSecondUpdateRollsBackFirstAndConsumesTicket() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var a = project(province, "MATCH-A");
            var b = project(province, "MATCH-B");
            var second = a.compareTo(b) < 0 ? b : a;
            jdbc.update("UPDATE formal_project SET manual_revision=? WHERE id=UUID_TO_BIN(?)",
                    Long.MAX_VALUE, second.toString());
            var body = confirmed(token(admin));
            execute(admin, MATCH, body).andExpect(status().isInternalServerError());
            assertNoDeletion();
            execute(admin, MATCH, body).andExpect(status().isConflict());
        }

        @Test void batchAuditConstraintFailureRollsBackDeletesApprovalsAndIndividualAudits() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            project(province, "MATCH-A");
            project(province, "MATCH-B");
            var body = confirmed(token(admin));
            var writer = (org.springframework.aop.framework.Advised)
                    webContext.getBean(com.pluto.ndi.shared.audit.AuditWriter.class);
            // Exercise the real NOT NULL constraint only on this actor's final audit insert.
            org.aopalliance.intercept.MethodInterceptor fault = invocation -> {
                var args = invocation.getArguments();
                if (args.length == 5 && admin.equals(args[0]) && "FORMAL_FILTERED_DELETED".equals(args[3])) {
                    assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM formal_project WHERE deleted_at IS NOT NULL", Integer.class));
                    args[3] = null;
                }
                return invocation.proceed();
            };
            writer.addAdvice(fault);
            try {
                execute(admin, MATCH, body).andExpect(status().isInternalServerError());
            } finally {
                writer.removeAdvice(fault);
            }
            assertNoDeletion();
            execute(admin, MATCH, body).andExpect(status().isConflict());
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings = {"add", "remove", "version", "completed", "pending", "revoke"})
        void rechecksFullPredicateAndAccessAfterActualLockWait(String change) throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var id = project(province, "MATCH-A").toString();
            project(province, "MATCH-B");
            var body = confirmed(token(admin));
            try (var pool = java.util.concurrent.Executors.newSingleThreadExecutor()) {
                var request = new TransactionTemplate(transactionManager).execute(tx -> {
                    jdbc.queryForObject("SELECT 1 FROM formal_project WHERE id=UUID_TO_BIN(?) FOR UPDATE", Integer.class, id);
                    var waiting = pool.submit(() -> execute(admin, MATCH, body));
                    awaitRowWait();
                    switch (change) {
                        case "add" -> project(province, "MATCH-C");
                        case "remove" -> jdbc.update("UPDATE formal_project SET ref_no='OTHER' WHERE id=UUID_TO_BIN(?)", id);
                        case "version" -> jdbc.update("UPDATE formal_project SET version_no=version_no+1 WHERE id=UUID_TO_BIN(?)", id);
                        case "completed" -> jdbc.update("UPDATE formal_project SET revenue_status='计收完成' WHERE id=UUID_TO_BIN(?)", id);
                        case "pending" -> pending(admin, id);
                        case "revoke" -> jdbc.update("""
                                UPDATE identity_role_permission_grant SET deleted_at=NOW()
                                WHERE role_code='SYSTEM_ADMIN' AND permission_key='projects:delete'
                                """);
                        default -> fail(change);
                    }
                    return waiting;
                });
                var result = request.get(15, java.util.concurrent.TimeUnit.SECONDS);
                if ("revoke".equals(change)) result.andExpect(status().isForbidden());
                else result.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("FORMAL_PREVIEW_EXPIRED"))
                        .andExpect(jsonPath("$.detail").value("预检已失效或命中记录有变化，请重新预检"));
            }
            assertNoDeletion();
        }

        private void awaitRowWait() {
            var connection = jdbc.queryForObject("SELECT CONNECTION_ID()", Long.class);
            var observer = new JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource(
                    MYSQL.getJdbcUrl(), "root", MYSQL.getPassword()));
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(10)).until(() ->
                    observer.queryForObject("""
                            SELECT EXISTS(SELECT 1 FROM performance_schema.data_lock_waits w
                              JOIN performance_schema.threads t ON t.thread_id=w.blocking_thread_id
                              WHERE t.processlist_id=?)
                            """, Boolean.class, connection));
        }

        private void pending(UUID admin, String id) {
            var ticket = UUID.randomUUID().toString();
            jdbc.update("""
                    INSERT INTO formal_approval(id,kind,status,applicant_id,submitted_at)
                    VALUES(UUID_TO_BIN(?),'EDIT','PENDING',UUID_TO_BIN(?),UTC_TIMESTAMP())
                    """, ticket, admin.toString());
            jdbc.update("""
                    INSERT INTO formal_approval_item(approval_id,row_no,action_code,project_id,ref_type,ref_no)
                    VALUES(UUID_TO_BIN(?),1,'EDIT',UUID_TO_BIN(?),'CONTRACT','MATCH-A')
                    """, ticket, id);
        }

        private UUID project(UUID province, String ref) {
            var id = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO formal_project(id,ref_type,ref_no,source_org,source_province,province_id,
                        unified_name,industry_code,sign_date,contract_amount,net5g,gewu,big_data,wangwu,
                        revenue_years,created_by,created_at,updated_by,updated_at)
                    VALUES(UUID_TO_BIN(?),'CONTRACT',?,'公司','省',UUID_TO_BIN(?),'项目',
                        (SELECT MIN(industry_code) FROM project_industry_reference),'2025-02-01',1,0,1,0,0,
                        JSON_ARRAY(2026),UUID_TO_BIN(UUID()),NOW(),UUID_TO_BIN(UUID()),NOW())
                    """, id.toString(), ref, province.toString());
            return id;
        }

        @Test void allTenFiltersMatchListAcrossPages() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var provinces = service.reference(admin).provinces();
            var province = provinces.getFirst().id();
            project(province, "MATCH-A");
            project(province, "MATCH-B");
            project(provinces.getLast().id(), "MATCH-C");
            project(province, "OTHER");
            var industry = jdbc.queryForObject("SELECT MIN(industry_code) FROM project_industry_reference", String.class);
            var params = "?keyword=MATCH&provinceId=" + province + "&industryCode=" + industry
                    + "&benchmark=false&attributionConflict=false&signYear=2025&revenueYear=2026"
                    + "&numberStatus=CONTRACT&products=NET5G&products=GEWU&revenueStatus=未计收";
            MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(get("/api/v1/formal-projects" + params + "&size=1").header("X-NDI-Actor-Id", admin))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalPages").value(2))
                    .andExpect(jsonPath("$.data.totalElements").value(2));
            preview(admin, params).andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(2))
                    .andExpect(jsonPath("$.data.token").isNotEmpty()).andExpect(jsonPath("$.data.expiresAt").isNotEmpty());
            preview(admin, "?keyword=NONE").andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(0))
                    .andExpect(jsonPath("$.data.token").doesNotHaveJsonPath())
                    .andExpect(jsonPath("$.data.expiresAt").doesNotHaveJsonPath());
        }

        @Test void aliasBlocksOnlyAfterOverlappingRestrictionsHaveBeenReported() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var id = project(province, "MATCH-A").toString();
            project(province, "MATCH-B");
            jdbc.update("""
                    INSERT INTO formal_ref_alias(id,ref_no,owner_id,created_at)
                    VALUES(UUID_TO_BIN(UUID()),'OLD',UUID_TO_BIN(?),NOW())
                    """, id);
            preview(admin, MATCH).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_CONFLICT"));
            pending(admin, id);
            jdbc.update("UPDATE formal_project SET revenue_status='计收完成' WHERE id=UUID_TO_BIN(?)", id);
            preview(admin, MATCH).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.total").value(2)).andExpect(jsonPath("$.data.completed").value(1))
                    .andExpect(jsonPath("$.data.pending").value(1))
                    .andExpect(jsonPath("$.data.token").doesNotHaveJsonPath())
                    .andExpect(jsonPath("$.data.expiresAt").doesNotHaveJsonPath());
        }

        @Test void narrowerDeleteScopeRejectsEntireVisibleSet() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var provinces = service.reference(admin).provinces();
            var actor = user("PROVINCE_REPORTER", provinces.getFirst().id());
            jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'SYSTEM_ADMIN')", actor.toString());
            jdbc.update("INSERT INTO identity_role_permission_grant VALUES('PROVINCE_REPORTER','projects:delete',NULL)");
            project(provinces.getFirst().id(), "MATCH-A");
            project(provinces.getLast().id(), "MATCH-B");
            var body = confirmed(token(actor));
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NOW()
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='projects:delete'
                    """);
            preview(actor, "?keyword=MATCH-A").andExpect(status().isOk());
            preview(actor, MATCH).andExpect(status().isForbidden());
            execute(actor, MATCH, body).andExpect(status().isForbidden());
            assertNoDeletion();
        }

        private org.springframework.test.web.servlet.ResultActions preview(UUID actor, String params) throws Exception {
            return MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(post(URL + params).header("X-NDI-Actor-Id", actor));
        }

        @Test void liveAuthorizationPrecedesParsing() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            preview(admin, "?keyword=").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detail").value("请至少应用一个有效筛选条件"));
            preview(user("GROUP_REVIEWER", null), "?benchmark=bad").andExpect(status().isForbidden());
            for (var key : List.of("projects:view", "projects:delete")) {
                jdbc.update("""
                        UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                        WHERE role_code='SYSTEM_ADMIN' AND permission_key=?
                        """, key);
                preview(admin, "?benchmark=bad").andExpect(status().isForbidden());
                jdbc.update("""
                        UPDATE identity_role_permission_grant SET deleted_at=NULL
                        WHERE role_code='SYSTEM_ADMIN' AND permission_key=?
                        """, key);
            }
        }
    }
    @Nested
    class Batch extends FormalBatchScenarios {}

    @Autowired FormalMergeMapper merges;
    @Autowired FormalService service;
    @Autowired FormalBatchService batchService;
    @Autowired ConversionLedger conversionLedger;
    @Autowired FormalRevenueSyncService revenueSync;
    @Autowired FormalRevenueBackfillService backfillService;
    @Autowired PlatformTransactionManager transactionManager;
    @Autowired WebApplicationContext webContext;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    private UUID opportunity(UUID admin, UUID province) {
        UUID opportunityId = UUID.randomUUID();
        var city = service.reference(admin).cities().stream()
                .filter(c -> c.provinceId().equals(province)).findFirst().orElseThrow();
        jdbc.update("""
                INSERT INTO project_project (
                    id, project_code, province_id, city_id, project_name, customer_name, customer_need,
                    total_amount, current_stage_code, city_account_manager_name, version_no,
                    created_by, created_at, updated_by, updated_at, attribution_month,
                    contract_no, construction_content_raw
                ) VALUES (
                    UUID_TO_BIN(?), ?, UUID_TO_BIN(?), UUID_TO_BIN(?), '商机转签项目名', '测试客户', '客户需求',
                    10, 'SCHEME', '经理', 0,
                    UUID_TO_BIN(?), UTC_TIMESTAMP(), UUID_TO_BIN(?), UTC_TIMESTAMP(), '2026-06-01',
                    'MERGE-CONV-01', '场景'
                )
                """, opportunityId.toString(), "OPP-" + opportunityId,
                province.toString(), city.id().toString(), admin.toString(), admin.toString());

        return opportunityId;
    }

    private void assertRegion(UUID project,UUID province,UUID city) {
        var row=jdbc.queryForMap("""
                SELECT BIN_TO_UUID(source_province_id) sp,BIN_TO_UUID(source_city_id) sc
                FROM formal_project WHERE id=UUID_TO_BIN(?)
                """,project.toString());
        assertEquals(java.util.Objects.toString(province,null),row.get("sp"));
        assertEquals(java.util.Objects.toString(city,null),row.get("sc"));
    }

    @Nested
    class RegionAccess {
        private static final String URL="/api/v1/formal-projects";
        private static final String HEADER="X-NDI-Actor-Id";
        private UUID admin,gd,gz,js,provinceActor,cityActor;
        private org.springframework.test.web.servlet.MockMvc mvc;

        @org.junit.jupiter.api.BeforeEach void setup() {
            admin=user("SYSTEM_ADMIN",null);
            var ref=service.reference(admin);
            gd=ref.provinces().stream().filter(p->p.name().equals("广东省")).findFirst().orElseThrow().id();
            js=ref.provinces().stream().filter(p->p.name().equals("江苏省")).findFirst().orElseThrow().id();
            gz=ref.cities().stream().filter(c->c.name().equals("广州市")).findFirst().orElseThrow().id();
            provinceActor=user("PROVINCE_REPORTER",gd);
            cityActor=user("CITY_REPORTER",gd);
            jdbc.update("UPDATE identity_user_account SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    gz.toString(),cityActor.toString());
            mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain",jakarta.servlet.Filter.class)).build();
        }

        private String body(String number,UUID owner,UUID city,String org) throws Exception {
            var data=json.createObjectNode().put("action","CREATE").put("version",0)
                    .put("refNo",number).put("unifiedName",number).put("provinceId",owner.toString())
                    .put("sourceProvince","广东").put("sourceOrg",org).put("contractAmount",10)
                    .put("signDate","2026-01-01");
            if (city!=null) data.put("cityId",city.toString());
            data.putObject("products").put("gewu",8);
            return json.writeValueAsString(data);
        }

        private UUID create(String body) throws Exception {
            return service.save(admin,null,json.readValue(body,FormalWrite.class)).projectId();
        }

        @Test void sourceOnlyIsReadableButCannotEditOrStartAnApproval() throws Exception {
            String body=body("REG-A",js,null,"中国联通广东省广州市分公司");
            var id=create(body);
            assertRegion(id,gd,gz);
            int tickets=jdbc.queryForObject("SELECT COUNT(*) FROM formal_approval",Integer.class);
            for (var actor : List.of(provinceActor,cityActor)) {
                mvc.perform(get(URL).header(HEADER,actor)).andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.totalElements").value(1))
                        .andExpect(jsonPath("$.data.items[0].canEdit").value(false))
                        .andExpect(jsonPath("$.data.items[0].canEditNumber").value(false));
                mvc.perform(get(URL+"/"+id).header(HEADER,actor)).andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.canEdit").value(false))
                        .andExpect(jsonPath("$.data.canEditNumber").value(false))
                        .andExpect(jsonPath("$.data.sourceProvinceId").doesNotExist())
                        .andExpect(jsonPath("$.data.sourceCityId").doesNotExist());
                mvc.perform(post(URL+"/check-conflict").header(HEADER,actor).contentType("application/json").content(body))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.data.existing.canEdit").value(false));
                var bytes=mvc.perform(get(URL+"/export").header(HEADER,actor)).andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsByteArray();
                try (var book=new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
                    assertEquals(1,book.getSheetAt(0).getLastRowNum());
                }
                for (String payload : List.of(body,body.replace("REG-A","REG-X")))
                    mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(URL+"/"+id)
                            .header(HEADER,actor).contentType("application/json").content(payload)).andExpect(status().isForbidden());
                mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch(URL+"/"+id+"/unified-name")
                        .header(HEADER,actor).contentType("application/json")
                        .content(json.writeValueAsBytes(new FormalData.Rename(0L,"锁名")))).andExpect(status().isForbidden());
                mvc.perform(post("/api/v1/benchmarks/assign").header(HEADER,actor).contentType("application/json")
                        .content(json.writeValueAsBytes(Map.of("benchmark",true,"targets",List.of(
                                Map.of("entityType","FORMAL","id",id,"version",0)))))).andExpect(status().isForbidden());
                mvc.perform(post(URL+"/batch-delete").header(HEADER,actor).contentType("application/json")
                        .content(json.writeValueAsBytes(List.of(new FormalWrite.Target(id,0L))))).andExpect(status().isForbidden());
                mvc.perform(post(URL+"/governance/negative-net/"+id+"/recalculate").header(HEADER,actor))
                        .andExpect(status().isForbidden());
                assertEquals(service.kpi(admin),service.kpi(actor));
            }
            assertEquals(tickets,jdbc.queryForObject("SELECT COUNT(*) FROM formal_approval",Integer.class));
            assertEquals(0L,service.detail(admin,id).get("version"));
            service.save(admin,id,json.readValue(body.replace("中国联通广东省广州市分公司","省本部"),FormalWrite.class));
            assertRegion(id,gd,null);
            mvc.perform(get(URL+"/"+id).header(HEADER,cityActor)).andExpect(status().isForbidden());
        }

        @Test void unionDeduplicatesAndFiltersBeforePaging(@Autowired com.pluto.ndi.formal.service.FormalGewuReport report)
                throws Exception {
            create(body("BOTH",gd,gz,"广州"));
            create(body("OWNER",gd,gz,"南京").replace("广东","江苏"));
            create(body("OTHER",js,null,"南京").replace("广东","江苏"));
            create(body("PROV",js,null,"深圳"));
            var source=create(body("SOURCE",js,null,"广州"));
            jdbc.update("UPDATE formal_project SET attribution_conflict=1 WHERE id=UUID_TO_BIN(?)",source.toString());
            mvc.perform(get(URL).header(HEADER,cityActor).param("size","1")).andExpect(jsonPath("$.data.totalElements").value(3));
            mvc.perform(get(URL).header(HEADER,provinceActor)).andExpect(jsonPath("$.data.totalElements").value(4));
            mvc.perform(get(URL).header(HEADER,admin)).andExpect(jsonPath("$.data.totalElements").value(5));
            mvc.perform(get(URL+"/governance/overview").header(HEADER,cityActor))
                    .andExpect(jsonPath("$.data.counts.attributionConflict").value(1));
            assertEquals(3,report.load(cityActor,2026).contracts().size());
        }

        @Test void sourceReadDoesNotExpandOpportunityLinks() throws Exception {
            var id=create(body("REG-LINK",js,null,"广州"));
            var opportunity=opportunity(admin,js);
            jdbc.update("UPDATE formal_project SET opportunity_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    opportunity.toString(),id.toString());
            assertEquals(1,((List<?>)service.detail(admin,id).get("linkedOpportunities")).size());
            assertEquals(List.of(),service.detail(cityActor,id).get("linkedOpportunities"));
            new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                    assertTrue(conversionLedger.linked(cityActor,opportunity).isEmpty()));
        }

        @Test void importCannotMoveSourceOnlyProjectIntoWritersScope() throws Exception {
            var id=create(body("REG-IMPORT",js,null,"广州"));
            var out=new ByteArrayOutputStream();
            try (var book=new XSSFWorkbook(new ByteArrayInputStream(batchService.template(cityActor)))) {
                var row=book.getSheetAt(0).createRow(1);
                String[] data={"补录","REG-IMPORT","","广州","广东","广东省","广州市","","","","","","","10","","5"};
                for (int i=0;i<data.length;i++) row.createCell(i).setCellValue(data[i]);
                book.write(out);
            }
            var draft=batchService.preview(cityActor,out.toByteArray());
            assertTrue(draft.rows().getFirst().errors().isEmpty());
            var confirm=new Confirm(0L,List.of(new FormalBatch.Choice(2,"OVERWRITE")));
            mvc.perform(post(URL+"/imports/"+draft.id()+"/confirm").header(HEADER,cityActor)
                    .contentType("application/json").content(json.writeValueAsBytes(confirm))).andExpect(status().isForbidden());
            assertEquals(js,service.detail(admin,id).get("provinceId"));
            assertEquals(false,service.detail(admin,id).get("pendingApproval"));
        }

        @Test void sourceCityCanSupplementPureAutoOnlyIntoOwnCity() throws Exception {
            insertEffectiveRevenue(admin,"2026-05",js,false,"AUTO-CITY","C1","数字化",null,
                    "格物平台","自动项目","广东","广州分公司",BigDecimal.ONE,js,Instant.now());
            var id=revenueSync.syncByRef(admin,"CONTRACT","AUTO-CITY").projectId();
            assertRegion(id,gd,gz);
            assertNull(service.detail(cityActor,id).get("cityId"));
            assertEquals(false,service.detail(cityActor,id).get("canEdit"));
            mvc.perform(post(URL).header(HEADER,cityActor).contentType("application/json")
                    .content(body("AUTO-CITY",js,null,"广州"))).andExpect(status().isForbidden());
            var result=service.save(cityActor,null,json.readValue(body("AUTO-CITY",gd,gz,"广州"),FormalWrite.class));
            assertEquals("PENDING",result.status());
            service.decide(admin,result.approvalId(),new Decision(0L,"APPROVED",null));
            assertEquals(gz,service.detail(cityActor,id).get("cityId"));
            assertRegion(id,gd,gz);
        }
    }

    @Nested
    class MergePreview {
        @Test void confirmedAliasesPruneDepartedPairsEvenWhileMerged() throws Exception {
            var actor=user("SYSTEM_ADMIN",null);
            var provinces=service.reference(actor).provinces();
            UUID home=provinces.getFirst().id(), other=provinces.getLast().id();
            var target=automatic(actor,home,"TARGET");
            var source=automatic(actor,home,"SOURCE");
            var governance=webContext.getBean(com.pluto.ndi.formal.service.FormalGovernanceService.class);
            UUID foreign=null;
            for (String ref : List.of("TARGET","SOURCE")) {
                foreign=insertEffectiveRevenue(actor,"2026-03",other,false,ref,"C2","数字化",null,
                        "格物平台","补收","测试省","公司",BigDecimal.ONE,other,Instant.now());
                var id=revenueSync.syncByRef(actor,"CONTRACT",ref).projectId();
                assertTrue(governance.resolve(actor,id,home).cleared());
            }
            submit(actor,target,source).andExpect(status().isOk());
            var merge=latest(actor);
            assertEquals(true,service.detail(actor,target).get("attributionConflict"));
            jdbc.update("UPDATE revenue_entry SET recognized_amount=0 WHERE id=UUID_TO_BIN(?)",foreign.toString());
            revenueSync.syncByRef(actor,"CONTRACT","SOURCE");
            assertEquals(false,service.detail(actor,target).get("attributionConflict"));
            jdbc.update("UPDATE revenue_entry SET recognized_amount=1 WHERE id=UUID_TO_BIN(?)",foreign.toString());
            backfillService.triggerManual(actor);
            assertEquals(true,service.detail(actor,target).get("attributionConflict"));
            undo(actor,merge).andExpect(status().isOk());
            assertEquals(false,service.detail(actor,target).get("attributionConflict"));
            assertEquals(true,service.detail(actor,source).get("attributionConflict"));
        }

        @Test void repeatedTargetRequiresReverseOrderAndManualEditBlocks() throws Exception {
            var actor=user("GROUP_REVIEWER",null);
            var p=service.reference(actor).provinces().getFirst().id();
            var a=automatic(actor,p,"AA");
            var b=automatic(actor,p,"BB");
            var c=automatic(actor,p,"CC");
            submit(actor,b,a).andExpect(status().isOk());
            var first=latest(actor);
            submit(user("PROVINCE_REPORTER",p),b,c).andExpect(status().isOk());
            undo(actor,first).andExpect(status().isConflict());
            var ticket=service.tickets(actor,"inbox",0,20).items().getFirst();
            service.decide(actor,ticket.id(),new Decision(0L,"APPROVED",null));
            undo(actor,first).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SUBSEQUENT_MERGE"));
            undo(actor,latest(actor)).andExpect(status().isOk());
            service.rename(actor,b,new FormalData.Rename((Long)service.detail(actor,b).get("version"),"人工调整"));
            history(actor,"?status=MERGED").andExpect(jsonPath("$.data.items[0].rollbackBlockCode").value("TARGET_MANUALLY_EDITED"))
                    .andExpect(jsonPath("$.data.items[0].snapshot.before.target.unifiedName").value("BB"));
            undo(actor,first).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TARGET_MANUALLY_EDITED"));
            assertEquals(b,revenueSync.syncByRef(actor,"CONTRACT","AA").projectId());
        }

        @Test void historyScopeTimeAndRollbackAtomicity() throws Exception {
            var actor=user("SYSTEM_ADMIN",null);
            var provinces=service.reference(actor).provinces();
            var p=provinces.getFirst().id();
            var a=automatic(actor,p,"AA");
            var b=automatic(actor,provinces.getLast().id(),"BB");
            jdbc.update("UPDATE formal_project SET contract_amount=5,net5g=5,gewu=0,big_data=0,wangwu=0 WHERE id=UUID_TO_BIN(?)",a.toString());
            submit(actor,b,a).andExpect(status().isOk());
            var first=latest(actor);
            history(user("PROVINCE_REPORTER",p),"").andExpect(jsonPath("$.data.totalElements").value(0));
            var time=json.readTree(history(actor,"?province="+p).andReturn().getResponse().getContentAsByteArray())
                    .at("/data/items/0/appliedAt").asText();
            assertTrue(Instant.parse(time).isAfter(Instant.now().minusSeconds(120)),time);
            history(actor,"?appliedFrom="+time).andExpect(jsonPath("$.data.totalElements").value(1));
            history(actor,"?appliedTo="+time).andExpect(jsonPath("$.data.totalElements").value(0));
            jdbc.update("DELETE FROM revenue_entry WHERE contract_no='AA'");
            new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
                try { undo(actor,first).andExpect(status().isOk()); }
                catch (Exception ex) { throw new AssertionError(ex); }
                tx.setRollbackOnly();
            });
            assertEquals(first,latest(actor));
            assertThrows(BusinessException.class,()->service.detail(actor,a));
            undo(actor,first).andExpect(status().isOk()).andExpect(jsonPath("$.data.sources[0].revenueEntryCount").value(0))
                    .andExpect(jsonPath("$.data.sources[0].contractAmount").value("5.00"))
                    .andExpect(jsonPath("$.data.target.contractAmount").doesNotExist())
                    .andExpect(jsonPath("$.data.target.attributionConflict").value(false));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE resource_type='FORMAL_PROJECT_MERGE' AND event_type='ROLLBACK'",Integer.class));
        }

        @Test void concurrentRollbackOnlySucceedsOnce() throws Exception {
            var actor=user("SYSTEM_ADMIN",null);
            var p=service.reference(actor).provinces().getFirst().id();
            submit(actor,automatic(actor,p,"AA"),automatic(actor,p,"BB")).andExpect(status().isOk());
            var id=latest(actor);
            var barrier=new java.util.concurrent.CyclicBarrier(2);
            try (var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
                var results=List.of(1,2).stream().map(i -> pool.submit(() -> {
                    barrier.await(10,java.util.concurrent.TimeUnit.SECONDS);
                    return undo(actor,id).andReturn().getResponse().getStatus();
                })).toList();
                assertEquals(java.util.Set.of(200,409),java.util.Set.of(results.getFirst().get(),results.getLast().get()));
            }
        }

        private org.springframework.test.web.servlet.ResultActions history(UUID actor,String params) throws Exception {
            return MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(get("/api/v1/formal-projects/merges"+params).header("X-NDI-Actor-Id",actor));
        }

        private org.springframework.test.web.servlet.ResultActions undo(UUID actor,String id) throws Exception {
            return MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(post("/api/v1/formal-projects/merges/{id}/rollback",id)
                            .header("X-NDI-Actor-Id",actor).contentType("application/json")
                            .content("{\"reason\":\"误合并\"}"));
        }

        private String latest(UUID actor) throws Exception {
            return new ObjectMapper().readTree(history(actor,"?status=MERGED&size=1").andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsByteArray()).at("/data/items/0/id").asText();
        }

        @Test void reverseChain() throws Exception {
            var actor = user("SYSTEM_ADMIN",null);
            var province = service.reference(actor).provinces().getFirst().id();
            // History also searches UUID-based merge numbers, so use a non-hex contract reference.
            var sourceRef = "CHAIN-AA";
            var a = automatic(actor,province,sourceRef);
            var b = automatic(actor,province,"BB");
            var c = automatic(actor,province,"CC");
            var opp = opportunity(actor,province);
            jdbc.update("UPDATE formal_project SET opportunity_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    opp.toString(),a.toString());
            submit(actor,b,a).andExpect(status().isOk());
            String first = latest(actor);
            submit(actor,c,b).andExpect(status().isOk());
            var original = snapshots();
            assertEquals(2, original.size());
            undo(actor,first).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SUBSEQUENT_MERGE"));
            insertEffectiveRevenue(actor,"2026-03",province,false,sourceRef,"C2","数字化",null,"格物平台",
                    "补收","测试省","公司",new BigDecimal("0.000000000000001"),province,Instant.now());
            assertEquals(c,revenueSync.syncByRef(actor,"CONTRACT",sourceRef).projectId());
            history(actor,"?rollbackable=true").andExpect(jsonPath("$.data.totalElements").value(1))
                    .andExpect(jsonPath("$.data.items[0].snapshot.before.sources[0].refNo").value("BB"))
                    .andExpect(jsonPath("$.data.items[0].aliasRoutedEntryCount").value(1));
            var last = latest(actor);
            history(actor,"?size=1").andExpect(jsonPath("$.data.items[0].snapshot.before.revenues.length()").value(3))
                    .andExpect(jsonPath("$.data.items[0].snapshot.before.opportunities[0].name").value("商机转签项目名"));
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key IN ('revenue:view','opportunities:view')
                    """);
            history(actor,"?size=1").andExpect(jsonPath("$.data.items[0].snapshot.before.revenues.length()").value(0))
                    .andExpect(jsonPath("$.data.items[0].snapshot.after.opportunities.length()").value(0));
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NULL
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key IN ('revenue:view','opportunities:view')
                    """);
            undo(user("PROVINCE_REPORTER",province),last).andExpect(status().isForbidden());
            undo(actor,last).andExpect(status().isOk()).andExpect(jsonPath("$.data.returnedEntryCount").value(1))
                    .andExpect(jsonPath("$.data.sources[0].revenueTotal").value("0.0000000000000000003"));
            undo(actor,last).andExpect(status().isConflict());
            assertEquals(b,revenueSync.syncByRef(actor,"CONTRACT",sourceRef).projectId());
            undo(actor,first).andExpect(status().isOk()).andExpect(jsonPath("$.data.sources[0].revenueTotal").value("0.0000000000000000002"));
            assertEquals(a,revenueSync.syncByRef(actor,"CONTRACT",sourceRef).projectId());
            new TransactionTemplate(transactionManager).executeWithoutResult(tx ->
                    assertEquals(a,conversionLedger.linked(actor,opp).getFirst().get("id")));
            assertEquals(original, snapshots());
            history(actor,"?status=ROLLED_BACK&keyword="+sourceRef)
                    .andExpect(jsonPath("$.data.totalElements").value(1))
                    .andExpect(jsonPath("$.data.items[0].id").value(first))
                    .andExpect(jsonPath("$.data.items[0].rollbackReason").value("误合并"));
        }

        private org.springframework.test.web.servlet.ResultActions submit(UUID actor, UUID target, UUID source)
                throws Exception {
            return MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(post("/api/v1/formal-projects/merges")
                            .header("X-NDI-Actor-Id", actor).contentType("application/json")
                            .content("""
                                {"targetId":"%s","sourceId":"%s","adoptSourceName":false,"mergeReason":"同一项目"}
                                """.formatted(target, source)));
        }

        private org.springframework.test.web.servlet.ResultActions batch(UUID actor, UUID target, List<UUID> ids)
                throws Exception {
            return MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(post("/api/v1/formal-projects/merges")
                            .header("X-NDI-Actor-Id",actor).contentType("application/json")
                            .content(json.writeValueAsString(Map.of("targetId",target,"sourceIds",ids,
                                    "adoptSourceName",false,"mergeReason","批量合并"))));
        }

        @Test void provincialExemptionCannotCoverAnotherProvince() throws Exception {
            var admin=user("SYSTEM_ADMIN",null);
            var provinces=service.reference(admin).provinces();
            var home=provinces.getFirst().id();
            var actor=user("PROVINCE_REPORTER",home);
            jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'GROUP_REVIEWER')",actor.toString());
            jdbc.update("UPDATE approval_policy_rule SET mode='EXEMPT',target_type=NULL WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
            jdbc.update("UPDATE approval_policy_rule SET mode='REQUIRED',target_type='ROLE' WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='GROUP_REVIEWER'");
            jdbc.update("INSERT INTO approval_policy_target VALUES(UUID_TO_BIN(UUID()),'FORMAL_PROJECT','GROUP_REVIEWER','ROLE','SYSTEM_ADMIN',NULL)");
            var ids=List.of(automatic(admin,home,"ONE"),automatic(admin,provinces.getLast().id(),"TWO"));
            batch(actor,automatic(admin,home,"MAIN"),ids).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("PENDING"));
            var ticket=service.tickets(admin,"inbox",0,20).items().getFirst();
            service.decide(admin,ticket.id(),new Decision(0L,"REJECTED","退回"));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_pending_reference",Integer.class));
        }

        @Test void restoresPermanentAndIndirectAliasesAndOpportunityOrigins() throws Exception {
            var admin=user("SYSTEM_ADMIN",null);
            var home=service.reference(admin).provinces().getFirst().id();
            var leaf=automatic(admin,home,"LEAF");
            var roots=java.util.stream.Stream.of("ROOT-1","ROOT-2").map(n->automatic(admin,home,n)).sorted().toList();
            var branch=roots.getLast();
            var target=automatic(admin,home,"MAIN");
            var opp=opportunity(admin,home);
            jdbc.update("UPDATE formal_project SET opportunity_id=UUID_TO_BIN(?),benchmark=1 WHERE id=UUID_TO_BIN(?)",
                    opp.toString(),leaf.toString());
            jdbc.update("""
                    INSERT INTO formal_ref_alias(id,ref_no,owner_id,created_at)
                    VALUES(UUID_TO_BIN(UUID()),'PERMANENT',UUID_TO_BIN(?),UTC_TIMESTAMP(6))
                    """,leaf.toString());
            submit(admin,branch,leaf).andExpect(status().isOk());
            var first=latest(admin);
            batch(admin,target,roots).andExpect(status().isOk());
            var second=latest(admin);
            undo(admin,first).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SUBSEQUENT_MERGE"));
            insertEffectiveRevenue(admin,"2026-03",home,false,"PERMANENT","C2","数字化",null,"格物平台",
                    "补收","测试省","公司",new BigDecimal("20000"),home,Instant.now());
            assertEquals(target,revenueSync.syncByRef(admin,"CONTRACT","PERMANENT").projectId());
            assertEquals(true,service.detail(admin,target).get("benchmark"));
            history(admin,"?size=1").andExpect(jsonPath("$.data.items[0].newAliasEntryCount").value(1))
                    .andExpect(jsonPath("$.data.items[0].sources[1].aliases[1].targetId").value(leaf.toString()));
            undo(admin,second).andExpect(status().isOk()).andExpect(jsonPath("$.data.returnedEntryCount").value(1));
            assertEquals(false,service.detail(admin,target).get("benchmark"));
            assertEquals(branch,revenueSync.syncByRef(admin,"CONTRACT","PERMANENT").projectId());
            assertEquals(branch.toString(),jdbc.queryForObject("SELECT BIN_TO_UUID(project_id) FROM formal_merge_opportunity",String.class));
            undo(admin,first).andExpect(status().isOk());
            assertEquals(leaf,revenueSync.syncByRef(admin,"CONTRACT","PERMANENT").projectId());
            assertEquals(1,jdbc.queryForObject("""
                    SELECT COUNT(*) FROM formal_ref_alias WHERE active_key=1 AND source_id IS NULL
                        AND merge_id IS NULL AND owner_id=UUID_TO_BIN(?)
                    """,Integer.class,leaf.toString()));
        }

        @Test void rejectsPartialRollbackWithoutReleasingAnyEdge() throws Exception {
            var admin=user("SYSTEM_ADMIN",null);
            var home=service.reference(admin).provinces().getFirst().id();
            var target=automatic(admin,home,"MAIN");
            var one=automatic(admin,home,"ONE");
            batch(admin,target,List.of(one,automatic(admin,home,"TWO"))).andExpect(status().isOk());
            MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build()
                    .perform(post("/api/v1/formal-projects/merges/{id}/rollback",latest(admin))
                            .header("X-NDI-Actor-Id",admin).contentType("application/json")
                            .content(json.writeValueAsString(Map.of("reason","部分","sourceIds",List.of(one)))))
                    .andExpect(status().isBadRequest());
            assertEquals(3,service.detail(admin,target).get("revenueEntryCount"));
        }

        @Test void twentySourcesShareOneTicketAndOneReversibleSnapshot() throws Exception {
            var admin=user("SYSTEM_ADMIN",null);
            var home=service.reference(admin).provinces().getFirst().id();
            var actor=user("PROVINCE_REPORTER",home);
            var target=automatic(admin,home,"T");
            var ids=new java.util.ArrayList<UUID>();
            for(int i=0;i<20;i++) ids.add(automatic(admin,home,"S-"+i));
            batch(actor,target,ids).andExpect(status().isOk());
            assertEquals(21,jdbc.queryForObject("SELECT COUNT(*) FROM formal_pending_reference",Integer.class));
            var ticket=service.tickets(admin,"inbox",0,20).items().getFirst().id();
            service.decide(admin,ticket,new Decision(0L,"APPROVED",null));
            assertEquals(21,service.detail(admin,target).get("revenueEntryCount"));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM formal_merge_snapshot",Integer.class));
            history(admin,"?keyword=S-19").andExpect(jsonPath("$.data.items[0].sourceCount").value(20));
            undo(admin,latest(admin)).andExpect(status().isOk()).andExpect(jsonPath("$.data.sources.length()").value(20));
            for (var id:ids) assertEquals(1,service.detail(admin,id).get("revenueEntryCount"));
        }

        @Test void mergeLimitsFrozenAccountsToTheirOrganizationsAndHonorsLaterExemption() throws Exception {
            var admin = user("SYSTEM_ADMIN",null);
            var provinces = service.reference(admin).provinces();
            var home = provinces.getFirst().id();
            var actor = user("PROVINCE_REPORTER",home);
            var outside = user("PROVINCE_REPORTER",provinces.getLast().id());
            var a = automatic(admin,home,"A");
            var b = automatic(admin,home,"B");
            jdbc.update("DELETE FROM approval_policy_target WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
            jdbc.update("UPDATE approval_policy_rule SET target_type='ACCOUNT' WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
            for (var account : List.of(actor,outside))
                jdbc.update("INSERT INTO approval_policy_target VALUES(UUID_TO_BIN(UUID()),'FORMAL_PROJECT','PROVINCE_REPORTER','ACCOUNT',NULL,UUID_TO_BIN(?))",account.toString());
            submit(actor,b,a).andExpect(status().isOk());
            var id = service.tickets(actor,"inbox",0,20).items().getFirst().id();
            jdbc.update("UPDATE approval_policy_rule SET mode='EXEMPT',target_type=NULL WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
            assertEquals(0,service.tickets(outside,"inbox",0,20).totalElements());
            assertThrows(BusinessException.class,()->service.approval(outside,id));
            assertThrows(BusinessException.class,()->service.decide(outside,id,new Decision(0L,"REJECTED","退回")));
            assertThrows(BusinessException.class,()->service.approval(admin,id));
            service.decide(actor,id,new Decision(0L,"REJECTED","退回"));
            submit(actor,b,a).andExpect(status().isOk());
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM formal_project_merge",Integer.class));
        }

        @Test void pendingMergeLifecycle() throws Exception {
            var admin = user("SYSTEM_ADMIN",null);
            var province = service.reference(admin).provinces().getFirst().id();
            var actor = user("PROVINCE_REPORTER",province);
            var a = automatic(admin,province,"AA");
            var b = automatic(admin,province,"BB");
            submit(actor,b,a).andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("PENDING"))
                    .andExpect(jsonPath("$.data.approvalId").isNotEmpty());
            var inbox = service.tickets(admin,"inbox",0,20);
            assertEquals(1,inbox.totalElements());
            var id = inbox.items().getFirst().id();
            assertEquals("MERGE",service.approval(actor,id).type());
            assertFalse(service.approval(admin,id).isBatch());
            for (var project : List.of(a,b)) assertEquals(true,service.detail(admin,project).get("pendingApproval"));
            submit(admin,a,b).andExpect(status().isConflict());
            service.decide(admin,id,new Decision(0L,"REJECTED","退回"));
            for (var project : List.of(a,b)) assertEquals(false,service.detail(admin,project).get("pendingApproval"));
            submit(actor,b,a).andExpect(status().isOk());
            var second = service.tickets(admin,"inbox",0,20).items().getFirst().id();
            insertEffectiveRevenue(admin,"2026-03",province,false,"AA","C2","数字化",null,"格物平台",
                    "补收","测试省","公司",new BigDecimal("20000"),province,Instant.now());
            revenueSync.syncByRef(admin,"CONTRACT","AA");
            var decision = new Decision(0L,"APPROVED",null);
            assertEquals(b,service.decide(admin,second,decision).projectId());
            assertThrows(BusinessException.class,()->service.decide(admin,second,decision));
            assertEquals(3,service.detail(admin,b).get("revenueEntryCount"));
            assertEquals(0,service.tickets(admin,"inbox",0,20).totalElements());
            assertEquals(2,service.tickets(admin,"records",0,20).totalElements());
        }

        @Test void mergeDecisionRechecksBothLocksAndLivePermissions() throws Exception {
            var admin = user("SYSTEM_ADMIN",null);
            var provinces = service.reference(admin).provinces();
            var province = provinces.getFirst().id();
            var actor = user("PROVINCE_REPORTER",province);
            var other = user("PROVINCE_REPORTER",provinces.getLast().id());
            var a = automatic(admin,province,"AA");
            var b = automatic(admin,province,"BB");
            submit(other,a,b).andExpect(status().isForbidden());
            submit(actor,a,b).andExpect(status().isOk());
            var id = service.tickets(actor,"submitted",0,20).items().getFirst().id();
            var decision = new Decision(0L,"APPROVED",null);
            assertThrows(BusinessException.class,()->service.approval(other,id));
            assertThrows(BusinessException.class,()->service.decide(actor,id,decision));
            assertThrows(BusinessException.class,()->service.decide(admin,id,new Decision(1L,"APPROVED",null)));
            for (var project : List.of(a,b)) {
                var version = (Long)service.detail(admin,project).get("version");
                assertThrows(BusinessException.class,()->service.rename(admin,project,new FormalData.Rename(version,"改名")));
                assertThrows(BusinessException.class,()->batchService.delete(admin,List.of(new FormalWrite.Target(project,version))));
            }
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                     WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects.merges:edit'
                    """);
            assertEquals(0,service.tickets(actor,"submitted",0,20).totalElements());
            assertThrows(BusinessException.class,()->service.approval(actor,id));
            assertThrows(BusinessException.class,()->service.decide(admin,id,decision));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_project_merge",Integer.class));
            assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM formal_pending_reference",Integer.class));
            service.decide(admin,id,new Decision(0L,"REJECTED","权限已撤回"));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_pending_reference",Integer.class));
        }

        @Test void mergeTicketSerializesConcurrentHttpDecisions() throws Exception {
            var admin = user("SYSTEM_ADMIN",null);
            var province = service.reference(admin).provinces().getFirst().id();
            var actor = user("PROVINCE_REPORTER",province);
            var a = automatic(admin,province,"AA");
            var b = automatic(admin,province,"BB");
            submit(actor,a,b).andExpect(status().isOk());
            var mvc = MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            var url = "/api/v1/approvals/formal-projects";
            var id = service.tickets(admin,"inbox",0,20).items().getFirst().id();
            mvc.perform(get(url).param("type","MERGE").header("X-NDI-Actor-Id",admin))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                    .andExpect(jsonPath("$.data.items[0].type").value("MERGE"));
            mvc.perform(get(url+"/"+id).header("X-NDI-Actor-Id",admin))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.mergeReason").value("同一项目"))
                    .andExpect(jsonPath("$.data.mergePreview.target.refNo").value("AA"))
                    .andExpect(jsonPath("$.data.mergePreview.sources[0].refNo").value("BB"));
            var barrier = new java.util.concurrent.CyclicBarrier(2);
            try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
                var requests = List.of(admin,admin).stream().map(user -> pool.submit(() -> {
                    barrier.await(10,java.util.concurrent.TimeUnit.SECONDS);
                    return mvc.perform(post(url+"/"+id+"/decision").header("X-NDI-Actor-Id",user)
                            .contentType("application/json").content("{\"version\":0,\"decision\":\"APPROVED\"}"))
                            .andReturn().getResponse().getStatus();
                })).toList();
                var codes = List.of(requests.getFirst().get(),requests.getLast().get());
                assertTrue(codes.containsAll(List.of(200,409)),codes.toString());
            }
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM formal_merge_snapshot",Integer.class));
            assertEquals(2,jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event
                     WHERE resource_type='FORMAL_APPROVAL' AND resource_id=UUID_TO_BIN(?)
                    """,Integer.class,id.toString()));
        }

        @Test void pendingMergeProtectsZeroRowsButRechecksChangedRevenueScope() throws Exception {
            var admin = user("SYSTEM_ADMIN",null);
            var provinces = service.reference(admin).provinces();
            var province = provinces.getFirst().id();
            var other = provinces.getLast().id();
            var actor = user("PROVINCE_REPORTER",province);
            var a = automatic(admin,province,"AA");
            var b = automatic(admin,province,"BB");
            submit(actor,a,b).andExpect(status().isOk());
            var id = service.tickets(admin,"inbox",0,20).items().getFirst().id();
            jdbc.update("DELETE FROM revenue_entry WHERE contract_no='BB'");
            assertEquals(b,revenueSync.syncByRef(admin,"CONTRACT","BB").projectId());
            assertEquals(0,service.detail(admin,b).get("revenueEntryCount"));
            insertEffectiveRevenue(admin,"2026-03",other,false,"BB","C2","数字化",null,"格物平台",
                    "补收","测试省","公司",new BigDecimal("20000"),other,Instant.now());
            revenueSync.syncByRef(admin,"CONTRACT","BB");
            assertThrows(BusinessException.class,()->service.decide(admin,id,new Decision(0L,"APPROVED",null)));
            assertEquals("PENDING",service.approval(admin,id).status());
            service.decide(admin,id,new Decision(0L,"REJECTED","归属变更"));
        }

        @Test void routesChainAndProtectsAlias() throws Exception {
            var admin = user("SYSTEM_ADMIN",null);
            var province = service.reference(admin).provinces().getFirst().id();
            var a = automatic(admin,province,"AA");
            var b = automatic(admin,province,"BB");
            insertEffectiveRevenue(admin,"2026-04",province,false,"","C1","网络化","BC","专网",
                    "网络","测试省","公司",new BigDecimal("10000"),province,Instant.now());
            var c = revenueSync.syncByRef(admin,"BIZ","BC").projectId();
            submit(admin,b,a).andExpect(status().isOk());
            submit(admin,c,b).andExpect(status().isOk());
            insertEffectiveRevenue(admin,"2026-03",province,false,"AA","C2","数字化",null,"格物平台",
                    "补收","测试省","公司",new BigDecimal("-20000"),province,Instant.now());
            assertEquals(c,revenueSync.syncByRef(admin,"CONTRACT","AA").projectId());
            var report = backfillService.runStartupIfNeeded().orElseThrow();
            assertEquals(1,report.syncedProjectCount());
            var detail = service.detail(admin,c);
            assertEquals("-0.9999999999999999998",detail.get("revenueTotal"));
            assertEquals(4,detail.get("revenueEntryCount"));
            assertEquals("计收异常",detail.get("revenueStatus"));
            assertEquals(4,((FormalData.LinkedRevenueSummary)detail.get("linkedRevenueSummary")).entries().size());
            assertThrows(BusinessException.class,() -> service.conflict(admin,new FormalData.NumberCheck("CONTRACT","aa")));
            jdbc.update("DELETE FROM revenue_entry WHERE sync_ref_no IN ('AA','BB','BC')");
            assertEquals(c,revenueSync.syncByRef(admin,"CONTRACT","AA").projectId());
            assertEquals(0,service.detail(admin,c).get("revenueEntryCount"));
        }

        @Test void serializesCompetingTargets() throws Exception {
            var actor = user("SYSTEM_ADMIN",null);
            var province = service.reference(actor).provinces().getFirst().id();
            var a = automatic(actor,province,"AA");
            var b = automatic(actor,province,"BB");
            var c = automatic(actor,province,"CC");
            var barrier = new java.util.concurrent.CyclicBarrier(2);
            try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
                var results = List.of(b,c).stream().map(target -> pool.submit(() -> {
                    barrier.await(10,java.util.concurrent.TimeUnit.SECONDS);
                    return submit(actor,target,a).andReturn().getResponse().getStatus();
                })).toList();
                var statuses = List.of(results.getFirst().get(),results.getLast().get());
                assertEquals(1,statuses.stream().filter(code -> code==200).count(),statuses.toString());
                assertTrue(statuses.contains(404) || statuses.contains(409));
            }
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM formal_merge_snapshot",Integer.class));
        }

        @Test void rollsBackEvenAfterWritingSnapshot() throws Exception {
            var actor = user("SYSTEM_ADMIN",null);
            var province = service.reference(actor).provinces().getFirst().id();
            var a = automatic(actor,province,"AA");
            var b = automatic(actor,province,"BB");

            var c=automatic(actor,province,"CC");
            var opp=opportunity(actor,province);
            jdbc.update("UPDATE formal_project SET opportunity_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    opp.toString(),c.toString());
            assertThrows(org.springframework.dao.DuplicateKeyException.class, () ->
                    new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
                        try { batch(actor,b,List.of(a,c)).andExpect(status().isOk()); }
                        catch (Exception ex) { throw new AssertionError(ex); }
                        var id=jdbc.queryForObject("SELECT BIN_TO_UUID(merge_id) FROM formal_merge_snapshot",String.class);
                        merges.snapshot(UUID.fromString(id),Map.of(),Map.of());
                    }));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_ref_alias",Integer.class));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_merge_opportunity",Integer.class));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE resource_type='FORMAL_PROJECT_MERGE'",Integer.class));
            assertEquals(opp.toString(),service.detail(actor,c).get("opportunityId"));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_project_merge",Integer.class));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM formal_merge_snapshot",Integer.class));
            assertEquals(1,service.detail(actor,b).get("revenueEntryCount"));
            assertEquals(a,revenueSync.syncByRef(actor,"CONTRACT","AA").projectId());
        }

        @Test void migratesNonEmptyOpportunityAndChecksItsScope() throws Exception {
            var actor = user("SYSTEM_ADMIN",null);
            var province = service.reference(actor).provinces().getFirst().id();
            var a = automatic(actor,province,"AA");
            var b = automatic(actor,province,"BB");
            var c = automatic(actor,province,"CC");
            var opportunity = opportunity(actor,province);
            jdbc.update("UPDATE formal_project SET opportunity_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    opportunity.toString(),a.toString());
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='opportunities:view'
                    """);
            submit(actor,b,a).andExpect(status().isForbidden());
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NULL
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='opportunities:view'
                    """);
            submit(actor,b,a).andExpect(status().isOk());
            submit(actor,c,b).andExpect(status().isOk());
            new TransactionTemplate(transactionManager).executeWithoutResult(tx ->
                    assertEquals(c,conversionLedger.linked(actor,opportunity).getFirst().get("id")));
            assertEquals(List.of(new FormalMerge.Opportunity(opportunity,"商机转签项目名",c)),
                    service.detail(actor,c).get("linkedOpportunities"));
            assertEquals(a.toString(),jdbc.queryForObject("SELECT BIN_TO_UUID(origin_id) FROM formal_merge_opportunity",
                    String.class));
        }

        @Test void pendingNumberBlocksAutomaticCreation() {
            var actor = user("SYSTEM_ADMIN",null);
            var province = service.reference(actor).provinces().getFirst().id();
            jdbc.update("INSERT INTO formal_pending_reference VALUES('CONTRACT','RESERVED',UUID_TO_BIN(UUID()))");
            assertEquals(FormalError.CONFLICT,assertThrows(BusinessException.class,
                    () -> automatic(actor,province,"RESERVED")).errorCode());
        }

        @Test void oldNumberCannotBeCreatedConvertedOrImported() throws Exception {
            var actor = user("GROUP_REVIEWER",null);
            var province = service.reference(actor).provinces().getFirst();
            var a = automatic(actor,province.id(),"AA");
            var b = automatic(actor,province.id(),"BB");
            byte[] file;
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(batchService.template(actor)))) {
                var row = book.getSheetAt(0).createRow(1);
                String[] cells = {"导入正式名","AA","","导入组织",province.name(),province.name(),
                        "","","","","","","","8","","8"};
                for (int i=0;i<cells.length;i++) row.createCell(i).setCellValue(cells[i]);
                var out = new ByteArrayOutputStream();
                book.write(out);
                file = out.toByteArray();
            }
            var draft = batchService.preview(actor,file);
            assertTrue(draft.rows().getFirst().errors().isEmpty());
            submit(actor,b,a).andExpect(status().isOk());
            assertThrows(BusinessException.class,() -> batchService.confirm(actor,draft.id(),new Confirm(0L,List.of())));
            assertFalse(batchService.preview(actor,file).rows().getFirst().errors().isEmpty());
            var write = draft.rows().getFirst().incoming();
            assertEquals(FormalError.ALIAS_LOCKED,assertThrows(BusinessException.class,
                    () -> service.save(actor,null,write)).errorCode());
            var conversion = new Conversion(0L,actor,null,null,"CONTRACT","AA","组织",province.name(),
                    write.contractAmount(),write.products());
            var source = new Conversion.Source(UUID.randomUUID(),province.id(),null,"转签","客户","需求",null,null,false);
            assertEquals(FormalError.ALIAS_LOCKED,assertThrows(BusinessException.class,
                    () -> new TransactionTemplate(transactionManager).executeWithoutResult(tx ->
                            conversionLedger.reserve(actor,UUID.randomUUID(),conversion,source,LocalDate.now()))).errorCode());
        }

        @Test void appliesImmutableMerge() throws Exception {
            var actor = user("SYSTEM_ADMIN", null);
            var province = service.reference(actor).provinces().getFirst().id();
            var a = automatic(actor, province, "AA");
            var b = automatic(actor, province, "BB");
            submit(actor, b, a).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("APPLIED"))
                    .andExpect(jsonPath("$.data.mergeNo").isNotEmpty());
            assertThrows(BusinessException.class, () -> service.detail(actor,a));
            assertEquals("0.0000000000000000002",service.detail(actor,b).get("revenueTotal"));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM formal_merge_snapshot", Integer.class));
            assertEquals(1,jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event WHERE resource_type='FORMAL_PROJECT_MERGE'
                    AND event_type IN ('SUBMIT','APPLY')
                    """,Integer.class));
            var snapshot = jdbc.queryForMap("""
                    SELECT before_json->>'$.sources[0].id' oldId, after_json->>'$.target.revenue_total' total,
                           metadata_json->>'$.operatorId' actorId FROM formal_merge_snapshot
                    """);
            assertEquals(a.toString(),snapshot.get("oldId"));
            assertEquals(2,jdbc.queryForObject("""
                    SELECT JSON_LENGTH(JSON_EXTRACT(before_json,'$.revenues[*].entryId')) FROM formal_merge_snapshot
                    """,Integer.class));
            assertEquals("0.0000000000000000002",snapshot.get("total"));
            assertEquals(actor.toString(),snapshot.get("actorId"));
            var id = UUID.fromString(latest(actor));
            var original = snapshots();
            assertThrows(org.springframework.dao.DuplicateKeyException.class,
                    () -> merges.snapshot(id, Map.of(), Map.of()));
            assertEquals(original, snapshots());
        }

        private List<Map<String,Object>> snapshots() {
            return jdbc.queryForList("""
                    SELECT BIN_TO_UUID(merge_id) id, before_json, after_json, metadata_json
                    FROM formal_merge_snapshot ORDER BY merge_id
                    """);
        }

        @Test void includesOldBusinessAliasButHidesEntriesAfterReadRevocation() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var target = automatic(admin, province, "PRE-A");
            var source = automatic(admin, province, "PRE-B");
            var aliasEntry=insertEffectiveRevenue(admin, "2025-12", province, false, "", "C1",
                    "网络化", "OLD-B", "专网", "旧项目", "测试省", "公司",
                    new BigDecimal("10000"), province, Instant.now());
            feeMonth(aliasEntry,"2023-09");
            var old = revenueSync.syncByRef(admin, "BIZ", "OLD-B").projectId();
            jdbc.update("""
                    INSERT INTO formal_project_merge(id,merge_no,target_id,source_id,ref_type,ref_no,
                        target_manual_revision,operator_id,merge_reason,applied_at)
                    VALUES(UUID_TO_BIN(UUID()),'M1',UUID_TO_BIN(?),UUID_TO_BIN(?),'BIZ','OLD-B',
                        0,UUID_TO_BIN(?),'旧号',UTC_TIMESTAMP())
                    """, source.toString(), old.toString(), admin.toString());
            jdbc.update("""
                    INSERT INTO formal_ref_alias(id,ref_no,owner_id,source_id,merge_id,created_at)
                    SELECT id,ref_no,target_id,source_id,id,applied_at FROM formal_project_merge WHERE merge_no='M1'
                    """);
            var legacy=merges.image(source,List.of(old),List.of());
            var legacyJson=merges.encode(Map.of("target",legacy.get("target"),
                    "source",((List<?>)legacy.get("sources")).getFirst(),"opportunities",List.of(),"revenues",List.of()));
            jdbc.update("""
                    INSERT INTO formal_merge_snapshot(merge_id,before_json,after_json,metadata_json)
                    SELECT id,?,?,JSON_OBJECT() FROM formal_project_merge WHERE merge_no='M1'
                    """,legacyJson,legacyJson);
            history(admin,"?keyword=OLD-B").andExpect(jsonPath("$.data.items[0].sourceCount").value(1))
                    .andExpect(jsonPath("$.data.items[0].sources[0].refNo").value("OLD-B"));
            jdbc.update("UPDATE formal_project SET deleted_at=UTC_TIMESTAMP() WHERE id=UUID_TO_BIN(?)", old.toString());
            preview(admin, target, source).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.mergedPreview.revenueYears[0]").value(2023))
                    .andExpect(jsonPath("$.data.recalculatedRevenues[*].feeMonth",org.hamcrest.Matchers.hasItem("2023-09")))
                    .andExpect(jsonPath("$.data.mergedPreview.revenueTotal").value("1.0000000000000000002"))
                    .andExpect(jsonPath("$.data.recalculatedRevenues.length()").value(3));
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='revenue:view'
                    """);
            preview(admin, target, source).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.mergedPreview.revenueEntryCount").value(3))
                    .andExpect(jsonPath("$.data.recalculatedRevenues.length()").value(0));
            preview(admin, target, old).andExpect(status().isNotFound());
        }

        @Test void rejectsSelfCompletedSourceAndPendingEitherSide() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var target = automatic(admin, province, "PRE-A");
            var source = automatic(admin, province, "PRE-B");
            preview(admin, source, source).andExpect(status().isBadRequest());
            jdbc.update("UPDATE formal_project SET revenue_status='计收完成' WHERE id=UUID_TO_BIN(?)", source.toString());
            preview(admin, target, source).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_COMPLETED_SOURCE"));
            preview(admin, source, target).andExpect(status().isOk());
            var ticket = UUID.randomUUID().toString();
            jdbc.update("""
                    INSERT INTO formal_approval(id,kind,status,applicant_id,submitted_at)
                    VALUES(UUID_TO_BIN(?),'EDIT','PENDING',UUID_TO_BIN(?),UTC_TIMESTAMP())
                    """, ticket, admin.toString());
            jdbc.update("""
                    INSERT INTO formal_approval_item(approval_id,row_no,action_code,project_id,ref_type,ref_no)
                    VALUES(UUID_TO_BIN(?),1,'EDIT',UUID_TO_BIN(?),'CONTRACT','PRE-A')
                    """, ticket, target.toString());
            preview(admin, source, target).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_CONFLICT"));
            preview(admin, target, source).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FORMAL_CONFLICT"));
        }

        private UUID automatic(UUID admin, UUID province, String ref) {
            insertEffectiveRevenue(admin, "2026-05", province, false, ref, "C1",
                    "数字化", null, "格物平台", ref, "测试省", "公司",
                    new BigDecimal("0.000000000000001"), province, Instant.now());
            return revenueSync.syncByRef(admin, "CONTRACT", ref).projectId();
        }

        private org.springframework.test.web.servlet.ResultActions preview(UUID actor, UUID target, UUID source)
                throws Exception {
            var mvc = MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            return mvc.perform(post("/api/v1/formal-projects/merges/preview")
                    .header("X-NDI-Actor-Id", actor).contentType("application/json")
                    .content("""
                        {"targetId":"%s","sourceId":"%s","adoptSourceName":false}
                        """.formatted(target, source)));
        }

        @Test void recalculatesWithoutPersisting() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var target = automatic(admin, province, "PRE-A");
            var source = automatic(admin, province, "PRE-B");
            var before = service.detail(admin, target);
            var audits = jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Long.class);
            preview(admin, target, source).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.mergedPreview.revenueTotal").value("0.0000000000000000002"))
                    .andExpect(jsonPath("$.data.mergedPreview.aliasRoute.refNo").value("PRE-B"))
                    .andExpect(jsonPath("$.data.mergedPreview.products").doesNotExist())
                    .andExpect(jsonPath("$.data.recalculatedRevenues.length()").value(2));
            assertEquals(before, service.detail(admin, target));
            assertEquals(audits, jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Long.class));
            assertEquals(1, service.detail(admin, source).get("revenueEntryCount"));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM formal_project_merge", Integer.class));
        }

        @Test void sourceVisibleMergeReadsLegacyImagesAndRestoresBothParticipants() throws Exception {
            var admin=user("SYSTEM_ADMIN",null);
            var ref=service.reference(admin);
            var gd=ref.provinces().stream().filter(p->p.name().equals("广东省")).findFirst().orElseThrow().id();
            var gz=ref.cities().stream().filter(c->c.name().equals("广州市")).findFirst().orElseThrow().id();
            var owner=ref.provinces().stream().filter(p->!p.id().equals(gd)).findFirst().orElseThrow().id();
            var actor=user("PROVINCE_REPORTER",gd);
            var a=automatic(admin,owner,"REMOTE-A");
            var b=automatic(admin,owner,"REMOTE-B");
            jdbc.update("""
                    UPDATE formal_project SET source_province='广东省',source_org='广州分公司',
                        source_province_id=UUID_TO_BIN(?),source_city_id=UUID_TO_BIN(?)
                    """,gd.toString(),gz.toString());
            preview(actor,a,b).andExpect(status().isOk());
            submit(actor,a,b).andExpect(status().isForbidden());
            submit(admin,a,b).andExpect(status().isOk());
            var id=latest(admin);
            history(actor,"").andExpect(jsonPath("$.data.totalElements").value(1));
            undo(actor,id).andExpect(status().isForbidden());
            // 模拟 V5 的单源快照，无派生列。
            jdbc.update("""
                    UPDATE formal_merge_snapshot SET
                    before_json=JSON_REMOVE(JSON_SET(before_json,'$.source',before_json->'$.sources[0]'),
                        '$.sources','$.source.source_province_id','$.source.source_city_id',
                        '$.target.source_province_id','$.target.source_city_id'),
                    after_json=JSON_REMOVE(JSON_SET(after_json,'$.source',after_json->'$.sources[0]'),
                        '$.sources','$.source.source_province_id','$.source.source_city_id',
                        '$.target.source_province_id','$.target.source_city_id')
                    WHERE merge_id=UUID_TO_BIN(?)
                    """,id);
            history(actor,"").andExpect(jsonPath("$.data.totalElements").value(1));
            jdbc.update("""
                    UPDATE formal_project SET source_province='未知',source_org='省本部',
                        source_province_id=NULL,source_city_id=NULL
                    """);
            history(actor,"").andExpect(jsonPath("$.data.totalElements").value(0));
            undo(admin,id).andExpect(status().isOk());
            for (var project:List.of(a,b)) {
                assertRegion(project,gd,gz);
                assertEquals("广州分公司",service.detail(actor,project).get("sourceOrg"));
            }
        }

        @Test void checksBothEditScopes() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var provinces = service.reference(admin).provinces();
            var reporter = user("PROVINCE_REPORTER", provinces.getFirst().id());
            var a = automatic(admin, provinces.getFirst().id(), "PRE-A");
            var b = automatic(admin, provinces.getLast().id(), "PRE-B");
            preview(reporter, a, b).andExpect(status().isForbidden());
            preview(reporter, b, a).andExpect(status().isForbidden());
        }

        @Test void enforcesDedicatedMergePermissionsSeparatelyFromProjects() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst().id();
            var reporter = user("PROVINCE_REPORTER", province);
            var a = automatic(admin, province, "MP-A");
            var b = automatic(admin, province, "MP-B");
            var c = automatic(admin, province, "MP-C");
            var d = automatic(admin, province, "MP-D");

            // Revoke both merge permissions while keeping projects:view and projects:edit.
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='PROVINCE_REPORTER' AND permission_key IN ('projects.merges:view','projects.merges:edit')
                    """);
            history(reporter, "").andExpect(status().isForbidden());
            preview(reporter, a, b).andExpect(status().isForbidden());
            submit(reporter, a, b).andExpect(status().isForbidden());

            // Read-only: projects.merges:view without projects.merges:edit allows read/preview but rejects submit.
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NULL
                    WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects.merges:view'
                    """);
            history(reporter, "").andExpect(status().isOk());
            preview(reporter, a, b).andExpect(status().isOk());
            submit(reporter, a, b).andExpect(status().isForbidden());

            // Submit succeeds with projects.merges:edit even when projects:edit is revoked (verifies ApprovalPolicyService cutover).
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NULL
                    WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects.merges:edit'
                    """);
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects:edit'
                    """);
            submit(reporter, a, b).andExpect(status().isOk());

            // Rollback requires projects.merges:edit even for SYSTEM_ADMIN with projects.merges:view.
            submit(admin, c, d).andExpect(status().isOk());
            var mergeId = latest(admin);
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='projects.merges:edit'
                    """);
            undo(admin, mergeId).andExpect(status().isForbidden());
        }
    }

    UUID user(String role, UUID province) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO identity_user_account(id,login_name,display_name,province_id,enabled)
            VALUES(UUID_TO_BIN(?),?,'正式测试',UUID_TO_BIN(?),TRUE)
            """, id.toString(), "formal-" + id, province == null ? null : province.toString());
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)", id.toString(), role);
        return id;
    }

    @org.junit.jupiter.api.RepeatedTest(5) void directCreateAndSubmissionCompeteForTheSameReference() throws Exception {
        var reviewer = user("GROUP_REVIEWER", null);
        var province = service.reference(reviewer).provinces().getFirst();
        var reporter = user("PROVINCE_REPORTER", province.id());
        var write = json.readValue("""
            {"action":"CREATE","refType":"CONTRACT","refNo":"AC-87","unifiedName":"并发",
            "sourceOrg":"来源组织","sourceProvince":"%s","provinceId":"%s",
            "contractAmount":10,"products":{"gewu":8}}
            """.formatted(province.name(),province.id()),FormalWrite.class);
        var gate = new java.util.concurrent.CyclicBarrier(2);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var results = java.util.stream.Stream.of(reviewer,reporter).map(actor -> pool.submit(() -> {
                gate.await(10,java.util.concurrent.TimeUnit.SECONDS);
                try { return service.save(actor,null,write).status(); }
                catch (BusinessException e) { return e.errorCode().code(); }
            })).toList();
            var statuses = java.util.List.of(results.getFirst().get(),results.getLast().get());
            assertEquals(1, statuses.stream().filter(java.util.Set.of("FORMAL_NUMBER_EXISTS","FORMAL_NUMBER_PENDING")::contains).count());
            assertTrue(statuses.contains("PENDING") || statuses.contains("APPLIED"));
        }
        var other = json.valueToTree(write);
        ((com.fasterxml.jackson.databind.node.ObjectNode)other).put("refNo","direct");
        var result = service.save(reviewer,null,json.treeToValue(other,FormalWrite.class));
        assertEquals("APPLIED",result.status());
        assertEquals(1,jdbc.queryForObject("""
            SELECT COUNT(*) FROM system_audit_event WHERE resource_type='FORMAL_PROJECT' AND resource_id=UUID_TO_BIN(?)
            """,Integer.class,result.projectId().toString()));
    }

    @Nested class Withdrawals {
        @Test void createAndEditCanBeSubmittedAgainWithTheirOriginalVersions() throws Exception {
            var reviewer = user("GROUP_REVIEWER",null);
            var home = service.reference(reviewer).provinces().getFirst();
            var actor = user("PROVINCE_REPORTER",home.id());
            var write = json.readValue("""
                {"action":"CREATE","refType":"BIZ","refNo":"S1","unifiedName":"正式",
                "sourceOrg":"原始组织","sourceProvince":"%s","provinceId":"%s",
                "contractAmount":10,"products":{"gewu":8},"signDate":"%s-01-01"}
                """.formatted(home.name(),home.id(),java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai"))),FormalWrite.class);
            var first = service.save(actor,null,write).approvalId();
            service.withdraw(actor,first);
            var second = service.save(actor,null,write).approvalId();
            var id = service.decide(reviewer,second,new Decision(0L,"APPROVED",null)).projectId();
            var rename = new FormalData.Rename(0L,"更新");
            var edit = service.rename(actor,id,rename).approvalId();
            service.withdraw(actor,edit);
            assertFalse(service.approval(reviewer,edit).canDecide());
            assertEquals("PENDING",service.rename(actor,id,rename).status());
        }
    }

    @Test void singleEditUsesFrozenRoleAndLegacyFallback() throws Exception {
        var reviewer = user("GROUP_REVIEWER",null);
        var home = service.reference(reviewer).provinces().getFirst();
        var actor = user("PROVINCE_REPORTER",home.id());
        var write = json.readValue("""
            {"action":"CREATE","refType":"BIZ","refNo":"S1","unifiedName":"正式",
            "sourceOrg":"原始组织","sourceProvince":"%s","provinceId":"%s",
            "contractAmount":10,"products":{"gewu":8},"signDate":"%s-01-01"}
            """.formatted(home.name(),home.id(),java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai"))),FormalWrite.class);
        var ticket = service.save(actor,null,write).approvalId();
        jdbc.update("DELETE FROM approval_policy_target WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
        jdbc.update("INSERT INTO approval_policy_target VALUES(UUID_TO_BIN(UUID()),'FORMAL_PROJECT','PROVINCE_REPORTER','ROLE','PROVINCE_REPORTER',NULL)");
        assertFalse(service.approval(actor,ticket).canDecide());
        var approve = new Decision(0L,"APPROVED",null);
        var id = service.decide(reviewer,ticket,approve).projectId();
        var edit = service.rename(actor,id,new FormalData.Rename(0L,"更新")).approvalId();
        assertTrue(service.approval(actor,edit).canDecide());
        jdbc.update("UPDATE formal_approval SET approver_policy_json=NULL WHERE id=UUID_TO_BIN(?)",edit.toString());
        jdbc.update("UPDATE approval_policy_target SET target_role_code='GROUP_REVIEWER' WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
        assertFalse(service.approval(actor,edit).canDecide());
        service.decide(reviewer,edit,approve);
        jdbc.update("UPDATE approval_policy_rule SET mode='EXEMPT',target_type=NULL WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
        assertEquals("APPLIED",service.rename(actor,id,new FormalData.Rename(1L,"直通")).status());
    }

    @Nested class NumberChange {
        @Test void replacementAndConversionCannotBothClaimTheSameNumber() throws Exception {
            var actor=user("GROUP_REVIEWER",null);
            var p=service.reference(actor).provinces().getFirst();
            var input=(com.fasterxml.jackson.databind.node.ObjectNode)json.readTree("""
                    {"action":"CREATE","bizNoFallback":true,"refNo":"OLD","unifiedName":"竞争",
                     "sourceOrg":"来源","sourceProvince":"%s","provinceId":"%s",
                     "contractAmount":10,"products":{"gewu":8}}
                    """.formatted(p.name(),p.id()));
            var id=service.save(actor,null,json.treeToValue(input,FormalWrite.class)).projectId();
            input.put("refNo","RACE").put("version",0).put("bizNoFallback",false);
            var write=json.treeToValue(input,FormalWrite.class);
            var conversion=new Conversion(0L,null,null,null,null,"　race　","组织",p.name(),BigDecimal.TEN,write.products());
            var source=new Conversion.Source(UUID.randomUUID(),p.id(),null,"转签","客户","需求",null,null,false);
            var gate=new java.util.concurrent.CyclicBarrier(2);
            try (var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
                var attempts=java.util.stream.Stream.of(true,false).map(edit->pool.submit(()->{
                    gate.await(10,java.util.concurrent.TimeUnit.SECONDS);
                    try {
                        if (edit) service.save(actor,id,write);
                        else {
                            var tx=new TransactionTemplate(transactionManager);
                            tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
                            tx.executeWithoutResult(status->conversionLedger.reserve(actor,UUID.randomUUID(),
                                    conversion,source,LocalDate.of(2026,12,1)));
                        }
                        return "OK";
                    } catch (BusinessException e) { return e.errorCode().code(); }
                })).toList();
                var result=List.of(attempts.getFirst().get(),attempts.getLast().get());
                assertEquals(1,result.stream().filter("OK"::equals).count());
                assertTrue(result.contains("FORMAL_NUMBER_PENDING") || result.contains("FORMAL_NUMBER_EXISTS"),result.toString());
            }
        }

        @Test void conflictsOnlyExposeVisibleTargets() throws Exception {
            var reviewer=user("GROUP_REVIEWER",null);
            var provinces=service.reference(reviewer).provinces();
            var p=provinces.getFirst();
            var outsider=user("PROVINCE_REPORTER",provinces.getLast().id());
            var body="""
                    {"action":"CREATE","refNo":"　SAME　","unifiedName":"受限目标",
                     "sourceOrg":"来源","sourceProvince":"%s","provinceId":"%s",
                     "contractAmount":10,"products":{"gewu":8}}
                    """.formatted(p.name(),p.id());
            var target=service.save(reviewer,null,json.readValue(body,FormalWrite.class)).projectId();
            var mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain",jakarta.servlet.Filter.class)).build();
            String path="/api/v1/formal-projects";
            mvc.perform(post(path).header("X-NDI-Actor-Id",reviewer).contentType("application/json").content(body))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("FORMAL_NUMBER_EXISTS"))
                    .andExpect(jsonPath("$.inScope").value(true)).andExpect(jsonPath("$.canMerge").value(true))
                    .andExpect(jsonPath("$.target.id").value(target.toString()))
                    .andExpect(jsonPath("$.target.refNo").value("SAME"));
            mvc.perform(post(path+"/check-conflict").header("X-NDI-Actor-Id",outsider)
                            .contentType("application/json").content(body))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.inScope").value(false))
                    .andExpect(jsonPath("$.canMerge").value(false)).andExpect(jsonPath("$.target").doesNotExist());
            mvc.perform(get(path).header("X-NDI-Actor-Id",reviewer).param("numberStatus","CONTRACT"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].contractNo").value("SAME"));
            mvc.perform(get(path).header("X-NDI-Actor-Id",reviewer).param("numberStatus","BIZ_FALLBACK"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        }

        @Test void pendingReplacementPreservesOldRouteAndRestrictsCorrection() throws Exception {
            var reviewer=user("GROUP_REVIEWER",null);
            var province=service.reference(reviewer).provinces().getFirst();
            var reporter=user("PROVINCE_REPORTER",province.id());
            var input=(com.fasterxml.jackson.databind.node.ObjectNode)json.readTree("""
                    {"action":"CREATE","refType":"BIZ","refNo":"　OLD　","unifiedName":"补录",
                     "sourceOrg":"来源组织","sourceProvince":"%s","provinceId":"%s",
                     "contractAmount":10,"products":{"gewu":8}}
                    """.formatted(province.name(),province.id()));
            var id=service.save(reviewer,null,json.treeToValue(input,FormalWrite.class)).projectId();
            assertEquals(true,service.detail(reporter,id).get("bizNoFallback"));
            input.put("refType","CONTRACT").put("refNo"," NEW ").put("version",0);
            var ticket=service.save(reporter,id,json.treeToValue(input,FormalWrite.class));
            assertEquals("PENDING",ticket.status());
            for (String key:List.of("OLD","NEW"))
                assertEquals("FORMAL_NUMBER_PENDING",assertThrows(BusinessException.class,
                        ()->service.conflict(reviewer,new FormalData.NumberCheck(null,key))).errorCode().code());
            service.decide(reviewer,ticket.approvalId(),new Decision(0L,"APPROVED",null));
            var updated=service.detail(reporter,id);
            assertEquals(false,updated.get("bizNoFallback"));
            assertEquals("NEW",updated.get("refNo"));
            input.put("version",(Long)updated.get("version")).put("refNo","FIX");
            assertEquals(FormalError.DENIED,assertThrows(BusinessException.class,
                    ()->service.save(reviewer,id,json.treeToValue(input,FormalWrite.class))).errorCode());
            service.save(user("SYSTEM_ADMIN",null),id,json.treeToValue(input,FormalWrite.class));
            insertEffectiveRevenue(reviewer,"2026-06",province.id(),false,"","A1","网络化","OLD","5G工业专网",
                    "旧号到账",province.name(),"来源组织",new BigDecimal("20000"),province.id(),Instant.parse("2026-06-01T08:00:00Z"));
            assertEquals(id,revenueSync.syncByRef(reviewer,"CONTRACT","OLD").projectId());
            assertEquals(1,service.detail(reviewer,id).get("revenueEntryCount"));
            for (String key:List.of("OLD","NEW"))
                assertEquals("FORMAL_ALIAS_LOCKED",assertThrows(BusinessException.class,
                        ()->service.conflict(reviewer,new FormalData.NumberCheck(null,key))).errorCode().code());
        }
    }

    @Nested
    class SingleApproval {
        @Test void pendingNumberIsExclusiveAndApprovedConflictKeepsSourceAndAmounts() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var reference = service.reference(admin);
            var city = reference.cities().getFirst();
            var province = city.provinceId();
            var source = reference.provinces().stream()
                    .filter(p -> !p.id().equals(province)).findFirst().orElseThrow();
            var reporter = user("CITY_REPORTER", province);
            jdbc.update("UPDATE identity_user_account SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                    city.id().toString(), reporter.toString());
            var mvc = MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            String path = "/api/v1/formal-projects";
            String number = "FORMAL-" + UUID.randomUUID();
            String body = """
                    {"action":"CREATE","refType":"CONTRACT","refNo":"%s","unifiedName":"%s",
                     "sourceOrg":"异省来源组织","sourceProvince":"%s","provinceId":"%s","cityId":"%s",
                     "contractAmount":100,"products":{"gewu":80}}
                    """.formatted(number, number, source.name(), province, city.id());
            var result = mvc.perform(post(path).header("X-NDI-Actor-Id", reporter)
                            .contentType("application/json").content(body))
                    .andExpect(status().is2xxSuccessful()).andExpect(jsonPath("$.data.status").value("PENDING"))
                    .andReturn();
            var ticket = UUID.fromString(json.readTree(result.getResponse().getContentAsByteArray())
                    .at("/data/approvalId").asText());
            mvc.perform(post(path).header("X-NDI-Actor-Id", reporter).contentType("application/json").content(body))
                    .andExpect(status().isConflict());
            assertEquals(1, service.tickets(admin, "inbox", 0, 20).totalElements());
            service.decide(admin, ticket, new Decision(0L, "APPROVED", null));
            mvc.perform(post(path + "/check-conflict").header("X-NDI-Actor-Id", reporter)
                            .contentType("application/json")
                            .content(json.writeValueAsBytes(Map.of("refType", "CONTRACT", "refNo", number))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.existing.sourceProvince").value(source.name()))
                    .andExpect(jsonPath("$.data.existing.provinceId").value(province.toString()))
                    .andExpect(jsonPath("$.data.existing.contractAmount").value(100))
                    .andExpect(jsonPath("$.data.existing.benchmark").value(false))
                    .andExpect(jsonPath("$.data.existing.revenueStatus").value("未计收"))
                    .andExpect(jsonPath("$.data.existing.revenueTotal").value(org.hamcrest.Matchers.matchesPattern("0(\\.0+)?")))
                    .andExpect(jsonPath("$.data.existing.products.gewu").value(org.hamcrest.Matchers.matchesPattern("80(\\.0+)?")))
                    .andExpect(jsonPath("$.data.existing.attributionConflict").value(false))
                    .andExpect(jsonPath("$.data.existing.autoCreated").value(false));
        }
    }

    @Test void approvalLocksAndScope() throws Exception {
        var reviewer = user("GROUP_REVIEWER", null);
        var provinces = service.reference(reviewer).provinces();
        var province = provinces.getFirst();
        var source = provinces.getLast();
        var actor = user("PROVINCE_REPORTER", province.id());
        var outsider = user("PROVINCE_REPORTER", source.id());
        var write = json.readValue("""
            {"action":"CREATE","refType":"BIZ","refNo":" A1 ","unifiedName":"正式",
            "sourceOrg":"原始组织","sourceProvince":"%s","provinceId":"%s",
            "contractAmount":10,"products":{"gewu":8},"signDate":"%s-01-01"}
            """.formatted(source.name(), province.id(), java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai"))), FormalWrite.class);
        assertThrows(BusinessException.class, () -> service.save(outsider, null, write));
        var ticket = service.save(actor, null, write);
        assertEquals("PENDING", ticket.status());
        assertThrows(BusinessException.class, () -> service.save(reviewer, null, write));
        assertEquals(1, service.tickets(reviewer, "inbox", 0, 20).totalElements());
        assertTrue(service.approval(reviewer,ticket.approvalId()).canDecide());
        assertFalse(service.approval(actor,ticket.approvalId()).canDecide());
        var decision = new Decision(0L,"APPROVED",null);
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects:create'
            """);
        assertThrows(BusinessException.class, () -> service.decide(reviewer,ticket.approvalId(),decision));
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=NULL
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects:create'
            """);
        var id = service.decide(reviewer, ticket.approvalId(), decision).projectId();
        assertThrows(BusinessException.class, () -> service.decide(reviewer, ticket.approvalId(), decision));
        assertEquals(false,service.detail(outsider,id).get("canEdit"));
        assertEquals(false,service.detail(outsider,id).get("canEditNumber"));
        assertEquals(source.name(), service.detail(actor, id).get("sourceProvince"));
        assertEquals("A1", service.detail(actor, id).get("refNo"));
        assertEquals(1, service.kpi(outsider).projectCount());
        assertThrows(BusinessException.class, () -> service.save(reviewer, null, write));
        var filter = new FormalData.Filter("A1", "未计收",null,null,province.id(),null,false,null,null);
        assertEquals(1, service.list(actor,filter,0,20).totalElements());
        assertEquals(1, service.list(outsider,filter,0,20).totalElements());
        assertTrue(service.export(actor,filter).length>0);
        var rename = service.rename(actor,id,new FormalData.Rename(0L,"已确认"));
        assertThrows(BusinessException.class, () -> service.rename(actor,id,new FormalData.Rename(0L,"重复")));
        service.decide(reviewer,rename.approvalId(),decision);
        assertEquals(true, service.detail(actor,id).get("nameLocked"));
        var overwrite = json.convertValue(json.valueToTree(write).deepCopy(),com.fasterxml.jackson.databind.node.ObjectNode.class);
        overwrite.put("action","OVERWRITE").put("contractAmount",12);
        overwrite.putObject("existing").put("id",id.toString()).put("version",1);
        var update = service.save(actor,null,json.treeToValue(overwrite,FormalWrite.class));
        service.decide(reviewer,update.approvalId(),decision);
        assertEquals("已确认",service.detail(actor,id).get("unifiedName"));
        assertEquals(12,service.kpi(actor).contractTotal().intValueExact());
        overwrite.put("action","SKIP");
        assertEquals("SKIPPED",service.save(actor,null,json.treeToValue(overwrite,FormalWrite.class)).status());
        assertEquals(2L,service.detail(actor,id).get("version"));
        assertEquals(false,((Map<?,?>)service.conflict(outsider,new FormalData.NumberCheck("BIZ","a1"))
                .get("existing")).get("canEdit"));
        var reject = service.rename(actor,id,new FormalData.Rename(2L,"不生效"));
        service.decide(reviewer,reject.approvalId(),new Decision(0L,"REJECTED","驳回"));
        assertEquals(false,service.detail(actor,id).get("pendingApproval"));
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects:edit'
            """);
        assertEquals(false,service.detail(actor,id).get("canEdit"));
        assertEquals("已确认",service.detail(actor,id).get("unifiedName"));
    }

    @Nested
    class Governance {
        private final String url="/api/v1/formal-projects/governance/";
        private final String header="X-NDI-Actor-Id";

        @Test void repairMissingContractForDigitalEntry() throws Exception {
            var mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            var admin=user("SYSTEM_ADMIN",null);
            var home=service.reference(admin).provinces().getFirst().id();
            var id=insertEffectiveRevenue(admin,"2026-05",home,false,"--","C","数字化",null,
                    "格物工业互联网平台","项目","省","公司",BigDecimal.TEN,home,Instant.now());
            mvc.perform(get(url+"overview").header(header,admin))
                    .andExpect(jsonPath("$.data.invalidBizNo[0].reasonCode").value("MISSING_REFERENCE"));
            mvc.perform(post(url+"invalid-biz-no/"+id+"/fix").header(header,admin).contentType("application/json")
                    .content("{\"contractNo\":\"　NEW-HT　\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.project.refNo").value("NEW-HT"));
            assertEquals("NEW-HT",jdbc.queryForObject("""
                    SELECT source_fields->>'$."合同编号"' FROM revenue_entry
                    WHERE id=UUID_TO_BIN(?) AND contract_no=sync_candidate AND NOT sync_fallback
                    """,String.class,id.toString()));
        }

        @Test void repairSkippedAndRecalculateWithoutHidingNegative() throws Exception {
            var mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            var admin=user("SYSTEM_ADMIN",null);
            var provinces=service.reference(admin).provinces();
            UUID home=provinces.getFirst().id(), other=provinces.getLast().id();
            var reporter=user("PROVINCE_REPORTER",other);
            var bad=insertEffectiveRevenue(admin,"2026-02",home,false,"","A","网络化","X".repeat(101),
                    "5G","项目","省","公司",new BigDecimal("-1.000000000000001"),home,Instant.now());
            feeMonth(bad,"2024-08");
            var missing=insertEffectiveRevenue(admin,"2026-02",null,true,"GOV-C","B","数字化",null,
                    "格物工业互联网平台","项目","具体组织","未知组织",BigDecimal.TEN,null,Instant.now());
            mvc.perform(get(url+"overview").header(header,admin))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.counts.invalidBizNo").value(1))
                    .andExpect(jsonPath("$.data.invalidBizNo[0].entryId").value(bad.toString()))
                    .andExpect(jsonPath("$.data.invalidBizNo[0].feeMonth").value("2024-08"))
                    .andExpect(jsonPath("$.data.counts.missingProvince").value(1));
            mvc.perform(get(url+"overview").header(header,reporter))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.counts.invalidBizNo").value(0))
                    .andExpect(jsonPath("$.data.lastBackfill").doesNotExist());
            mvc.perform(post(url+"backfill").header(header,reporter)).andExpect(status().isForbidden());
            String fix=url+"invalid-biz-no/"+bad+"/fix";
            String body="{\"businessNo\":\"GOV-VALID\"}";
            mvc.perform(post(fix).header(header,reporter).contentType("application/json").content(body))
                    .andExpect(status().isForbidden());
            mvc.perform(post(fix).header(header,admin).contentType("application/json").content("{\"businessNo\":\" -- \"}"))
                    .andExpect(status().isBadRequest());
            for (int i=0;i<2;i++) mvc.perform(post(fix).header(header,admin).contentType("application/json").content(body))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.cleared").value(true))
                    .andExpect(jsonPath("$.data.project.revenueTotal").value("-0.0001000000000000001"));
            mvc.perform(post(url+"missing-province/"+missing+"/fix").header(header,admin)
                    .contentType("application/json").content("{\"provinceId\":\""+home+"\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.project.provinceId").value(home.toString()));
            mvc.perform(get(url+"overview").header(header,admin).param("province",home.toString()))
                    .andExpect(jsonPath("$.data.counts.invalidBizNo").value(0))
                    .andExpect(jsonPath("$.data.negativeNet[0].entries[0].feeMonth").value("2024-08"))
                    .andExpect(jsonPath("$.data.counts.negativeNet").value(1));
            var id=revenueSync.syncByRef(admin,"BIZ","GOV-VALID").projectId();
            String recalc=url+"negative-net/"+id+"/recalculate";
            mvc.perform(post(recalc).header(header,admin)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.cleared").value(false));
            insertEffectiveRevenue(admin,"2026-03",home,false,"","D","网络化","GOV-VALID",
                    "5G","项目","省","公司",new BigDecimal("1.000000000000001"),home,Instant.now());
            mvc.perform(post(recalc).header(header,admin)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.cleared").value(true));
            mvc.perform(post(url+"backfill").header(header,admin)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.skippedCount").value(0));
            mvc.perform(get(url+"overview").header(header,admin)).andExpect(jsonPath("$.data.counts.missingProvince").value(0))
                    .andExpect(jsonPath("$.data.counts.negativeNet").value(0))
                    .andExpect(jsonPath("$.data.lastBackfill.status").value("SUCCEEDED"));
        }

        @Test void ignoresMissingMemberOfSyncableGroupAndHidesSkippedRowsWithoutRevenueView() throws Exception {
            var mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            var admin=user("SYSTEM_ADMIN",null);
            var home=service.reference(admin).provinces().getFirst().id();
            insertEffectiveRevenue(admin,"2026-02",null,true,"GOV-MIX","A","数字化",null,
                    "格物工业互联网平台","项目","具体组织","未知组织",BigDecimal.TEN,null,Instant.now());
            insertEffectiveRevenue(admin,"2026-03",home,false,"GOV-MIX","B","数字化",null,
                    "格物工业互联网平台","项目","省","公司",BigDecimal.ONE,home,Instant.now());
            insertEffectiveRevenue(admin,"2026-03",home,false,"","C","网络化",null,
                    "5G","项目","省","公司",BigDecimal.ONE,home,Instant.now());
            mvc.perform(get(url+"overview").header(header,admin))
                    .andExpect(jsonPath("$.data.counts.missingProvince").value(0))
                    .andExpect(jsonPath("$.data.counts.invalidBizNo").value(1));
            backfillService.triggerManual(admin);
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='revenue:view'
                    """);
            mvc.perform(get(url+"overview").header(header,admin))
                    .andExpect(jsonPath("$.data.counts.invalidBizNo").value(0))
                    .andExpect(jsonPath("$.data.lastBackfill.skippedItems.length()").value(0));
        }

        @Test void confirmsThenReopensForAnotherEntryInSameForeignProvince() throws Exception {
            var mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            var admin=user("SYSTEM_ADMIN",null);
            var provinces=service.reference(admin).provinces();
            UUID home=provinces.getFirst().id(), other=provinces.getLast().id();
            for (var province : List.of(home,other)) {
                insertEffectiveRevenue(admin,"2026-02",province,false,"GOV-A",province.equals(home)?"A":"B",
                        "数字化",null,"格物工业互联网平台","项目","省","公司",BigDecimal.TEN,province,Instant.now());
            }
            var id=revenueSync.syncByRef(admin,"CONTRACT","GOV-A").projectId();
            mvc.perform(get(url+"overview").header(header,admin).param("keyword","GOV-A"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.counts.attributionConflict").value(1))
                    .andExpect(jsonPath("$.data.attributionConflict[0].entries.length()").value(2));
            mvc.perform(post(url+"attribution-conflict/"+id+"/resolve").header(header,admin)
                    .contentType("application/json").content("{\"provinceId\":\""+home+"\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.cleared").value(true));
            backfillService.triggerManual(admin);
            assertEquals(false,service.detail(admin,id).get("attributionConflict"));
            assertEquals(home,service.detail(admin,id).get("provinceId"));
            insertEffectiveRevenue(admin,"2026-03",other,false,"GOV-A","C","数字化",null,
                    "格物工业互联网平台","项目","省","公司",BigDecimal.ONE,other,Instant.now());
            revenueSync.syncByRef(admin,"CONTRACT","GOV-A");
            assertEquals(true,service.detail(admin,id).get("attributionConflict"));
        }

        @Test void enforcesDedicatedGovernancePermissionsWithoutViewFallback() throws Exception {
            var mvc=MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();
            var admin=user("SYSTEM_ADMIN",null);
            var reviewer=user("GROUP_REVIEWER",null);
            var provinces=service.reference(admin).provinces();
            UUID home=provinces.getFirst().id(), other=provinces.getLast().id();

            var badEntry=insertEffectiveRevenue(admin,"2026-02",home,false,"","A","网络化","X".repeat(101),
                    "5G","项目","省","公司",new BigDecimal("-5"),home,Instant.now());
            var missingEntry=insertEffectiveRevenue(admin,"2026-02",null,true,"GOV-P","B","数字化",null,
                    "格物工业互联网平台","项目","具体组织","未知组织",BigDecimal.TEN,null,Instant.now());
            for (var province : List.of(home,other)) {
                insertEffectiveRevenue(admin,"2026-02",province,false,"GOV-C",province.equals(home)?"C1":"C2",
                        "数字化",null,"格物工业互联网平台","项目","省","公司",BigDecimal.TEN,province,Instant.now());
            }
            var conflictId=revenueSync.syncByRef(admin,"CONTRACT","GOV-C").projectId();
            insertEffectiveRevenue(admin,"2026-02",home,false,"GOV-NEG","N1","数字化",null,
                    "格物工业互联网平台","项目","省","公司",new BigDecimal("-2"),home,Instant.now());
            var negId=revenueSync.syncByRef(admin,"CONTRACT","GOV-NEG").projectId();

            // Revoke projects.governance:view and :edit while keeping projects:view and :edit -> overview returns 403.
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key IN ('projects.governance:view','projects.governance:edit')
                    """);
            mvc.perform(get(url+"overview").header(header,admin)).andExpect(status().isForbidden());

            // Restore only :view (no :edit) for both SYSTEM_ADMIN and GROUP_REVIEWER -> read 200, all mutations 403.
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NULL
                    WHERE role_code='SYSTEM_ADMIN' AND permission_key='projects.governance:view'
                    """);
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='GROUP_REVIEWER' AND permission_key='projects.governance:edit'
                    """);
            for (UUID actor : List.of(admin, reviewer)) {
                mvc.perform(get(url+"overview").header(header,actor)).andExpect(status().isOk());
                mvc.perform(post(url+"attribution-conflict/"+conflictId+"/resolve").header(header,actor)
                        .contentType("application/json").content("{\"provinceId\":\""+home+"\"}"))
                        .andExpect(status().isForbidden());
                mvc.perform(post(url+"negative-net/"+negId+"/recalculate").header(header,actor))
                        .andExpect(status().isForbidden());
                mvc.perform(post(url+"invalid-biz-no/"+badEntry+"/fix").header(header,actor)
                        .contentType("application/json").content("{\"businessNo\":\"GOV-FIXED\"}"))
                        .andExpect(status().isForbidden());
                mvc.perform(post(url+"missing-province/"+missingEntry+"/fix").header(header,actor)
                        .contentType("application/json").content("{\"provinceId\":\""+home+"\"}"))
                        .andExpect(status().isForbidden());
            }

            // Backfill remains SYSTEM_ADMIN exclusive regardless of governance:edit.
            mvc.perform(post(url+"backfill").header(header,admin)).andExpect(status().isOk());
            mvc.perform(post(url+"backfill").header(header,reviewer)).andExpect(status().isForbidden());
        }
    }

    private void feeMonth(UUID id, String month) {
        jdbc.update("""
                UPDATE revenue_entry SET source_fields=JSON_SET(source_fields,'$."费用账期"',?)
                WHERE id=UUID_TO_BIN(?)
                """,month,id.toString());
    }

    private UUID insertEffectiveRevenue(
            UUID actor,
            String accountMonth,
            UUID provinceId,
            boolean specificOrg,
            String contractNo,
            String clauseNo,
            String category,
            String bizNo,
            String productName,
            String projectName,
            String sourceProvince,
            String sourceOrg,
            BigDecimal recognizedAmountYuan,
            UUID integratedProvinceId,
            Instant recognizedAt) {
        UUID id = UUID.randomUUID();
        String sourceFields = """
                {"三化分类":"%s","产品名称":"%s","项目名称":"%s","省份名称":"%s","地市/组织名称":"%s","业务号码/项目编号":%s}
                """.formatted(
                category,
                productName,
                projectName == null ? "" : projectName,
                sourceProvince == null ? "" : sourceProvince,
                sourceOrg == null ? "" : sourceOrg,
                bizNo == null ? "null" : "\"" + bizNo + "\"");
        String recognition = integratedProvinceId == null
                ? """
                  {"reportedProjectName":"%s","projectStatus":"已验收"}
                  """.formatted(projectName == null ? "" : projectName)
                : """
                  {"reportedProjectName":"%s","projectStatus":"已验收","integratedProvinceId":"%s"}
                  """.formatted(projectName == null ? "" : projectName, integratedProvinceId);
        var ref=com.pluto.ndi.formal.dto.RevenueReference.of(contractNo,bizNo);
        jdbc.update("""
                INSERT INTO revenue_entry (
                    sync_candidate,sync_fallback,
                    id, account_month, province_id, specific_organization, contract_no, clause_no,
                    clause_amount, source_amount, source_fields, recognition,
                    recognized_amount, recognized_by, recognized_at,
                    created_by, created_at, updated_at
                ) VALUES (
                    ?, ?, UUID_TO_BIN(?), ?, UUID_TO_BIN(?), ?, ?, ?,
                    ?, ?, JSON_SET(CAST(? AS JSON), '$."费用账期"', ?), CAST(? AS JSON),
                    ?, UUID_TO_BIN(?), ?,
                    UUID_TO_BIN(?), ?, ?
                )
                """,
                ref.candidate(),ref.fallback(),id.toString(),
                accountMonth + "-01",
                provinceId == null ? null : provinceId.toString(),
                specificOrg,
                contractNo,
                clauseNo,
                recognizedAmountYuan.abs(),
                recognizedAmountYuan.abs(),
                sourceFields, accountMonth,
                recognition,
                recognizedAmountYuan,
                actor.toString(),
                Timestamp.from(recognizedAt),
                actor.toString(),
                Timestamp.from(recognizedAt),
                Timestamp.from(recognizedAt));
        return id;
    }

    @Nested
    class RegionMigration {
        @Test void upgradesInactiveAndActiveRowsAndCanResumeWithoutBusinessChanges() throws Exception {
            var database=isolatedDatabase("formal_region_upgrade");
            var ds=new org.springframework.jdbc.datasource.DriverManagerDataSource(
                    database.getJdbcUrl(),database.getUsername(),database.getPassword());
            org.flywaydb.core.Flyway.configure().outOfOrder(true).dataSource(ds).target("5").load().migrate();
            var sql=new JdbcTemplate(ds);
            sql.update("""
                    INSERT INTO organization_city
                    SELECT UUID_TO_BIN(UUID()),id,'region-copy','广州市',TRUE
                    FROM organization_province WHERE province_code='320000'
                    """);
            sql.update("UPDATE organization_city SET enabled=FALSE WHERE city_code='440300'");
            sql.update("""
                    INSERT INTO formal_project(id,ref_type,ref_no,source_org,source_province,province_id,
                            contract_amount,net5g,gewu,big_data,wangwu,
                            unified_name,version_no,created_by,created_at,updated_by,updated_at,deleted_at)
                    WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<800)
                    SELECT UUID_TO_BIN(UUID()),'CONTRACT',CONCAT('R',n),
                        CASE n WHEN 3 THEN '深圳' ELSE '广州分公司' END,
                        CASE WHEN n<=3 THEN '广东' WHEN n=4 THEN '江苏省' ELSE '未知' END,
                        p.id,10,0,8,0,0,'历史',17,UUID_TO_BIN(UUID()),NOW(),UUID_TO_BIN(UUID()),NOW(6),IF(n=2,NOW(),NULL)
                    FROM seq JOIN organization_province p ON p.province_code='110000'
                    """);
            String business="SELECT ref_no,source_org,source_province,updated_at,version_no,deleted_at FROM formal_project ORDER BY id";
            var before=sql.queryForList(business);
            var flyway=org.flywaydb.core.Flyway.configure().outOfOrder(true).dataSource(ds).load();
            flyway.migrate();
            flyway.validate();
            assertEquals(List.of("440100","440100","-","region-copy"),sql.queryForList("""
                    SELECT COALESCE(c.city_code,'-') FROM formal_project p
                    LEFT JOIN organization_city c ON p.source_city_id=c.id
                    WHERE p.source_province_id IS NOT NULL ORDER BY ref_no
                    """,String.class));
            try (var connection=ds.getConnection()) {
                assertEquals(0,db.migration.V7__formal_region_backfill.backfill(connection));
                sql.update("UPDATE formal_project SET source_city_id=NULL WHERE ref_no='R2'");
                assertEquals(1,db.migration.V7__formal_region_backfill.backfill(connection));
                assertEquals(0,db.migration.V7__formal_region_backfill.backfill(connection));
            }
            assertEquals(before,sql.queryForList(business));
            var gd=sql.queryForObject("SELECT id FROM organization_province WHERE province_code='440000'",byte[].class);
            var gz=sql.queryForObject("SELECT id FROM organization_city WHERE city_code='440100'",byte[].class);
            sql.queryForList("ANALYZE TABLE formal_project");
            String plan=sql.queryForObject("""
                    EXPLAIN ANALYZE SELECT COUNT(*) FROM formal_project p WHERE p.active_key=1 AND
                    (p.province_id IN (?) OR p.city_id=? OR p.source_province_id IN (?) OR p.source_city_id=?)
                    """,String.class,gd,gz,gd,gz);
            assertTrue(plan.contains("ix_formal_source_province_active"),plan);
            assertTrue(plan.contains("ix_formal_source_city_active"),plan);
        }
    }

    @Nested
    class RevenueSyncAndBackfill {
        @Test void migrateFeeYearsFromV2AndReplayWithoutChangingRows() throws Exception {
            var db=isolatedDatabase("formal_year_upgrade");
            var ds=new org.springframework.jdbc.datasource.DriverManagerDataSource(
                    db.getJdbcUrl(),db.getUsername(),db.getPassword());
            org.flywaydb.core.Flyway.configure().outOfOrder(true).dataSource(ds).target("2").load().migrate();
            var sql=new JdbcTemplate(ds);
            for (String ref:List.of("A","B","C")) {
                sql.update("""
                        INSERT INTO formal_project(id,ref_type,ref_no,source_org,source_province,province_id,
                            unified_name,auto_created,revenue_years,created_by,created_at,updated_by,updated_at)
                        SELECT UUID_TO_BIN(UUID()),'CONTRACT',?,'公司','省',id,'项目',TRUE,JSON_ARRAY(1999),
                            UUID_TO_BIN(UUID()),NOW(),UUID_TO_BIN(UUID()),NOW() FROM organization_province LIMIT 1
                        """,ref);
            }
            sql.update("""
                    INSERT INTO formal_ref_alias(id,ref_no,owner_id,created_at,deleted_at)
                    SELECT UUID_TO_BIN(UUID()),'OLD',id,NOW(),NULL FROM formal_project WHERE ref_no='A'
                    UNION ALL
                    SELECT UUID_TO_BIN(UUID()),'DEAD',id,NOW(),NOW() FROM formal_project WHERE ref_no='A'
                    """);
            sql.update("""
                    INSERT INTO revenue_entry(id,specific_organization,account_month,contract_no,sync_candidate,
                        clause_no,source_fields,recognition,recognized_amount,created_by,created_at,updated_at,deleted_at)
                    SELECT UUID_TO_BIN(UUID()),TRUE,'2026-01-01',ref,ref,UUID(),JSON_OBJECT('费用账期',fee),
                        IF(fee='2019-01',NULL,JSON_OBJECT()),amount,UUID_TO_BIN(UUID()),NOW(),NOW(),
                        IF(fee='2018-01',NOW(),NULL)
                    FROM (SELECT 'A' ref,'2025-12' fee,1 amount UNION ALL SELECT 'A','202501',1
                        UNION ALL SELECT 'OLD','2023-01',-1 UNION ALL SELECT 'DEAD','2022-01',1
                        UNION ALL SELECT 'A','2021-01',0 UNION ALL SELECT 'A','2020-01',NULL
                        UNION ALL SELECT 'A','2019-01',1 UNION ALL SELECT 'A','2018-01',1
                        UNION ALL SELECT 'B','2024-13',1 UNION ALL SELECT 'B','2024-00',1
                        UNION ALL SELECT 'B','w024-01',1 UNION ALL SELECT 'B','',1 UNION ALL SELECT 'B',NULL,1) e
                    """);
            org.flywaydb.core.Flyway.configure().outOfOrder(true).dataSource(ds).target("3").load().migrate();
            assertEquals(List.of("[2023, 2025]","[]","[]"),
                    sql.queryForList("SELECT revenue_years FROM formal_project ORDER BY ref_no",String.class));
            var migration=new org.springframework.core.io.ClassPathResource(
                    "db/migration/V3__formal_revenue_fee_years.sql");
            assertEquals(0,sql.update(migration.getContentAsString(java.nio.charset.StandardCharsets.UTF_8)));
            assertEquals(13,sql.queryForObject("SELECT COUNT(*) FROM revenue_entry",Integer.class));
        }

        @Test void invalidMonthsKeepAmountsAndEntriesWithoutInventingYears() {
            var admin=user("SYSTEM_ADMIN",null);
            var home=service.reference(admin).provinces().getFirst().id();
            int count=0;
            for (String month:new String[]{null,"","2024-00","2024-13","x024-01","2024/01","2024-1"}) {
                var entry=insertEffectiveRevenue(admin,"2026-05",home,false,"INVALID","C"+(++count),
                        "数字化",null,"产品","项目","省","公司",BigDecimal.TEN,home,Instant.now());
                feeMonth(entry,month);
            }
            var project=revenueSync.syncByRef(admin,"CONTRACT","INVALID").projectId();
            var detail=service.detail(admin,project);
            assertEquals(List.of(),detail.get("revenueYears"));
            assertEquals(count,detail.get("revenueEntryCount"));
            assertEquals(0,new BigDecimal("0.007").compareTo(new BigDecimal((String)detail.get("revenueTotal"))));
            var summary=(FormalData.LinkedRevenueSummary)detail.get("linkedRevenueSummary");
            assertEquals(count,summary.entries().size());
            summary.entries().forEach(e -> assertNull(e.feeMonth()));
        }


        @Test void interruptedRunReclaimsAndSweepsOrphansWithoutLosingAliasOwner() {
            UUID actor=user("SYSTEM_ADMIN",null);
            UUID province=service.reference(actor).provinces().getFirst().id();
            for (String n : List.of("TEMP","EDITED")) {
                insertEffectiveRevenue(actor,"2026-12",province,false,"--",n,"数字化",n,"产品","名称",
                        "省","公司",BigDecimal.ONE,province,Instant.now());
                revenueSync.syncByRef(actor,"BIZ",n);
            }
            UUID owner=revenueSync.syncByRef(actor,"CONTRACT","TEMP").projectId();
            assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM formal_project WHERE biz_no_fallback",Integer.class));
            jdbc.update("UPDATE formal_project SET manually_edited=1 WHERE ref_no='EDITED'");
            jdbc.update("""
                    INSERT INTO formal_ref_alias(id,ref_no,owner_id,created_at)
                    VALUES(UUID_TO_BIN(UUID()),'OLD',UUID_TO_BIN(?),UTC_TIMESTAMP(6))
                    """,owner.toString());
            jdbc.update("UPDATE revenue_entry SET deleted_at=UTC_TIMESTAMP(6)");
            jdbc.update("""
                    INSERT INTO formal_revenue_backfill_run(id,run_key,trigger_mode,status,started_at)
                    VALUES(UUID_TO_BIN(UUID()),'UNIFIED_CONTRACT_V97','STARTUP','RUNNING',UTC_TIMESTAMP(6)),
                          (UUID_TO_BIN(UUID()),'STARTUP_INITIAL_BACKFILL_V1','STARTUP','SUCCEEDED',UTC_TIMESTAMP(6))
                    """);
            assertTrue(backfillService.runStartupIfNeeded().isPresent());
            assertTrue(backfillService.runStartupIfNeeded().isEmpty());
            assertEquals("EDITED",jdbc.queryForObject("""
                    SELECT ref_no FROM formal_project WHERE active_key=1 AND revenue_status='未计收' AND revenue_total=0
                    """,String.class));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM formal_project WHERE active_key=1",Integer.class));
            insertEffectiveRevenue(actor,"2026-12",province,false,"OLD","N","网络化","IGNORED","产品","名称",
                    "省","公司",new BigDecimal("0.000000000000001"),province,Instant.now());
            assertEquals(owner,revenueSync.syncByRef(actor,"CONTRACT","OLD").projectId());
            var version=jdbc.queryForObject("SELECT version_no FROM formal_project WHERE ref_no='TEMP'",Long.class);
            backfillService.triggerManual(actor);
            assertEquals(version,jdbc.queryForObject("SELECT version_no FROM formal_project WHERE ref_no='TEMP'",Long.class));
        }

        @Test void realContractWinsWhenFallbackAndRealNumberShareAnAutoCreatedProject() {
            UUID actor=user("SYSTEM_ADMIN",null);
            UUID province=service.reference(actor).provinces().getFirst().id();
            insertEffectiveRevenue(actor,"2026-12",province,false,"","A","智能化","ABC","产品","名称",
                    "省","公司",BigDecimal.ONE,province,Instant.now());
            insertEffectiveRevenue(actor,"2026-12",province,false,"abc","B","网络化","other","产品","名称",
                    "省","公司",BigDecimal.TEN,province,Instant.now());
            backfillService.triggerManual(actor);
            assertEquals(2,jdbc.queryForObject("""
                    SELECT revenue_entry_count FROM formal_project WHERE ref_no='ABC' AND NOT biz_no_fallback
                    """,Integer.class));
        }


        @Test
        void autoProjectReadApiKeepsNullsPrecisionAndEffectiveDetails() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst();
            var instant = Instant.parse("2026-05-10T08:00:00Z");
            var entry = insertEffectiveRevenue(admin, "2026-05", province.id(), false, "READ-01", "C1",
                    "数字化", null, "格物平台", "自动项目", province.name(), "测试分公司",
                    new BigDecimal("0.000000000000001"), province.id(), instant);
            feeMonth(entry,"202412");
            var project = revenueSync.syncByRef(admin, "CONTRACT", "READ-01").projectId();
            var mvc = MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class))
                    .build();
            String path = "/api/v1/formal-projects";
            String header = "X-NDI-Actor-Id";
            mvc.perform(get(path).header(header, admin).param("attributionConflict", "false")
                            .param("revenueStatus", "已计收（无签约额）").param("revenueYear", "2024"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalElements").value(1))
                    .andExpect(jsonPath("$.data.items[0].autoCreated").value(true))
                    .andExpect(jsonPath("$.data.items[0].manuallyEdited").value(false))
                    .andExpect(jsonPath("$.data.items[0].attributionConflict").value(false))
                    .andExpect(jsonPath("$.data.items[0].revenueName").value("自动项目"))
                    .andExpect(jsonPath("$.data.items[0].revenueYears[0]").value(2024))
                    .andExpect(jsonPath("$.data.items[0].revenueTotal").value("0.0000000000000000001"))
                    .andExpect(jsonPath("$.data.items[0].products").value(org.hamcrest.Matchers.nullValue()))
                    .andExpect(jsonPath("$.data.items[0].pendingRevenue").value(org.hamcrest.Matchers.nullValue()))
                    .andExpect(jsonPath("$.data.items[0].completionRate").value(org.hamcrest.Matchers.nullValue()));
            mvc.perform(get(path + "/" + project).header(header, admin))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.pendingRevenue").value(org.hamcrest.Matchers.nullValue()))
                    .andExpect(jsonPath("$.data.linkedRevenueSummary.effectiveEntryCount").value(1))
                    .andExpect(jsonPath("$.data.linkedRevenueSummary.hasNegativeOffset").value(false))
                    .andExpect(jsonPath("$.data.linkedRevenueSummary.entries[0].entryId").value(entry.toString()))
                    .andExpect(jsonPath("$.data.linkedRevenueSummary.entries[0].feeMonth").value("2024-12"))
                    .andExpect(jsonPath("$.data.linkedRevenueSummary.entries[0].mappedPlatform").value("格物工业互联网平台"))
                    .andExpect(jsonPath("$.data.linkedRevenueSummary.entries[0].recognizedAmountYuan").value("0.000000000000001"));
            mvc.perform(get(path + "/national-kpis").header(header, admin))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.projectCount").value(0))
                    .andExpect(jsonPath("$.data.fourProductTotal").value(0))
                    .andExpect(jsonPath("$.data.completionRate").value(org.hamcrest.Matchers.nullValue()));
            var filter = new FormalData.Filter("READ-01", null, null, null, null, null, null, false,null);
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(service.export(admin, filter)))) {
                var row = book.getSheetAt(0).getRow(1);
                for (int col = 13; col <= 17; col++) assertEquals("", row.getCell(col).getStringCellValue());
                assertEquals(1e-19, row.getCell(18).getNumericCellValue());
            }
        }

        @Test
        void autoCreatePrecisionMappingOffsetAndAutoSoftDelete() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var provinces = service.reference(admin).provinces();
            var province = provinces.getFirst();

            jdbc.update("""
                    INSERT INTO digital_product_mapping (
                        id, product_name, target_platform, enabled, remark,
                        created_by, created_at, updated_by, updated_at
                    ) VALUES (
                        UUID_TO_BIN(?), '定制工业平台X', '格物工业互联网平台', TRUE, 'SLICE-01b test',
                        UUID_TO_BIN(?), UTC_TIMESTAMP(6), UUID_TO_BIN(?), UTC_TIMESTAMP(6)
                    )
                    """, UUID.randomUUID().toString(), admin.toString(), admin.toString());

            BigDecimal amountYuan = new BigDecimal("12345.123456789012345");
            UUID e1 = insertEffectiveRevenue(
                    admin, "2026-05", province.id(), false,
                    "SYNC-HT-001", "C1", "数字化", null,
                    "定制工业平台X", "高精度自动建项测试", province.name(), "测试分公司",
                    amountYuan, province.id(), Instant.parse("2026-05-10T08:00:00Z"));

            var created = revenueSync.syncByRef(admin, "CONTRACT", "SYNC-HT-001");
            assertEquals(SyncOutcome.CREATED, created.outcome());
            assertNotNull(created.projectId());

            var detail = service.detail(admin, created.projectId());
            assertEquals(true, detail.get("autoCreated"));
            assertEquals(false, detail.get("manuallyEdited"));
            assertNull(detail.get("contractAmount"));
            assertNull(detail.get("products"));
            assertNull(detail.get("cityId"));
            assertNull(detail.get("completionRate"));
            assertEquals(province.id(), detail.get("provinceId"));
            assertEquals("已计收（无签约额）", detail.get("revenueStatus"));
            assertEquals(1, detail.get("revenueEntryCount"));
            assertEquals(false, detail.get("attributionConflict"));
            assertEquals("1.2345123456789012345", detail.get("revenueTotal"));
            var revProducts = (FormalData.ProductAmounts) detail.get("revenueProducts");
            assertEquals("1.2345123456789012345", revProducts.gewu());
            var filter = new FormalData.Filter("SYNC-HT-001", null, null, null, null, null, null, null,null);
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(service.export(admin, filter)))) {
                assertEquals("1.2345123456789012345", book.getSheetAt(0).getRow(1).getCell(18).getStringCellValue());
            }
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM project_project", Integer.class));
            assertEquals(1, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event
                    WHERE resource_type = 'FORMAL_PROJECT' AND resource_id = UUID_TO_BIN(?)
                      AND event_type = 'REVENUE_SYNC_CREATE'
                    """, Integer.class, created.projectId().toString()));

            // 正负冲销净额 = 0：保留纯自动建项项目并置「未计收」
            UUID e2 = insertEffectiveRevenue(
                    admin, "2026-06", province.id(), false,
                    "SYNC-HT-001", "C2", "数字化", null,
                    "定制工业平台X", "高精度自动建项测试", province.name(), "测试分公司",
                    amountYuan.negate(), province.id(), Instant.parse("2026-06-10T08:00:00Z"));
            assertEquals(SyncOutcome.UPDATED, revenueSync.syncByRef(admin, "CONTRACT", "SYNC-HT-001").outcome());
            var netZeroDetail = service.detail(admin, created.projectId());
            assertEquals("未计收", netZeroDetail.get("revenueStatus"));
            assertEquals(2, netZeroDetail.get("revenueEntryCount"));

            var offsets = (FormalData.LinkedRevenueSummary) netZeroDetail.get("linkedRevenueSummary");
            assertTrue(offsets.hasNegativeOffset());
            assertEquals(2, offsets.effectiveEntryCount());
            assertEquals(amountYuan.negate().toPlainString(), offsets.entries().getLast().recognizedAmountYuan());

            // 净额 < 0：保留并置「计收异常」
            UUID e3 = insertEffectiveRevenue(
                    admin, "2026-07", province.id(), false,
                    "SYNC-HT-001", "C3", "数字化", null,
                    "定制工业平台X", "高精度自动建项测试", province.name(), "测试分公司",
                    new BigDecimal("-100.00"), province.id(), Instant.parse("2026-07-10T08:00:00Z"));
            assertEquals(SyncOutcome.UPDATED, revenueSync.syncByRef(admin, "CONTRACT", "SYNC-HT-001").outcome());
            assertEquals("计收异常", service.detail(admin, created.projectId()).get("revenueStatus"));

            // 全部有效计收软删（条数归 0）：纯自动建项自动软删
            jdbc.update("""
                    UPDATE revenue_entry SET deleted_at = UTC_TIMESTAMP(6)
                    WHERE id IN (UUID_TO_BIN(?), UUID_TO_BIN(?), UUID_TO_BIN(?))
                    """, e1.toString(), e2.toString(), e3.toString());
            assertEquals(SyncOutcome.SOFT_DELETED, revenueSync.syncByRef(admin, "CONTRACT", "SYNC-HT-001").outcome());
            assertEquals(0, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM formal_project WHERE id = UUID_TO_BIN(?) AND active_key = 1
                    """, Integer.class, created.projectId().toString()));
            assertEquals(1, jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event
                    WHERE resource_type = 'FORMAL_PROJECT' AND resource_id = UUID_TO_BIN(?)
                      AND event_type = 'REVENUE_SYNC_SOFT_DELETE'
                    """, Integer.class, created.projectId().toString()));
        }

        @Test
        void syncCompletesAtRoundedTaxThresholdWithoutRescalingCompletionRate() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var province = service.reference(admin).provinces().getFirst();
            var write = json.readValue("""
                    {"action":"CREATE","refType":"CONTRACT","refNo":"ROUND-94",
                     "unifiedName":"门槛项目","contractName":"门槛合同",
                     "sourceOrg":"人工组织","sourceProvince":"%s","provinceId":"%s",
                     "contractAmount":100,"products":{"gewu":100}}
                    """.formatted(province.name(), province.id()), FormalWrite.class);
            var id = service.save(admin, null, write).projectId();
            insertEffectiveRevenue(admin, "2026-03", province.id(), false, "ROUND-94", "C1", "数字化", null,
                    "格物平台", "门槛项目", province.name(), "人工组织", new BigDecimal("939950"),
                    province.id(), Instant.parse("2026-03-01T08:00:00Z"));
            revenueSync.syncByRef(admin, "CONTRACT", "ROUND-94");
            var detail = service.detail(admin, id);
            assertEquals("计收完成", detail.get("revenueStatus"));
            assertEquals(0, new BigDecimal("0.93995").compareTo((BigDecimal) detail.get("completionRate")));
        }

        @Test
        void mergeAutoCreatedByManualImportAndOpportunityConversionWithNameLockAndConflict() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var provinces = service.reference(admin).provinces();
            var provA = provinces.getFirst();
            var provB = provinces.getLast();

            // 1) 人工新建合并补全纯自动建项 + 归属冲突打标与消除 + name_locked 保护
            UUID conflictEntryA = insertEffectiveRevenue(
                    admin, "2026-03", provA.id(), false,
                    "MERGE-MANUAL-01", "C1", "数字化", null,
                    "格物平台", "计收原始名称", provA.name(), "A省组织",
                    new BigDecimal("40000"), provA.id(), Instant.parse("2026-03-01T08:00:00Z"));
            var auto1 = revenueSync.syncByRef(admin, "CONTRACT", "MERGE-MANUAL-01");
            assertEquals(SyncOutcome.CREATED, auto1.outcome());

            // 增加第二省分有效计收 -> 归属冲突 = true，纯自动建项归属切至最新 B 省
            insertEffectiveRevenue(
                    admin, "2026-04", provB.id(), false,
                    "MERGE-MANUAL-01", "C2", "数字化", null,
                    "格物平台", "计收更新名称", provB.name(), "B省组织",
                    new BigDecimal("20000"), provB.id(), Instant.parse("2026-04-01T08:00:00Z"));
            revenueSync.syncByRef(admin, "CONTRACT", "MERGE-MANUAL-01");
            assertRegion(auto1.projectId(),provB.id(),null);
            var conflictDetail = service.detail(admin, auto1.projectId());
            assertEquals(true, conflictDetail.get("attributionConflict"));
            assertEquals(provB.id(), conflictDetail.get("provinceId"));

            var conflictFilter = new FormalData.Filter(null, "已计收（无签约额）", null, null, null, null, null, true,null);
            assertEquals(1, service.list(admin, conflictFilter, 0, 20).totalElements());
            assertEquals(List.of(provA.name(), provB.name()),
                    ((FormalData.LinkedRevenueSummary) conflictDetail.get("linkedRevenueSummary")).distinctProvinces());

            // 人工新建同编号：合并补全签约额 10 万元（累计计收 6 万元 -> 部分计收，完成率 0.6），归属确认 A 省
            var manualWrite = json.readValue("""
                    {"action":"CREATE","refType":"CONTRACT","refNo":"MERGE-MANUAL-01",
                     "unifiedName":"人工正式名称","contractName":"人工正式合同名",
                     "sourceOrg":"人工组织","sourceProvince":"%s","provinceId":"%s",
                     "contractAmount":10,"products":{"gewu":10}}
                    """.formatted(provA.name(), provA.id()), FormalWrite.class);
            var manualMerged = service.save(admin, null, manualWrite);
            assertEquals("APPLIED", manualMerged.status());
            assertEquals(auto1.projectId(), manualMerged.projectId());

            var afterManual = service.detail(admin, auto1.projectId());
            assertEquals(true, afterManual.get("manuallyEdited"));
            assertEquals("部分计收", afterManual.get("revenueStatus"));
            assertEquals(0, new BigDecimal("4").compareTo((BigDecimal) afterManual.get("pendingRevenue")));
            assertEquals(0, new BigDecimal("0.6").compareTo((BigDecimal) afterManual.get("completionRate")));
            assertEquals(provA.id(), afterManual.get("provinceId"));
            assertEquals("人工正式合同名", afterManual.get("unifiedName"));

            // 锁定名称后，后续新计收不覆盖 unified_name，且不覆盖已确认归属 A 省
            service.rename(admin, auto1.projectId(),
                    new FormalData.Rename((Long) afterManual.get("version"), "人工锁定终名"));
            jdbc.update("UPDATE revenue_entry SET deleted_at = UTC_TIMESTAMP(6) WHERE id = UUID_TO_BIN(?)",
                    conflictEntryA.toString());
            revenueSync.syncByRef(admin, "CONTRACT", "MERGE-MANUAL-01");
            var afterLockAndConflictClear = service.detail(admin, auto1.projectId());
            assertEquals(false, afterLockAndConflictClear.get("attributionConflict"));
            assertEquals("人工锁定终名", afterLockAndConflictClear.get("unifiedName"));
            assertEquals(provA.id(), afterLockAndConflictClear.get("provinceId"));

            assertEquals(0, service.list(admin,
                    new FormalData.Filter(null, null, null, null, null, null, null, true,null), 0, 20).totalElements());
            assertEquals(1, ((FormalData.LinkedRevenueSummary)
                    afterLockAndConflictClear.get("linkedRevenueSummary")).effectiveEntryCount());

            // 2) 批量导入合并补全纯自动建项
            insertEffectiveRevenue(
                    admin, "2026-05", provA.id(), false,
                    "MERGE-IMP-01", "C1", "数字化", null,
                    "格物平台", "导入前自动建项", provA.name(), "A省组织",
                    new BigDecimal("100000"), provA.id(), Instant.parse("2026-05-01T08:00:00Z"));
            var autoImp = revenueSync.syncByRef(admin, "CONTRACT", "MERGE-IMP-01");
            assertEquals(SyncOutcome.CREATED, autoImp.outcome());

            byte[] workbookBytes;
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(batchService.template(admin)))) {
                var row = book.getSheetAt(0).createRow(1);
                String[] cells = {"导入正式名", "MERGE-IMP-01", "", "导入组织", provA.name(), provA.name(),
                        "", "", "", "", "", "", "", "8", "", "8"};
                for (int i = 0; i < cells.length; i++) {
                    row.createCell(i).setCellValue(cells[i]);
                }
                var out = new ByteArrayOutputStream();
                book.write(out);
                workbookBytes = out.toByteArray();
            }
            var preview = batchService.preview(admin, workbookBytes);
            assertTrue(preview.rows().getFirst().errors().isEmpty());
            var confirmResult = batchService.confirm(admin, preview.id(), new Confirm(0L, List.of()));
            assertEquals("APPLIED", confirmResult.status());
            assertRegion(autoImp.projectId(),provA.id(),null);
            var afterImport = service.detail(admin, autoImp.projectId());
            assertEquals(true, afterImport.get("manuallyEdited"));
            assertEquals("计收完成", afterImport.get("revenueStatus"));
            assertEquals(0, new BigDecimal("1.25").compareTo((BigDecimal) afterImport.get("completionRate")));

            var target = new FormalWrite.Target(autoImp.projectId(), (Long) afterImport.get("version"));
            assertEquals(FormalError.CONFLICT, assertThrows(BusinessException.class,
                    () -> batchService.delete(admin, List.of(target))).errorCode());

            // 3) 商机转签合并补全纯自动建项
            insertEffectiveRevenue(
                    admin, "2026-06", provA.id(), false,
                    "MERGE-CONV-01", "C1", "数字化", null,
                    "格物平台", "商机前自动建项", provA.name(), "A省组织",
                    new BigDecimal("50000"), provA.id(), Instant.parse("2026-06-01T08:00:00Z"));
            var autoConv = revenueSync.syncByRef(admin, "CONTRACT", "MERGE-CONV-01");
            assertEquals(SyncOutcome.CREATED, autoConv.outcome());

            var city = service.reference(admin).cities().stream()
                    .filter(c -> c.provinceId().equals(provA.id())).findFirst().orElseThrow();
            var opportunityId = opportunity(admin,provA.id());

            UUID conversionReqId = UUID.randomUUID();
            var conversion = new Conversion(
                    0L, provA.id(), city.id(), null, "CONTRACT", "MERGE-CONV-01",
                    "商机来源组织", provA.name(), new BigDecimal("10"),
                    new Products(BigDecimal.ZERO, new BigDecimal("10"), BigDecimal.ZERO, BigDecimal.ZERO));
            var source = new Conversion.Source(
                    opportunityId, provA.id(), city.id(), "商机转签项目名", "测试客户", "客户需求",
                    null, "场景", false);
            new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                conversionLedger.reserve(admin,conversionReqId, conversion, source, LocalDate.of(2026, 6, 15));
                conversionLedger.apply(admin, admin, conversionReqId, conversion, source, LocalDate.of(2026, 6, 15));
            });

            assertRegion(autoConv.projectId(),provA.id(),null);
            var afterConv = service.detail(admin, autoConv.projectId());
            assertEquals(true, afterConv.get("manuallyEdited"));
            assertEquals(opportunityId.toString(), afterConv.get("opportunityId"));
            assertEquals("商机转签项目名", afterConv.get("unifiedName"));
            assertEquals("部分计收", afterConv.get("revenueStatus"));
            assertEquals(0, new BigDecimal("0.5").compareTo((BigDecimal) afterConv.get("completionRate")));
        }

        @Test
        void startupIdempotentBackfillAdminRerunAndDirtyDataSkipReport() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var provinces = service.reference(admin).provinces();
            var province = provinces.getFirst();
            var reporter = user("PROVINCE_REPORTER", province.id());

            // 1) 正常有效计收
            insertEffectiveRevenue(
                    admin, "2026-02", province.id(), false,
                    "BF-OK-001", "C1", "数字化", null,
                    "格物工业互联网平台", "历史回填项目", province.name(), "省公司",
                    new BigDecimal("25000"), province.id(), Instant.parse("2026-02-15T08:00:00Z"));
            // 2) 历史脏数据：网络化空业务号码
            UUID emptyBizEntry = insertEffectiveRevenue(
                    admin, "2026-02", province.id(), false,
                    "--", "C2", "网络化", null,
                    "5G专网产品", "空业务号网络化", province.name(), "省公司",
                    new BigDecimal("10000"), null, Instant.parse("2026-02-16T08:00:00Z"));
            // 3) 历史脏数据：缺失归属省分（specific_organization=TRUE 且无映射表记录、无 integratedProvinceId）
            UUID missingProvEntry = insertEffectiveRevenue(
                    admin, "2026-02", null, true,
                    "BF-NOPROV-001", "C3", "数字化", null,
                    "格物工业互联网平台", "缺省分脏数据", "具体组织", "未知组织",
                    new BigDecimal("15000"), null, Instant.parse("2026-02-17T08:00:00Z"));

            feeMonth(emptyBizEntry,"2023-04");
            // 启动一次性幂等回填
            var firstStartup = backfillService.runStartupIfNeeded();
            assertTrue(firstStartup.isPresent());
            var report1 = firstStartup.get();
            assertEquals("STARTUP", report1.triggerMode());
            assertEquals("SUCCEEDED", report1.status());
            assertEquals(3, report1.scannedCount());
            assertEquals(1, report1.createdProjectCount());
            assertEquals(2, report1.skippedCount());
            assertTrue(report1.skippedItems().stream().anyMatch(
                    i -> i.entryId().equals(emptyBizEntry) && "2023-04".equals(i.feeMonth()) && "MISSING_REFERENCE".equals(i.reasonCode())));
            assertTrue(report1.skippedItems().stream().anyMatch(
                    i -> i.entryId().equals(missingProvEntry) && "MISSING_ATTRIBUTION_PROVINCE".equals(i.reasonCode())));
            assertEquals(1, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM formal_project WHERE active_key = 1", Integer.class));

            // 再次调用启动回填：幂等跳过
            assertTrue(backfillService.runStartupIfNeeded().isEmpty());

            // MockMvc 验证 SYSTEM_ADMIN 鉴权与幂等重跑
            var mvc = MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class))
                    .build();
            String actorHeader = "X-NDI-Actor-Id";

            mvc.perform(post("/api/v1/admin/formal-projects/revenue-backfill")
                            .header(actorHeader, reporter.toString()))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/formal-projects/revenue-backfill/latest")
                            .header(actorHeader, reporter.toString()))
                    .andExpect(status().isForbidden());

            mvc.perform(post("/api/v1/admin/formal-projects/revenue-backfill")
                            .header(actorHeader, admin.toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.triggerMode").value("MANUAL"))
                    .andExpect(jsonPath("$.data.status").value("SUCCEEDED"))
                    .andExpect(jsonPath("$.data.scannedCount").value(3))
                    .andExpect(jsonPath("$.data.createdProjectCount").value(0))
                    .andExpect(jsonPath("$.data.updatedProjectCount").value(0))
                    .andExpect(jsonPath("$.data.skippedCount").value(2));

            // 重跑后不产生重复项目，金额不翻倍
            assertEquals(1, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM formal_project WHERE active_key = 1", Integer.class));
            BigDecimal revenueTotal = jdbc.queryForObject("""
                    SELECT revenue_total FROM formal_project
                    WHERE active_key = 1 AND ref_type = 'CONTRACT' AND ref_no = 'BF-OK-001'
                    """, BigDecimal.class);
            assertEquals(0, new BigDecimal("2.5").compareTo(revenueTotal));

            mvc.perform(get("/api/v1/admin/formal-projects/revenue-backfill/latest")
                            .header(actorHeader, admin.toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.triggerMode").value("MANUAL"))
                    .andExpect(jsonPath("$.data.skippedItems.length()").value(2));
        }
    }

    @Nested
    class Sorting {
        @Test
        void formalProjectsSortWhitelistNullsLastAndDegradeSafely() {
            var admin = user("SYSTEM_ADMIN", null);
            var ref = service.reference(admin);
            var province = ref.provinces().getFirst();
            var city = ref.cities().stream().filter(c -> c.provinceId().equals(province.id())).findFirst().orElseThrow();

            var a = service.save(admin, null, new FormalWrite(
                    "CONTRACT", "SORT-FP-001", "组织A", province.name(), province.id(), city.id(),
                    "排序项目A", true, null, "客户A", "负责人A", null, "场景A", "联通数科",
                    LocalDate.of(2026, 3, 1), new BigDecimal("100"),
                    new Products(new BigDecimal("100"), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO),
                    "CREATE", null, null, false)).projectId();
            var b = service.save(admin, null, new FormalWrite(
                    "CONTRACT", "SORT-FP-002", "组织B", province.name(), province.id(), city.id(),
                    "排序项目B", true, null, "客户B", "负责人B", null, "场景B", "联通数科",
                    LocalDate.of(2026, 4, 1), new BigDecimal("20"),
                    new Products(new BigDecimal("20"), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO),
                    "CREATE", null, null, false)).projectId();
            // 自动建项无签约额（contract_amount / net5g / pendingRevenue 为 NULL，应始终排在最后）
            var c = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO formal_project (
                        id, ref_type, ref_no, biz_no_fallback, source_org, source_province,
                        province_id, city_id, unified_name, customer_name, revenue_total,
                        revenue_net5g, revenue_gewu, revenue_big_data, revenue_wangwu,
                        revenue_status, auto_created, manually_edited, version_no,
                        created_by, created_at, updated_by, updated_at
                    ) VALUES (
                        UUID_TO_BIN(?), 'CONTRACT', 'SORT-FP-003', FALSE, '自动建项', ?,
                        UUID_TO_BIN(?), UUID_TO_BIN(?), '排序项目C-空金额', '客户C', 5,
                        5, 0, 0, 0, '计收中', TRUE, FALSE, 0,
                        UUID_TO_BIN(?), UTC_TIMESTAMP(6), UUID_TO_BIN(?), UTC_TIMESTAMP(6)
                    )
                    """, c.toString(), province.name(), province.id().toString(), city.id().toString(),
                    admin.toString(), admin.toString());

            jdbc.update("""
                    INSERT INTO list_column_configuration(list_id, fixed_fields, sortable_fields)
                    VALUES ('FORMAL_PROJECTS', JSON_ARRAY(), CAST('["contractAmount","pendingRevenue","net5g"]' AS JSON))
                    ON DUPLICATE KEY UPDATE sortable_fields = CAST('["contractAmount","pendingRevenue","net5g"]' AS JSON)
                    """);

            var filter = new FormalData.Filter("SORT-FP-", null, null, null, null, null, null, null, null);
            var asc = service.list(admin, filter, 0, 10, "contractAmount", "ASC").items();
            assertEquals(List.of(b, a, c), asc.stream().map(row -> row.get("id")).toList());

            var desc = service.list(admin, filter, 0, 10, "pendingRevenue", "DESC").items();
            assertEquals(List.of(a, b, c), desc.stream().map(row -> row.get("id")).toList());

            // 未放开字段与 4A 不可排序例外列安全降级为默认排序，不在目录中的疑似注入表达式 400 拒绝
            var defaultOrder = service.list(admin, filter, 0, 10).items().stream().map(row -> row.get("id")).toList();
            assertEquals(defaultOrder,
                    service.list(admin, filter, 0, 10, "unifiedName", "ASC").items().stream().map(row -> row.get("id")).toList());
            assertEquals(defaultOrder,
                    service.list(admin, filter, 0, 10, "scenario", "ASC").items().stream().map(row -> row.get("id")).toList());
            assertEquals(HttpStatus.BAD_REQUEST, assertThrows(BusinessException.class,
                    () -> service.list(admin, filter, 0, 10, "p.id; DROP TABLE formal_project", "DESC")).errorCode().status());
        }
    }

    @Nested
    class ProductFilterTests {
        @Test void filtersByFourProductsOrSemanticsWithPaginationExportAndRejectsInvalid400() throws Exception {
            var admin = user("SYSTEM_ADMIN", null);
            var ref = service.reference(admin);
            var province = ref.provinces().getFirst();
            var city = ref.cities().stream().filter(c -> c.provinceId().equals(province.id())).findFirst().orElseThrow();
            var mvc = MockMvcBuilders.webAppContextSetup(webContext)
                    .addFilters(webContext.getBean("springSecurityFilterChain", jakarta.servlet.Filter.class)).build();

            // 1) 仅专网签约 > 0
            var net5gId = service.save(admin, null, new FormalWrite(
                    "CONTRACT", "PROD-FP-001", "组织1", province.name(), province.id(), city.id(),
                    "产品筛选-专网", true, null, "客户1", "负责人1", null, "场景1", "联通数科",
                    LocalDate.of(2026, 3, 1), new BigDecimal("50"),
                    new Products(new BigDecimal("50"), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO),
                    "CREATE", null, null, false)).projectId();
            // 2) 仅格物签约 > 0
            var gewuId = service.save(admin, null, new FormalWrite(
                    "CONTRACT", "PROD-FP-002", "组织2", province.name(), province.id(), city.id(),
                    "产品筛选-格物", true, null, "客户2", "负责人2", null, "场景2", "联通数科",
                    LocalDate.of(2026, 3, 2), new BigDecimal("30"),
                    new Products(BigDecimal.ZERO, new BigDecimal("30"), BigDecimal.ZERO, BigDecimal.ZERO),
                    "CREATE", null, null, false)).projectId();
            // 3) 自动建项无签约额，仅万悟净计收 > 0（同时大数据净计收为负，不应命中 BIG_DATA）
            var wangwuRevId = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO formal_project (
                        id, ref_type, ref_no, biz_no_fallback, source_org, source_province,
                        province_id, city_id, unified_name, customer_name, revenue_total,
                        revenue_net5g, revenue_gewu, revenue_big_data, revenue_wangwu,
                        revenue_status, auto_created, manually_edited, version_no,
                        created_by, created_at, updated_by, updated_at
                    ) VALUES (
                        UUID_TO_BIN(?), 'CONTRACT', 'PROD-FP-003', FALSE, '自动建项', ?,
                        UUID_TO_BIN(?), UUID_TO_BIN(?), '产品筛选-万悟计收', '客户3', 7,
                        0, 0, -5, 12, '已计收（无签约额）', TRUE, FALSE, 0,
                        UUID_TO_BIN(?), UTC_TIMESTAMP(6), UUID_TO_BIN(?), UTC_TIMESTAMP(6)
                    )
                    """, wangwuRevId.toString(), province.name(), province.id().toString(), city.id().toString(),
                    admin.toString(), admin.toString());

            // 单选：NET5G / GEWU / WANGWU / BIG_DATA（负净计收不命中）
            assertEquals(List.of(net5gId), service.list(admin,
                    new FormalData.Filter("PROD-FP-", null, null, null, null, null, null, null, null, List.of("NET5G")),
                    0, 10).items().stream().map(r -> r.get("id")).toList());
            assertEquals(List.of(gewuId), service.list(admin,
                    new FormalData.Filter("PROD-FP-", null, null, null, null, null, null, null, null, List.of("GEWU")),
                    0, 10).items().stream().map(r -> r.get("id")).toList());
            assertEquals(List.of(wangwuRevId), service.list(admin,
                    new FormalData.Filter("PROD-FP-", null, null, null, null, null, null, null, null, List.of("WANGWU")),
                    0, 10).items().stream().map(r -> r.get("id")).toList());
            assertEquals(0L, service.list(admin,
                    new FormalData.Filter("PROD-FP-", null, null, null, null, null, null, null, null, List.of("BIG_DATA")),
                    0, 10).totalElements());

            // 多选 OR + 分页总数 + HTTP 多值参数
            var multiPage = service.list(admin,
                    new FormalData.Filter("PROD-FP-", null, null, null, null, null, null, null, null,
                            List.of("NET5G", "WANGWU")),
                    0, 1);
            assertEquals(2L, multiPage.totalElements());
            assertEquals(2, multiPage.totalPages());
            assertEquals(1, multiPage.items().size());

            mvc.perform(get("/api/v1/formal-projects")
                            .param("keyword", "PROD-FP-")
                            .param("products", "NET5G")
                            .param("products", "WANGWU")
                            .header("X-NDI-Actor-Id", admin.toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalElements").value(2));

            mvc.perform(get("/api/v1/formal-projects")
                            .param("keyword", "PROD-FP-")
                            .param("products", "GEWU,WANGWU")
                            .header("X-NDI-Actor-Id", admin.toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalElements").value(2));

            // 空 products 参数忽略
            mvc.perform(get("/api/v1/formal-projects")
                            .param("keyword", "PROD-FP-")
                            .param("products", "")
                            .header("X-NDI-Actor-Id", admin.toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalElements").value(3));

            // 导出透传 products
            byte[] xlsx = mvc.perform(get("/api/v1/formal-projects/export")
                            .param("keyword", "PROD-FP-")
                            .param("products", "NET5G")
                            .param("products", "WANGWU")
                            .header("X-NDI-Actor-Id", admin.toString()))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsByteArray();
            try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
                var sheet = workbook.getSheetAt(0);
                // 1 表头 + 2 命中行（PROD-FP-001 与 PROD-FP-003）
                assertEquals(2, sheet.getLastRowNum());
            }

            var csv = mvc.perform(get("/api/v1/formal-projects/export").param("format", "csv")
                            .param("keyword", "PROD-FP-").param("products", "NET5G", "WANGWU")
                            .param("fields", "contractNo").header("X-NDI-Actor-Id", admin.toString()))
                    .andExpect(status().isOk()).andReturn().getResponse()
                    .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            assertTrue(csv.contains("PROD-FP-001") && csv.contains("PROD-FP-003"));
            assertFalse(csv.contains("PROD-FP-002"));

            // 非法值与空串元素返回 400（列表与导出）
            for (String bad : List.of("INVALID", "net5g", "NET5G,")) {
                mvc.perform(get("/api/v1/formal-projects")
                                .param("products", bad)
                                .header("X-NDI-Actor-Id", admin.toString()))
                        .andExpect(status().isBadRequest());
                mvc.perform(get("/api/v1/formal-projects/export")
                                .param("products", bad)
                                .header("X-NDI-Actor-Id", admin.toString()))
                        .andExpect(status().isBadRequest());
            }
            mvc.perform(get("/api/v1/formal-projects")
                            .param("products", "NET5G")
                            .param("products", "")
                            .header("X-NDI-Actor-Id", admin.toString()))
                    .andExpect(status().isBadRequest());
        }
    }
}
