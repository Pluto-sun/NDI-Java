package com.pluto.ndi.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import com.pluto.ndi.shared.security.ActorPrincipal;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
abstract class AgentPromotionScenarios extends ApplicationMySqlIT {
    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    MockMvc mvc;
    UUID actor, province, source;
    Map<String,String> fields;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
        actor = UUID.randomUUID();
        jdbc.update("INSERT INTO identity_user_account(id,login_name,display_name,enabled) VALUES(UUID_TO_BIN(?),?,'测试',TRUE)", actor.toString(), "promotion-"+actor);
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'SYSTEM_ADMIN')",actor.toString());
        province = UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_province WHERE enabled=TRUE LIMIT 1", String.class));
        source = UUID.randomUUID();
        fields = new LinkedHashMap<>();
        for (var field : List.of("接口人","省分智能化接口人","智能体名称","应用项目名称","最终客户名称","智能体功能简述")) fields.put(field, "测试" + source);
        fields.put("环节", "生产制造"); fields.put("是否为三方生态迁移", "否");
        fields.put("是否计收", "未计收"); fields.put("是否在计收表中出现", "否");
        jdbc.update("INSERT INTO intelligence_capability(id,kind,province_id,details,updated_at) VALUES(UUID_TO_BIN(?),'AGENTS_DEVELOPMENT',UUID_TO_BIN(?),JSON_OBJECT('状态','已完成','开发进度','100','智能体开发开始时间','2026-01'),NOW(6))",source.toString(),province.toString());
    }
    ResultActions promote(long version) throws Exception {
        return mvc.perform(post("/api/v1/capability/agents-development/"+source+"/promote-live")
            .principal(new UsernamePasswordAuthenticationToken(new ActorPrincipal(actor),null,List.of()))
            .contentType("application/json").content(json.writeValueAsString(Map.of("version",version,"entry",Map.of("provinceId",province,"fields",fields)))));
    }
    @Test void promotesAndAuditsAtomically() throws Exception {
        var body = promote(0).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(body).path("data").path("fields").toString())
                .doesNotContain("是否计收", "是否在计收表中出现");
        var target = json.readTree(body).path("data").path("id").asText();
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NOT NULL FROM intelligence_capability WHERE id=UUID_TO_BIN(?)",Boolean.class,source.toString())).isTrue();
        var detail = json.readTree(jdbc.queryForObject("SELECT detail FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='INTELLIGENCE_CAPABILITY_PROMOTED_LIVE'",String.class,source.toString()));
        assertThat(detail.path("sourceId").asText()).isEqualTo(source.toString());
        assertThat(detail.path("targetId").asText()).isEqualTo(target);
        assertThat(detail.path("sourceFields").path("开发进度").asText()).isEqualTo("100");
        var auth = new UsernamePasswordAuthenticationToken(new ActorPrincipal(actor),null,List.of());
        mvc.perform(get("/api/v1/capability/agents-live/"+target).principal(auth)).andExpect(status().isOk()).andExpect(jsonPath("$.data.fields.环节").value("生产制造"));
        mvc.perform(get("/api/v1/capability/agents-development/"+source).principal(auth)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/capability/agents-development").param("reviewer",fields.get("接口人")).principal(auth)).andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        assertThat(detail.path("sourceFields").path("状态").asText()).isEqualTo("已完成");
        assertThat(detail.path("sourceFields").path("智能体开发开始时间").asText()).isEqualTo("2026-01");
        promote(0).andExpect(status().isNotFound());
    }
    void unchanged() {
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NULL AND version_no=0 FROM intelligence_capability WHERE id=UUID_TO_BIN(?)",Boolean.class,source.toString())).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE event_type='INTELLIGENCE_CAPABILITY_PROMOTED_LIVE'",Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM intelligence_capability WHERE kind='AGENTS_LIVE'",Integer.class)).isZero();
    }
    @Test void validatesStateVersionAndFieldsWithoutWrites() throws Exception {
        promote(9).andExpect(status().isConflict()); unchanged();
        for (var state : List.of("待开发","开发中","")) {
            jdbc.update("UPDATE intelligence_capability SET details=JSON_OBJECT('状态',?) WHERE id=UUID_TO_BIN(?)",state,source.toString());
            promote(0).andExpect(status().isConflict()); unchanged();
        }
        jdbc.update("UPDATE intelligence_capability SET details=JSON_OBJECT('状态','已完成') WHERE id=UUID_TO_BIN(?)",source.toString());
        for (var field : new ArrayList<>(fields.keySet())) {
            var value = fields.remove(field);
            promote(0).andExpect(status().isBadRequest()); unchanged();
            fields.put(field,value);
        }
        fields.put("环节","非法"); promote(0).andExpect(status().isBadRequest()); unchanged(); fields.put("环节","生产制造");
        for (var month : List.of("2026-13","0000-01","2026-1")) {
            fields.put("上线月份",month); promote(0).andExpect(status().isBadRequest()); unchanged();
        }
    }
    @Test void duplicateTargetPreservesSource() throws Exception {
        promote(0).andExpect(status().isOk());
        var second = UUID.randomUUID();
        jdbc.update("INSERT INTO intelligence_capability(id,kind,province_id,details,updated_at) VALUES(UUID_TO_BIN(?),'AGENTS_DEVELOPMENT',UUID_TO_BIN(?),JSON_OBJECT('状态','已完成'),NOW(6))",second.toString(),province.toString());
        source=second;
        promote(0).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NULL FROM intelligence_capability WHERE id=UUID_TO_BIN(?)",Boolean.class,source.toString())).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM intelligence_capability WHERE kind='AGENTS_LIVE'",Integer.class)).isEqualTo(1);
    }
    @Test void eachPermissionAndViewIsRequiredAndRevocationIsImmediate() throws Exception {
        for (var key : List.of("capability.agents_development:edit","capability.agents_live:create","capability.agents_development:view","capability.agents_live:view")) {
            jdbc.update("UPDATE identity_role_permission_grant SET deleted_at=NOW(6) WHERE role_code='SYSTEM_ADMIN' AND permission_key=?", key);
            promote(0).andExpect(status().isForbidden()); unchanged();
            jdbc.update("UPDATE identity_role_permission_grant SET deleted_at=NULL WHERE role_code='SYSTEM_ADMIN' AND permission_key=?", key);
        }
        promote(0).andExpect(status().isOk());
    }
    @Test void auditDatabaseFailureRollsBackBothRecords() throws Exception {
        jdbc.execute("""
                ALTER TABLE system_audit_event ADD CONSTRAINT promotion_audit_failure
                CHECK (event_type <> 'INTELLIGENCE_CAPABILITY_PROMOTED_LIVE')
                """);
        try { promote(0).andExpect(status().is5xxServerError()); unchanged(); }
        finally { jdbc.execute("ALTER TABLE system_audit_event DROP CHECK promotion_audit_failure"); }
    }
    @Test void competingRequestsCreateExactlyOneTargetAndAudit() throws Exception {
        var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        var gate = new java.util.concurrent.CountDownLatch(1);
        try {
            java.util.concurrent.Callable<Integer> call = () -> { gate.await(); return promote(0).andReturn().getResponse().getStatus(); };
            var first=pool.submit(call); var second=pool.submit(call); gate.countDown();
            assertThat(List.of(first.get(20,java.util.concurrent.TimeUnit.SECONDS),second.get(20,java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,404);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM intelligence_capability WHERE kind='AGENTS_LIVE'",Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE event_type='INTELLIGENCE_CAPABILITY_PROMOTED_LIVE'",Integer.class)).isEqualTo(1);
        } finally { pool.shutdownNow(); }
    }
    void grants(String role, String... keys) {
        jdbc.update("UPDATE identity_role_permission_grant SET deleted_at=NOW(6) WHERE role_code=?",role);
        for(var key:keys) jdbc.update("INSERT INTO identity_role_permission_grant(role_code,permission_key) VALUES(?,?) ON DUPLICATE KEY UPDATE deleted_at=NULL",role,key);
    }
    @Test void sourceAndTargetUseTheirOwnOperationScopes() throws Exception {
        var limited = UUID.randomUUID();
        var other = UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_province WHERE enabled=TRUE AND id<>UUID_TO_BIN(?) LIMIT 1",String.class,province.toString()));
        jdbc.update("INSERT INTO identity_user_account(id,login_name,display_name,enabled,province_id) VALUES(UUID_TO_BIN(?),?,'混合范围',TRUE,UUID_TO_BIN(?))",limited.toString(),"limited-"+limited,province.toString());
        for(var role:List.of("GROUP_REVIEWER","PROVINCE_REPORTER")) jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)",limited.toString(),role);
        actor=limited;
        grants("GROUP_REVIEWER","capability.agents_development:view","capability.agents_development:edit");
        grants("PROVINCE_REPORTER","capability.agents_live:view","capability.agents_live:create");
        province=other; promote(0).andExpect(status().isForbidden()); unchanged();
        grants("GROUP_REVIEWER","capability.agents_live:view","capability.agents_live:create");
        grants("PROVINCE_REPORTER","capability.agents_development:view","capability.agents_development:edit");
        jdbc.update("UPDATE intelligence_capability SET province_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",other.toString(),source.toString());
        promote(0).andExpect(status().isForbidden()); unchanged();
    }
    @Test void cityCreateDerivesCityAndRejectsSiblingSource() throws Exception {
        var city = UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_city WHERE enabled=TRUE LIMIT 1",String.class));
        province=UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(province_id) FROM organization_city WHERE id=UUID_TO_BIN(?)",String.class,city.toString()));
        actor=UUID.randomUUID();
        jdbc.update("INSERT INTO identity_user_account(id,login_name,display_name,enabled,province_id,city_id) VALUES(UUID_TO_BIN(?),?,'地市',TRUE,UUID_TO_BIN(?),UUID_TO_BIN(?))",actor.toString(),"city-"+actor,province.toString(),city.toString());
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'CITY_REPORTER')",actor.toString());
        grants("CITY_REPORTER","capability.agents_development:view","capability.agents_development:edit","capability.agents_live:view","capability.agents_live:create");
        jdbc.update("UPDATE intelligence_capability SET province_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",province.toString(),source.toString());
        promote(0).andExpect(status().isForbidden()); unchanged();
        jdbc.update("UPDATE intelligence_capability SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",city.toString(),source.toString());
        promote(0).andExpect(status().isOk()).andExpect(jsonPath("$.data.cityId").value(city.toString()));
    }
    @Test void rejectsClientCityAndUnknownPayloadProperties() throws Exception {
        for (var body : List.of(
            Map.of("version",0,"entry",Map.of("provinceId",province,"cityId",UUID.randomUUID(),"fields",fields)),
            Map.of("version",0,"unexpected",true,"entry",Map.of("provinceId",province,"fields",fields)))) {
            mvc.perform(post("/api/v1/capability/agents-development/"+source+"/promote-live")
                .principal(new UsernamePasswordAuthenticationToken(new ActorPrincipal(actor),null,List.of()))
                .contentType("application/json").content(json.writeValueAsString(body))).andExpect(status().isBadRequest());
            unchanged();
        }
    }
    @Test void absentSourceSnapshotFieldsAreNull() throws Exception {
        jdbc.update("UPDATE intelligence_capability SET details=JSON_OBJECT('状态','已完成') WHERE id=UUID_TO_BIN(?)",source.toString());
        promote(0).andExpect(status().isOk());
        var detail=json.readTree(jdbc.queryForObject("SELECT detail FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='INTELLIGENCE_CAPABILITY_PROMOTED_LIVE'",String.class,source.toString()));
        assertThat(detail.path("sourceFields").has("开发进度")).isTrue();
        assertThat(detail.path("sourceFields").path("开发进度").isNull()).isTrue();
        assertThat(detail.path("sourceFields").path("智能体开发开始时间").isNull()).isTrue();
    }
}
