package com.pluto.ndi.formal;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalBatch.*;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.io.*;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

// The enclosing FormalProjectIT supplies the application context and per-test reset.
abstract class FormalBatchScenarios {
    @Autowired WebApplicationContext context;
    @Autowired FormalService service;
    @Autowired FormalBatchService batch;
    @Autowired JdbcTemplate jdbc;
    UUID reviewer, reporter, outsider, admin;
    String province;
    final Confirm accept=new Confirm(0L,List.of());
    final Decision approve=new Decision(0L,"APPROVED",null);
    final Decision reject=new Decision(0L,"REJECTED","退回");

    UUID user(String role, UUID scope) {
        UUID id=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO identity_user_account(id,login_name,display_name,province_id,enabled)
            VALUES(UUID_TO_BIN(?),?,'正式批次',UUID_TO_BIN(?),TRUE)
            """,id.toString(),"batch-"+id,Objects.toString(scope,null));
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)",id.toString(),role);
        return id;
    }

    @BeforeEach void actors() {
        reviewer=user("GROUP_REVIEWER",null);
        admin=user("SYSTEM_ADMIN",null);
        var options=service.reference(reviewer).provinces();
        province=options.getFirst().name();
        reporter=user("PROVINCE_REPORTER",options.getFirst().id());
        outsider=user("PROVINCE_REPORTER",options.getLast().id());
    }

    Preview preview(UUID actor,int amount,String... refs) throws Exception {
        return batch.preview(actor,file(actor,amount,refs));
    }

    byte[] file(UUID actor,int amount,String... refs) throws Exception {
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(batch.template(actor)))) {
            int i=0;
            for (String ref:refs) {
                var row=book.getSheetAt(0).createRow(++i);
                String[] data={"项目"+ref,ref,"","来源组织",province,province,"","","","","","","",""+amount,"","5"};
                for (int c=0;c<data.length;c++) row.createCell(c).setCellValue(data[c]);
            }
            var out=new ByteArrayOutputStream();
            book.write(out);
            return out.toByteArray();
        }
    }

    @Test void prefersContractAndFallsBackAcrossProducts() throws Exception {
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(file(admin,10,"　"," HT "," ")))) {
            var sheet=book.getSheetAt(0);
            sheet.getRow(1).getCell(2).setCellValue("　B1　");
            sheet.getRow(2).getCell(2).setCellValue("B2");
            var out=new ByteArrayOutputStream();
            book.write(out);
            var rows=batch.preview(admin,out.toByteArray()).rows();
            assertTrue(rows.getFirst().errors().isEmpty());
            assertEquals("B1",rows.getFirst().incoming().refNo());
            assertTrue(rows.getFirst().incoming().bizNoFallback());
            assertTrue(rows.get(1).errors().isEmpty());
            assertEquals("HT",rows.get(1).incoming().refNo());
            assertFalse(rows.get(1).incoming().bizNoFallback());
            assertFalse(rows.getLast().errors().isEmpty());
        }
    }

    @Test void oneTicketWithFrozenRowsAndRepeatableConfirmation() throws Exception {
        var duplicate=preview(reporter,10,"A","a");
        assertTrue(duplicate.rows().stream().allMatch(r->!r.errors().isEmpty()));
        assertThrows(BusinessException.class,()->batch.confirm(reporter,duplicate.id(),accept));
        var draft=preview(reporter,10,"A","B");
        assertTrue(preview(outsider,10,"A").rows().getFirst().errors().size()>0);
        assertThrows(BusinessException.class,()->batch.confirm(outsider,draft.id(),accept));
        var result=batch.confirm(reporter,draft.id(),accept);
        assertEquals("PENDING",result.status());
        assertEquals(result,batch.confirm(reporter,draft.id(),accept));
        assertEquals(1,service.tickets(reviewer,"inbox",0,20).totalElements());
        var ticket=service.approval(reviewer,result.approvalId());
        assertTrue(ticket.isBatch());
        assertEquals(2,ticket.batchItems().size());
        assertEquals(FormalError.NUMBER_PENDING,assertThrows(BusinessException.class,()->service.conflict(reviewer,new NumberCheck("CONTRACT","A"))).errorCode());
        assertThrows(BusinessException.class,()->batch.confirm(reviewer,preview(reviewer,11,"B").id(),accept));
        assertEquals(2,service.decide(reviewer,ticket.id(),approve).affected());
        assertEquals(result,batch.confirm(reporter,draft.id(),accept));
        var overwrite=preview(reporter,17,"A","B");
        assertThrows(BusinessException.class,()->batch.confirm(reporter,overwrite.id(),accept));
        var choices=new Confirm(0L,List.of(new Choice(2,"OVERWRITE"),new Choice(3,"SKIP")));
        var updated=batch.confirm(reporter,overwrite.id(),choices);
        assertEquals(1,updated.skipped());
        assertTrue(service.approval(reviewer,updated.approvalId()).isBatch());
        service.decide(reviewer,updated.approvalId(),approve);
        var check=preview(reporter,12,"A","B");
        assertEquals(17,((Number)check.rows().getFirst().existing().get("contractAmount")).intValue());
        assertEquals(10,((Number)check.rows().getLast().existing().get("contractAmount")).intValue());
        var skip=new Confirm(0L,List.of(new Choice(2,"SKIP"),new Choice(3,"SKIP")));
        assertEquals("SKIPPED",batch.confirm(reporter,check.id(),skip).status());
        assertThrows(BusinessException.class,()->batch.confirm(reporter,check.id(),choices));
        assertEquals(0,service.tickets(reviewer,"inbox",0,20).totalElements());
    }

    private FormalWrite.Target target(PreviewRow row) {
        return new FormalWrite.Target((UUID)row.existing().get("id"),(Long)row.existing().get("version"));
    }

    @Test void directActionsStillRequireLiveGrants() throws Exception {
        var location = service.reference(admin).provinces().getFirst();
        var write = new com.fasterxml.jackson.databind.ObjectMapper().readValue("""
                {"action":"CREATE","refType":"CONTRACT","refNo":"DIRECT","unifiedName":"正式",
                 "sourceOrg":"组织","sourceProvince":"%s","provinceId":"%s",
                 "contractAmount":10,"products":{"gewu":8}}
                """.formatted(province, location.id()), FormalWrite.class);
        var created = service.save(admin, null, write);
        assertEquals("APPLIED", created.status());
        var id = created.projectId();
        assertEquals("APPLIED", service.rename(admin, id, new Rename(0L, "管理员")).status());
        assertEquals("APPLIED", service.rename(reviewer, id, new Rename(1L, "审核员")).status());
        var items = List.of(new FormalWrite.Target(id, 2L));
        assertEquals(4, jdbc.update("""
                UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                WHERE (role_code='GROUP_REVIEWER' AND permission_key IN ('projects:edit','projects:delete'))
                   OR (role_code='SYSTEM_ADMIN' AND permission_key IN ('projects:create','projects:edit'))
                """));
        assertEquals(FormalError.DENIED, assertThrows(BusinessException.class,
                () -> service.save(admin, null, write)).errorCode());
        for (var actor : List.of(admin, reviewer)) {
            assertEquals(FormalError.DENIED, assertThrows(BusinessException.class,
                    () -> service.rename(actor, id, new Rename(2L, "拒绝"))).errorCode());
        }
        assertEquals(FormalError.DENIED, assertThrows(BusinessException.class,
                () -> batch.delete(reviewer, items)).errorCode());
        jdbc.update("""
                UPDATE identity_role_permission_grant SET deleted_at=NULL
                WHERE role_code='GROUP_REVIEWER' AND permission_key='projects:delete'
                """);
        assertEquals("APPLIED", batch.delete(reviewer, items).status());
    }

    @Test void frozenBatchAllowsEitherAccountAndLaterDirectDelete() throws Exception {
        jdbc.update("DELETE FROM approval_policy_target WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
        jdbc.update("UPDATE approval_policy_rule SET target_type='ACCOUNT' WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
        for (var account : List.of(reporter,outsider))
            jdbc.update("INSERT INTO approval_policy_target VALUES(UUID_TO_BIN(UUID()),'FORMAL_PROJECT','PROVINCE_REPORTER','ACCOUNT',NULL,UUID_TO_BIN(?))",account.toString());
        var ticket=batch.confirm(reporter,preview(reporter,10,"A","B").id(),accept).approvalId();
        jdbc.update("UPDATE approval_policy_rule SET mode='EXEMPT',target_type=NULL WHERE operation_type='FORMAL_PROJECT' AND initiator_role_code='PROVINCE_REPORTER'");
        assertTrue(service.approval(reporter,ticket).canDecide());
        assertEquals(1,service.tickets(outsider,"inbox",0,1).totalElements());
        assertThrows(BusinessException.class,()->service.decide(reviewer,ticket,approve));
        assertEquals(2,service.decide(outsider,ticket,approve).affected());
        var items=preview(admin,10,"A","B").rows().stream().map(this::target).toList();
        assertThrows(BusinessException.class,()->batch.delete(reporter,items));
        jdbc.update("INSERT INTO identity_role_permission_grant VALUES('PROVINCE_REPORTER','projects:delete',NULL)");
        assertEquals(2,batch.delete(reporter,items).affected());
    }

    private void reservations(UUID ticket, int expected) {
        assertEquals(expected,jdbc.queryForObject("""
                SELECT COUNT(*) FROM formal_approval_item WHERE approval_id=UUID_TO_BIN(?) AND pending_key=1
                """,Integer.class,ticket.toString()));
        assertEquals(expected,jdbc.queryForObject("""
                SELECT COUNT(*) FROM formal_pending_reference WHERE approval_id=UUID_TO_BIN(?)
                """,Integer.class,ticket.toString()));
    }

    @Test void mixedImportWithdrawalRollsBackOnAuditFailureAndLeavesOtherTicketsAlone() throws Exception {
        batch.confirm(admin,preview(admin,10,"A").id(),accept);
        var choices = new Confirm(0L,List.of(new Choice(2,"OVERWRITE")));
        var id = batch.confirm(reporter,preview(reporter,17,"A","B").id(),choices).approvalId();
        var other = batch.confirm(reporter,preview(reporter,12,"C").id(),accept).approvalId();
        var writer = (org.springframework.aop.framework.Advised)
                context.getBean(com.pluto.ndi.shared.audit.AuditWriter.class);
        org.aopalliance.intercept.MethodInterceptor fault = call -> {
            var args = call.getArguments();
            if (args.length == 5 && id.equals(args[2]) && "WITHDRAWN".equals(args[3])) {
                reservations(id,0);
                args[3] = "X".repeat(101); // 超出事件码列宽，在数据库层触发回滚
            }
            return call.proceed();
        };
        writer.addAdvice(fault);
        try {
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> service.withdraw(reporter,id));
        } finally {
            writer.removeAdvice(fault);
        }
        reservations(id,2);
        assertEquals("PENDING",service.approval(reporter,id).status());
        service.withdraw(reporter,id);
        reservations(id,0);
        reservations(other,1);
        var ticket = service.approval(reporter,id);
        assertEquals(2,ticket.batchItems().size());
        assertEquals("WITHDRAWN",ticket.status());
        assertEquals(1L,ticket.version());
        assertThrows(BusinessException.class,()->service.decide(reviewer,id,approve));
        assertThrows(BusinessException.class,()->service.withdraw(reporter,id));
        assertEquals(1,jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='WITHDRAWN'
                """,Integer.class,id.toString()));
        assertEquals("PENDING",batch.confirm(reporter,preview(reporter,17,"A","B").id(),choices).status());
    }

    @Test void deleteWithdrawalReleasesEverySelectedProjectWithoutDeletingIt() throws Exception {
        batch.confirm(admin,preview(admin,10,"A","B").id(),accept);
        var items = preview(admin,10,"A","B").rows().stream().map(this::target).toList();
        jdbc.update("INSERT INTO identity_role_permission_grant VALUES('PROVINCE_REPORTER','projects:delete',NULL)");
        var id = batch.delete(reporter,items).approvalId();
        reservations(id,2);
        service.withdraw(reporter,id);
        reservations(id,0);
        for (var item : items) assertEquals(false,service.detail(admin,item.id()).get("pendingApproval"));
        assertEquals("PENDING",batch.delete(reporter,items).status());
    }

    @Test void pendingDeleteLocksAllAndReleasesOnBothOutcomes() throws Exception {
        assertEquals(2,batch.confirm(admin,preview(admin,10,"A","B").id(),accept).affected());
        var items=preview(admin,10,"A","B").rows().stream().map(this::target).toList();
        assertThrows(BusinessException.class,()->batch.delete(reporter,items));
        jdbc.update("INSERT INTO identity_role_permission_grant VALUES('PROVINCE_REPORTER','projects:delete',NULL)");
        assertThrows(BusinessException.class,()->batch.delete(outsider,items));
        assertThrows(BusinessException.class,()->batch.delete(admin,List.of(items.getFirst(),items.getFirst())));
        var pending=batch.delete(reporter,items);
        assertEquals("PENDING",pending.status());
        assertEquals(2,service.approval(reviewer,pending.approvalId()).batchItems().size());
        for (var item:items) {
            assertEquals(true,service.detail(admin,item.id()).get("pendingApproval"));
            assertThrows(BusinessException.class,()->batch.delete(admin,List.of(item)));
            assertThrows(BusinessException.class,()->service.rename(reporter,item.id(),new Rename(0L,"并行改名")));
        }
        service.decide(reviewer,pending.approvalId(),reject);
        assertThrows(BusinessException.class,()->batch.delete(admin,List.of(items.getFirst(),
                new FormalWrite.Target(items.getLast().id(),1L))));
        for (var item:items) assertEquals(false,service.detail(admin,item.id()).get("pendingApproval"));
        var second=batch.delete(reporter,items);
        int before = jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Integer.class);
        assertEquals(2,service.decide(reviewer,second.approvalId(),approve).affected());
        assertEquals(before + 1, jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Integer.class));
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='APPROVED'
              AND detail->>'$.count'='2' AND JSON_LENGTH(detail,'$.records')=2
            """, Integer.class, second.approvalId().toString()));
        assertThrows(BusinessException.class,()->service.decide(reviewer,second.approvalId(),approve));
        assertEquals(2,batch.confirm(admin,preview(admin,10,"A","B").id(),accept).affected());
        var direct=target(preview(admin,10,"A").rows().getFirst());
        assertEquals(1,batch.delete(admin,List.of(direct)).affected());
        assertEquals(0,jdbc.queryForObject("""
            SELECT COUNT(*) FROM system_audit_event WHERE actor_id=UUID_TO_BIN(?) AND resource_id=UUID_TO_BIN(?)
              AND event_type='DELETE'
            """,Integer.class,admin.toString(),direct.id().toString()));
        assertEquals(3,jdbc.queryForObject("""
            SELECT COUNT(*) FROM system_audit_event WHERE actor_id=UUID_TO_BIN(?) AND event_type IN ('BATCH_IMPORT','BATCH_DELETE')
            """,Integer.class,admin.toString()));
    }

    @Test void lateConflictRollsBackEarlierWriteAndLeavesRejectableTicket() throws Exception {
        batch.confirm(admin,preview(admin,10,"C").id(),accept);
        var ticket=batch.confirm(reporter,preview(reporter,12,"A","B").id(),accept).approvalId();
        // Simulate another writer bypassing reservations between submission and decision.
        jdbc.update("UPDATE formal_project SET ref_no='B' WHERE ref_no='C'");
        assertEquals(FormalError.NUMBER_EXISTS,assertThrows(BusinessException.class,()->service.decide(reviewer,ticket,approve)).errorCode());
        assertEquals(FormalError.NUMBER_PENDING,assertThrows(BusinessException.class,()->service.conflict(admin,new NumberCheck("CONTRACT","A"))).errorCode());
        assertEquals("PENDING",service.approval(reviewer,ticket).status());
        service.decide(reviewer,ticket,reject);
        assertEquals(1,batch.confirm(admin,preview(admin,10,"A").id(),accept).affected());
    }

    @Test void approvalScopeFiltersWholeTicketsBeforePaginationAndRechecksApplicants() throws Exception {
        jdbc.update("""
            INSERT INTO approval_policy_target
            SELECT UUID_TO_BIN(UUID()),operation_type,initiator_role_code,'ROLE','PROVINCE_REPORTER',NULL
            FROM approval_policy_rule WHERE operation_type='FORMAL_PROJECT' AND target_type='ROLE'
            """);
        var local=batch.confirm(reporter,preview(reporter,10,"A","B").id(),accept);
        var other=service.reference(admin).provinces().getLast();
        province=other.name();
        var remote=batch.confirm(outsider,preview(outsider,10,"C").id(),accept);
        var mine=service.tickets(reporter,"inbox",0,1);
        assertEquals(1,mine.totalElements());
        assertEquals(local.approvalId(),mine.items().getFirst().id());
        assertEquals(0,service.tickets(reporter,"inbox",1,1).items().size());
        assertEquals(2,service.tickets(reviewer,"inbox",1,1).totalElements());
        assertEquals(1,service.tickets(reporter,"submitted",0,1).totalElements());
        assertThrows(BusinessException.class,()->service.approval(reporter,remote.approvalId()));
        assertThrows(BusinessException.class,()->service.decide(reporter,remote.approvalId(),approve));
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects:import'
            """);
        assertThrows(BusinessException.class,()->service.decide(reviewer,local.approvalId(),approve));
        service.decide(reviewer,local.approvalId(),reject);
        assertEquals(1,service.tickets(reporter,"records",0,1).totalElements());
        assertEquals(0,service.tickets(outsider,"records",0,1).totalElements());
    }

    @Test void oneForeignRowHidesWholeTicketFromBothProvincialReviewers() throws Exception {
        jdbc.update("""
            INSERT INTO approval_policy_target
            SELECT UUID_TO_BIN(UUID()),operation_type,initiator_role_code,'ROLE','PROVINCE_REPORTER',NULL
            FROM approval_policy_rule WHERE operation_type='FORMAL_PROJECT' AND target_type='ROLE'
            """);
        var national=user("DS_TECH",null);
        var other=service.reference(admin).provinces().getLast();
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(file(national,10,"A","B")))) {
            book.getSheetAt(0).getRow(2).getCell(5).setCellValue(other.name());
            var out=new ByteArrayOutputStream();
            book.write(out);
            var draft=batch.preview(national,out.toByteArray());
            var id=batch.confirm(national,draft.id(),accept).approvalId();
            for (var partial:List.of(reporter,outsider)) {
                assertEquals(0,service.tickets(partial,"inbox",0,1).totalElements());
                assertThrows(BusinessException.class,()->service.approval(partial,id));
                assertThrows(BusinessException.class,()->service.decide(partial,id,approve));
            }
            assertEquals(2,service.decide(reviewer,id,approve).affected());
        }
    }

    @Test void expiryAndRevokedEditPreventConfirmation() throws Exception {
        var expired=preview(reporter,10,"B");
        jdbc.update("UPDATE formal_import_preview SET expires_at=UTC_TIMESTAMP(6) WHERE id=UUID_TO_BIN(?)",expired.id().toString());
        assertThrows(BusinessException.class,()->batch.confirm(reporter,expired.id(),accept));
        batch.confirm(admin,preview(admin,10,"A").id(),accept);
        var draft=preview(reporter,11,"A");
        jdbc.update("""
            UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
            WHERE role_code='PROVINCE_REPORTER' AND permission_key='projects:edit'
            """);
        assertThrows(BusinessException.class,()->batch.confirm(reporter,draft.id(),
                new Confirm(0L,List.of(new Choice(2,"OVERWRITE")))));
        assertEquals("SKIPPED",batch.confirm(reporter,draft.id(),new Confirm(0L,List.of(new Choice(2,"SKIP")))).status());
    }
    @Test void multipartAndDecisionPayloads() throws Exception {
        var mvc=MockMvcBuilders.webAppContextSetup(context)
                .addFilters(context.getBean("springSecurityFilterChain",jakarta.servlet.Filter.class)).build();
        String actor="X-NDI-Actor-Id";
        var root="/api/v1/formal-projects";
        mvc.perform(get(root+"/imports/template").header(actor,reporter.toString())).andExpect(status().isOk());
        var response=mvc.perform(multipart(root+"/imports/preview").file("file",file(reporter,10,"AC1","AC2"))
                .header(actor,reporter.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.data.rows[0].rowNo").value(2))
                .andReturn().getResponse().getContentAsByteArray();
        var json=context.getBean(com.fasterxml.jackson.databind.ObjectMapper.class);
        var id=json.readTree(response).at("/data/id").asText();
        var body=mvc.perform(post(root+"/imports/"+id+"/confirm").header(actor,reporter.toString()).contentType("application/json")
                .content(json.writeValueAsBytes(accept))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PENDING")).andReturn().getResponse().getContentAsByteArray();
        var ticket=json.readTree(body).at("/data/approvalId").asText();
        mvc.perform(get("/api/v1/approvals/formal-projects/"+ticket).header(actor,reporter.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.isBatch").value(true))
                .andExpect(jsonPath("$.data.batchItems[1].amount").value(10));
        mvc.perform(post(root+"/batch-delete").header(actor,reporter.toString()).contentType("application/json").content("[]"))
                .andExpect(status().isBadRequest());
    }

    @Test void concurrentConfirmationReservesOnlyOneTicket() throws Exception {
        var draft=preview(reporter,10,"A","B");
        var gate=new java.util.concurrent.CyclicBarrier(2);
        try (var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Result> run=()->{
                gate.await(10,java.util.concurrent.TimeUnit.SECONDS);
                return batch.confirm(reporter,draft.id(),accept);
            };
            var first=pool.submit(run);
            var second=pool.submit(run);
            assertEquals(first.get(),second.get());
        }
        assertEquals(1,service.tickets(reviewer,"inbox",0,10).totalElements());
    }
}
