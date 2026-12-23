package com.pluto.ndi.projects;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import java.util.UUID;
import com.pluto.ndi.projects.dto.Allocation.*;
import com.pluto.ndi.projects.service.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
class AllocationIT extends ApplicationMySqlIT {
    @Autowired FormalService service;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    UUID user(String role, UUID province) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO identity_user_account(id,login_name,display_name,province_id,enabled)
            VALUES(UUID_TO_BIN(?),?,'正式测试',UUID_TO_BIN(?),TRUE)
            """, id.toString(), "formal-" + id, province == null ? null : province.toString());
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)", id.toString(), role);
        return id;
    }
    @Autowired BenchmarkService benchmarks;
    @Autowired DigitalMappingService mappings;
    @Autowired com.pluto.ndi.projects.repository.ProjectRepository projects;
    @Autowired com.pluto.ndi.projects.repository.ProjectApprovalRequestRepository approvals;

    private void revoke(String key) {
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
            WHERE role_code='GROUP_REVIEWER' AND permission_key=?
            """, key);
    }

    @Test void benchmarkOnlyCitySeesItsProvinceEvenOnEmptyPagesUntilRevoked() {
        var provinces = service.reference(user("GROUP_REVIEWER", null)).provinces();
        var parent = provinces.getFirst();
        var city = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_city VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,'标杆市',TRUE)",
                city.toString(), parent.id().toString(), city.toString().replace("-", ""));
        var actor = user("CITY_REPORTER", parent.id());
        jdbc.update("UPDATE identity_user_account SET city_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                city.toString(), actor.toString());
        jdbc.update("DELETE FROM identity_role_permission_grant WHERE role_code='CITY_REPORTER'");
        jdbc.update("INSERT INTO identity_role_permission_grant VALUES ('CITY_REPORTER','benchmarks:view',NULL)");

        var filter = new Filter(null, "无匹配", provinces.getLast().id(), false);
        var page = benchmarks.list(actor, filter, 3, 1);
        assertTrue(page.items().isEmpty());
        var options = json.valueToTree(page).path("provinces");
        assertEquals(1, options.size());
        assertEquals(parent.id().toString(), options.get(0).path("id").asText());
        assertEquals(parent.name(), options.get(0).path("name").asText());
        assertEquals(2, options.get(0).size());

        jdbc.update("UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6) WHERE role_code='CITY_REPORTER'");
        var denied = assertThrows(BusinessException.class, () -> benchmarks.list(actor, filter, 0, 1));
        assertEquals(403, denied.errorCode().status().value());
    }

    @Test void mixedAssignmentChecksScopeVersionAndBothApprovalLocks() throws Exception {
        var actor = user("GROUP_REVIEWER", null);
        var provinces = service.reference(actor).provinces();
        var p = provinces.getFirst();
        var outsider = user("PROVINCE_REPORTER", provinces.getLast().id());
        var write = json.readValue("""
            {"action":"CREATE","refType":"CONTRACT","refNo":"BM-90","unifiedName":"正式",
             "sourceOrg":"来源","sourceProvince":"%s","provinceId":"%s","benchmark":true,
             "contractAmount":10,"products":{"gewu":8}}
            """.formatted(p.name(),p.id()),FormalWrite.class);
        UUID id = service.save(actor,null,write).projectId();
        var now = java.time.Instant.now();
        var opp = projects.saveAndFlush(com.pluto.ndi.projects.domain.entity.ProjectEntity.create(
                UUID.randomUUID(),"OP-90",p.id(),null,"商机","客户","P09","需求",
                java.math.BigDecimal.TEN,actor,"经理","DS_SIGN",actor,now));
        var a = new Target(Kind.FORMAL,id,0L);
        var b = new Target(Kind.OPPORTUNITY,opp.id(),0L);
        var batch = new Assign(List.of(a,b),true);
        var filter = new Filter(null,"-90",p.id(),false);
        assertEquals(2,benchmarks.list(actor,filter,0,10).totalElements());
        assertThrows(BusinessException.class, () -> benchmarks.list(outsider,filter,0,10));
        jdbc.update("""
            INSERT INTO identity_role_permission_grant VALUES
            ('PROVINCE_REPORTER','benchmarks:view',NULL), ('PROVINCE_REPORTER','benchmarks:edit',NULL)
            """);
        assertEquals(0,benchmarks.list(outsider,filter,0,10).totalElements());
        assertThrows(BusinessException.class, () -> benchmarks.assign(outsider,batch));
        assertEquals(2,benchmarks.assign(actor,batch).affected());
        assertEquals(2,benchmarks.audit(actor,0,10).totalElements());
        assertEquals(0,benchmarks.audit(outsider,0,10).totalElements());
        var current = new Target(Kind.FORMAL,id,1L);
        assertThrows(BusinessException.class, () -> benchmarks.assign(actor,new Assign(List.of(current,b),false)));
        assertEquals(true,service.detail(actor,id).get("benchmark"));
        var reporter = user("PROVINCE_REPORTER",p.id());
        service.rename(reporter,id,new FormalData.Rename(1L,"待审批"));
        assertThrows(BusinessException.class, () -> benchmarks.assign(actor,new Assign(List.of(current),false)));
        var cancel = new Assign(List.of(new Target(Kind.OPPORTUNITY,opp.id(),1L)),false);
        revoke("benchmarks:edit");
        assertThrows(BusinessException.class, () -> benchmarks.assign(actor,cancel));
        approvals.saveAndFlush(com.pluto.ndi.projects.domain.entity.ProjectApprovalRequestEntity.stageAdvancement(
                projects.findById(opp.id()).orElseThrow(),com.pluto.ndi.identity.service.ProjectInitiatorLevel.PROVINCE,
                reporter,actor,"BIDDING",null,now,null,null,null,null,null,now));
        assertThrows(BusinessException.class, () -> benchmarks.assign(reporter,cancel));
        assertEquals(2,benchmarks.audit(actor,0,10).totalElements());
    }

    @Test void mappingLifecycleAndRevocation() throws Exception {
        var actor = user("GROUP_REVIEWER",null);
        var outsider = user("PROVINCE_REPORTER",service.reference(actor).provinces().getFirst().id());
        var input = new MappingWrite("  别名  ","工业大数据平台",true,null,null);
        assertThrows(BusinessException.class, () -> mappings.create(outsider,input));
        var gate = new java.util.concurrent.CyclicBarrier(2);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var calls = java.util.stream.IntStream.range(0,2).mapToObj(i -> pool.submit(() -> {
                gate.await(10,java.util.concurrent.TimeUnit.SECONDS);
                try { mappings.create(actor,input); return 200; }
                catch (BusinessException e) { return e.errorCode().status().value(); }
            })).toList();
            assertEquals(java.util.Set.of(200,409),java.util.Set.of(calls.getFirst().get(),calls.getLast().get()));
        }
        var row = mappings.list(actor,"别",true,null,0,10).items().getFirst();
        assertEquals("别名",row.productName());
        var id = row.id();
        mappings.edit(actor,id,new MappingWrite("别名","格物工业互联网平台",true,"修改",0L));
        assertFalse(mappings.toggle(actor,id,new Toggle(1L,false)).enabled());
        assertThrows(BusinessException.class, () -> mappings.create(actor,input));
        assertThrows(BusinessException.class, () -> mappings.delete(actor,id,1));
        revoke("digital_mappings:edit");
        assertThrows(BusinessException.class, () -> mappings.toggle(actor,id,new Toggle(2L,true)));
        mappings.delete(actor,id,2);
        assertNotEquals(id,mappings.create(actor,input).id());
        assertEquals(4,jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?)",
                Integer.class,id.toString()));
    }
}
