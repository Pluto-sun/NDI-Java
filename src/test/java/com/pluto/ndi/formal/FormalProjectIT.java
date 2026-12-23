package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
class FormalProjectIT extends ApplicationMySqlIT {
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
            assertEquals(1, statuses.stream().filter("FORMAL_CONFLICT"::equals).count());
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
            """.formatted(source.name(), province.id(), java.time.Year.now()), FormalWrite.class);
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
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='approval.formal_project:initiate'
            """);
        assertThrows(BusinessException.class, () -> service.decide(reviewer,ticket.approvalId(),decision));
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=NULL
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='approval.formal_project:initiate'
            """);
        var id = service.decide(reviewer, ticket.approvalId(), decision).projectId();
        assertThrows(BusinessException.class, () -> service.decide(reviewer, ticket.approvalId(), decision));
        assertThrows(BusinessException.class, () -> service.detail(outsider, id));
        assertEquals(source.name(), service.detail(actor, id).get("sourceProvince"));
        assertEquals("A1", service.detail(actor, id).get("refNo"));
        assertEquals(1, service.kpi(outsider).projectCount());
        assertThrows(BusinessException.class, () -> service.save(reviewer, null, write));
        var filter = new FormalData.Filter("A1", "未计收",null,null,province.id(),null,false);
        assertEquals(1, service.list(actor,filter,0,20).totalElements());
        assertEquals(0, service.list(outsider,filter,0,20).totalElements());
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
        assertEquals(FormalError.CONFLICT, assertThrows(BusinessException.class,
                () -> service.conflict(outsider,new FormalData.NumberCheck("BIZ","a1"))).errorCode());
        var reject = service.rename(actor,id,new FormalData.Rename(2L,"不生效"));
        service.decide(reviewer,reject.approvalId(),new Decision(0L,"REJECTED","驳回"));
        assertEquals(false,service.detail(actor,id).get("pendingApproval"));
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='approval.formal_project:initiate'
            """);
        assertEquals(false,service.detail(actor,id).get("canEdit"));
        assertEquals("已确认",service.detail(actor,id).get("unifiedName"));
    }
}
