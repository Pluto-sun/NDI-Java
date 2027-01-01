package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
abstract class UnifiedWorkflowScenarios extends ApplicationMySqlIT {
    static final String ACTOR = "X-NDI-Actor-Id";
    static final String MESSAGES = "/api/v1/notifications/unified";
    static final String TASKS = "/api/v1/approvals/unified";
    static final String COUNTS = "/api/v1/projects/notification-counts";
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;

    @Test void emptyInbox() throws Exception {
        var actor = user("GROUP_REVIEWER", null);
        mvc.perform(get(MESSAGES).header(ACTOR, actor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));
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

    @Autowired com.pluto.ndi.formal.service.FormalService formal;
    @Autowired com.pluto.ndi.formal.service.FormalMergeService merges;
    @Autowired com.pluto.ndi.formal.service.FormalRevenueSyncService sync;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper json;

    UUID reviewer, applicant, province, city;

    @org.junit.jupiter.api.BeforeEach void actors() {
        reviewer = user("GROUP_REVIEWER", null);
        var ref = formal.reference(reviewer);
        city = ref.cities().getFirst().id();
        province = ref.cities().getFirst().provinceId();
        applicant = user("PROVINCE_REPORTER", province);
    }

    private UUID project(String type, String level) {
        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO project_project(id,project_code,province_id,city_id,project_name,customer_name,customer_need,
                    total_amount,current_stage_code,city_account_manager_name,version_no,created_by,created_at,
                    updated_by,updated_at,attribution_month,construction_content_raw)
                VALUES(UUID_TO_BIN(?),?,UUID_TO_BIN(?),UUID_TO_BIN(?),'工作流商机','客户','需求',10,'SCHEME','经理',0,
                    UUID_TO_BIN(?),NOW(),UUID_TO_BIN(?),NOW(),'2026-06-01','场景')
                """, id.toString(), "P-" + id, province.toString(), city.toString(), applicant.toString(), applicant.toString());
        jdbc.update("""
                INSERT INTO project_approval_request(id,project_id,request_type,change_type,status,initiator_level,
                    initiator_id,approver_id,base_version,from_stage_code,original_project_name,original_total_amount,
                    proposed_project_name,submitted_at,due_at,change_reason,target_stage_code,stage_occurred_at)
                VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,?,'PENDING',?,UUID_TO_BIN(?),UUID_TO_BIN(?),
                    0,'SCHEME','工作流商机',10,'新商机名称',NOW(),NOW(),'调整','BIDDING',NOW())
                """, id.toString(), id.toString(), type, type.equals("MAJOR_CHANGE") ? "PROJECT_NAME" : null, level, applicant.toString(), reviewer.toString());
        return id;
    }

    private UUID revenue(String ref) {
        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO revenue_entry(id,account_month,province_id,specific_organization,contract_no,sync_candidate,clause_no,
                    clause_amount,source_amount,source_fields,recognition,recognized_amount,recognized_by,
                    recognized_at,created_by,created_at,updated_at)
                VALUES(UUID_TO_BIN(?),'2026-05-01',UUID_TO_BIN(?),FALSE,?,?,'C1',100,100,
                    JSON_OBJECT('三化分类','数字化','产品名称','格物平台','项目名称',?,'省份名称','测试省','地市/组织名称','公司'),
                    JSON_OBJECT('reportedProjectName',?,'projectStatus','已交付','integratedProvinceId',?),
                    10,UUID_TO_BIN(?),NOW(),UUID_TO_BIN(?),NOW(),NOW())
                """, id.toString(), province.toString(), ref, ref, ref, ref, province.toString(),
                reviewer.toString(), applicant.toString());
        return id;
    }

    private UUID agent(UUID other) {
        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO capability_agent_review(id,province_id,contract_no,status,application,review_result,
                    created_by,submitted_by,created_at,updated_at,approver_policy_json)
                VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),'AG1','PENDING_REVIEW',
                    JSON_OBJECT('智能体应用项目名称','设备巡检','申请认定金额（万元）','10'),JSON_OBJECT(),
                    UUID_TO_BIN(?),UUID_TO_BIN(?),NOW(),NOW(),
                    JSON_OBJECT('targetType','ACCOUNT','accountIds',JSON_ARRAY(?,?,?)))
                """, id.toString(), province.toString(), applicant.toString(), applicant.toString(),
                reviewer.toString(), other.toString(), applicant.toString());
        return id;
    }

    @Test void messagesDeduplicateCyclesAndUpdateCounts() throws Exception {
        reviewer = user("SYSTEM_ADMIN", null);
        var p = project("MAJOR_CHANGE", "CITY").toString();
        jdbc.update("UPDATE project_project SET city_id=NULL WHERE id=UUID_TO_BIN(?)", p);
        var a = agent(reviewer).toString();
        var r = revenue("REV").toString();
        var who = reviewer.toString();
        jdbc.update("""
                INSERT INTO project_approval_notification(id,request_id,recipient_id,event_key,kind,created_at)
                VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),UUID_TO_BIN(?),'evt','SUBMITTED','2026-01-01')
                """, p, who);
        jdbc.update("""
                INSERT INTO project_inactivity_case(id,project_id,activity_revision,last_activity_at,status,created_at,updated_at)
                VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),1,NOW(),'OPEN',NOW(),NOW())
                """, p, p);
        for (String kind : java.util.List.of("GROUP","PROVINCE")) {
            jdbc.update("""
                    INSERT INTO project_inactivity_notice(id,case_id,recipient_id,kind,created_at)
                    VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),UUID_TO_BIN(?),?,'2026-01-02')
                    """, p, who, kind);
        }
        jdbc.update("""
                INSERT INTO revenue_notification(id,entry_id,recipient_id,kind,message,created_at)
                VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),'SUBMITTED','计收申请','2026-01-03')
                """, r, r, who);
        jdbc.update("""
                INSERT INTO capability_review_notice(id,review_id,recipient_id,kind,created_at)
                VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),UUID_TO_BIN(?),'SUBMITTED','2026-01-04')
                """, a, who);
        mvc.perform(get(MESSAGES + "?read=false&page=1&size=2").header(ACTOR, who))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(4))
                .andExpect(jsonPath("$.data.items[0].sourceType").value("INACTIVITY"));
        mvc.perform(post(MESSAGES + "/" + r + "/read").header(ACTOR, applicant)
                .contentType("application/json").content("{\"sourceType\":\"REVENUE\"}")).andExpect(status().isForbidden());
        int unread = 4;
        mvc.perform(get(COUNTS).header(ACTOR, who)).andExpect(jsonPath("$.data.count").value(unread));
        for (String source : java.util.List.of("APPROVAL", "AGENT_REVIEW", "INACTIVITY", "REVENUE")) {
            var response = mvc.perform(get(MESSAGES + "?sourceType=" + source + "&read=false").header(ACTOR, who))
                    .andExpect(jsonPath("$.data.totalElements").value(1)).andReturn().getResponse();
            var id = json.readTree(response.getContentAsByteArray()).at("/data/items/0/id").asText();
            mvc.perform(post(MESSAGES + "/" + id + "/read").header(ACTOR, who)
                    .contentType("application/json").content("{\"sourceType\":\"" + source + "\"}")).andExpect(status().isOk());
            mvc.perform(get(COUNTS).header(ACTOR, who)).andExpect(jsonPath("$.data.count").value(--unread));
        }
        mvc.perform(get(MESSAGES + "?read=true").header(ACTOR, who)).andExpect(jsonPath("$.data.totalElements").value(4));
    }

    @Test void agentOrSignAndNoSelfReview() throws Exception {
        var other = user("PROVINCE_REPORTER", formal.reference(reviewer).provinces().stream()
                .filter(p -> !p.id().equals(province)).findFirst().orElseThrow().id());
        var id = agent(other);
        for (var actor : java.util.List.of(other, reviewer, applicant)) {
            int expected = actor.equals(applicant) ? 0 : 1;
            mvc.perform(get(TASKS + "?view=inbox").header(ACTOR, actor)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalElements").value(expected));
            mvc.perform(get(COUNTS).header(ACTOR, actor)).andExpect(jsonPath("$.data.pendingApprovalCount").value(expected));
        }
        decide(applicant,id,"AGENT_REVIEW","REJECTED","退回").andExpect(status().isForbidden());
        decide(other,id,"AGENT_REVIEW","REJECTED","  ").andExpect(status().isBadRequest());
        decide(other,id,"AGENT_REVIEW","APPROVED","通过").andExpect(status().isOk());
        mvc.perform(get(COUNTS).header(ACTOR, reviewer)).andExpect(jsonPath("$.data.pendingApprovalCount").value(0));
    }

    private org.springframework.test.web.servlet.ResultActions decide(UUID actor, UUID id, String source,
            String decision, String opinion) throws Exception {
        return mvc.perform(post(TASKS + "/" + id + "/decision").header(ACTOR, actor).contentType("application/json")
                .content(json.writeValueAsBytes(java.util.Map.of("sourceType",source,"decision",decision,"opinion",opinion))));
    }

    @Test void unifiedInboxReturnsBothFormalApprovals() throws Exception {
        var ids = new java.util.ArrayList<String>();
        for (int i = 1; i <= 2; i++) {
            revenue("MASTER" + i);
            revenue("ALIAS" + i);
            var target = sync.syncByRef(reviewer, "CONTRACT", "MASTER" + i).projectId();
            var source = sync.syncByRef(reviewer, "CONTRACT", "ALIAS" + i).projectId();
            ids.add(merges.submit(applicant, new com.pluto.ndi.formal.dto.FormalMerge.Submit(
                    target, source, false, "重复项目")).approvalId().toString());
        }
        mvc.perform(get(TASKS).header(ACTOR, reviewer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.items[*].id",
                        org.hamcrest.Matchers.containsInAnyOrder(ids.getFirst(), ids.getLast())));
        org.assertj.core.api.Assertions.assertThat(formal.tickets(reviewer, "inbox", 0, Integer.MAX_VALUE)
                .totalPages()).isEqualTo(1);
    }

    private UUID recognition() {
        var entry = revenue("R1");
        jdbc.update("""
                INSERT INTO revenue_recognition_request(id,entry_id,initiator_id,approver_id,base_version,status,proposed,created_at)
                VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),0,'PENDING',
                    JSON_OBJECT('amount',15,'reportedProjectName','测试计收'),NOW())
                """,entry.toString(),entry.toString(),applicant.toString(),reviewer.toString());
        return entry;
    }

    private UUID pending(String source) {
        return switch (source) {
            case "PROJECT_STAGE" -> project("STAGE_ADVANCEMENT","CITY");
            case "PROJECT_CITY_CHANGE" -> project("MAJOR_CHANGE","CITY");
            case "PROJECT_PROVINCE_CHANGE" -> project("MAJOR_CHANGE","PROVINCE");
            case "REVENUE_RECOGNITION" -> recognition();
            case "AGENT_REVIEW" -> {
                applicant = user("SYSTEM_ADMIN",null);
                yield agent(reviewer);
            }
            case "FORMAL_PROJECT" -> {
                revenue("MASTER");
                revenue("ALIAS");
                var target = sync.syncByRef(reviewer,"CONTRACT","MASTER").projectId();
                var from = sync.syncByRef(reviewer,"CONTRACT","ALIAS").projectId();
                yield merges.submit(applicant,new com.pluto.ndi.formal.dto.FormalMerge.Submit(
                        target,from,false,"重复项目")).approvalId();
            }
            default -> throw new IllegalArgumentException();
        };
    }

    private org.springframework.test.web.servlet.ResultActions withdraw(UUID actor, UUID id, String source)
            throws Exception {
        return mvc.perform(post(TASKS + "/{id}/withdraw",id).header(ACTOR,actor).contentType("application/json")
                .content(json.writeValueAsBytes(java.util.Map.of("sourceType",source))));
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"PROJECT_STAGE","PROJECT_CITY_CHANGE",
            "PROJECT_PROVINCE_CHANGE","REVENUE_RECOGNITION","AGENT_REVIEW","FORMAL_PROJECT"})
    void onlyTheActualSubmitterCanWithdrawOnce(String source) throws Exception {
        var id = pending(source);
        var mine = TASKS + "?view=submitted&sourceType=" + source;
        mvc.perform(get(mine).header(ACTOR,applicant)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].canWithdraw").value(true));
        mvc.perform(get(TASKS).header(ACTOR,reviewer))
                .andExpect(jsonPath("$.data.items[0].canWithdraw").value(false));
        withdraw(reviewer,id,source).andExpect(status().isForbidden());
        withdraw(applicant,id,source).andExpect(status().isOk());
        withdraw(reviewer,id,source).andExpect(status().isForbidden());
        withdraw(applicant,id,source).andExpect(status().isConflict());
        mvc.perform(get(mine + "&status=WITHDRAWN").header(ACTOR,applicant))
                .andExpect(jsonPath("$.data.items[0].id").value(id.toString()))
                .andExpect(jsonPath("$.data.items[0].canWithdraw").value(false));
        mvc.perform(get(COUNTS).header(ACTOR,reviewer))
                .andExpect(jsonPath("$.data.pendingApprovalCount").value(0));
        mvc.perform(get(TASKS).header(ACTOR,reviewer)).andExpect(jsonPath("$.data.totalElements").value(0));
    }

    @Test void withdrawingMultiSourceMergeReleasesTargetAndAllSources() throws Exception {
        for (var ref : java.util.List.of("MASTER","A","B")) revenue(ref);
        var target = sync.syncByRef(reviewer,"CONTRACT","MASTER").projectId();
        var sources = java.util.List.of(sync.syncByRef(reviewer,"CONTRACT","A").projectId(),
                sync.syncByRef(reviewer,"CONTRACT","B").projectId());
        var body = new com.pluto.ndi.formal.dto.FormalMerge.Submit(target,null,sources,false,"重复项目");
        var id = merges.submit(applicant,body).approvalId();
        withdraw(applicant,id,"FORMAL_PROJECT").andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals(3,jdbc.queryForObject("""
                SELECT COUNT(*) FROM formal_approval_item WHERE approval_id=UUID_TO_BIN(?) AND released_at IS NOT NULL
                """,Integer.class,id.toString()));
        org.junit.jupiter.api.Assertions.assertNotNull(merges.submit(applicant,body).approvalId());
    }

    @Test void revenueCannotBeWithdrawnOutsideTheCurrentSourceScopeOrWithAStaleVersion() throws Exception {
        var id = recognition();
        var other = formal.reference(reviewer).provinces().stream()
                .filter(p -> !p.id().equals(province)).findFirst().orElseThrow().id();
        jdbc.update("UPDATE revenue_entry SET province_id=UUID_TO_BIN(?) WHERE id=UUID_TO_BIN(?)",
                other.toString(),id.toString());
        withdraw(applicant,id,"REVENUE_RECOGNITION").andExpect(status().isForbidden());
        jdbc.update("UPDATE revenue_entry SET province_id=UUID_TO_BIN(?),version_no=version_no+1 WHERE id=UUID_TO_BIN(?)",
                province.toString(),id.toString());
        withdraw(applicant,id,"REVENUE_RECOGNITION").andExpect(status().isConflict());
        mvc.perform(get(TASKS).header(ACTOR,reviewer)).andExpect(jsonPath("$.data.totalElements").value(1));
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"REVENUE_RECOGNITION","AGENT_REVIEW"})
    void failedAuditKeepsTheTaskOpenAndRetryable(String source,
            @Autowired com.pluto.ndi.shared.audit.AuditWriter audit) throws Exception {
        var id = pending(source);
        var writer = (org.springframework.aop.framework.Advised) audit;
        org.aopalliance.intercept.MethodInterceptor failure = invocation -> {
            var args = invocation.getArguments();
            if (args.length == 5 && id.equals(args[2])) args[3] = null;
            return invocation.proceed();
        };
        writer.addAdvice(failure);
        try {
            withdraw(applicant,id,source).andExpect(status().is5xxServerError());
        } finally {
            writer.removeAdvice(failure);
        }
        mvc.perform(get(TASKS).header(ACTOR,reviewer)).andExpect(jsonPath("$.data.totalElements").value(1));
        withdraw(applicant,id,source).andExpect(status().isOk());
    }

    @Test void invalidSourceOrRevokedAccessNeverMutatesTheRequest() throws Exception {
        var id = pending("PROJECT_STAGE");
        withdraw(applicant,id,"PROJECT_CITY_CHANGE").andExpect(status().isBadRequest());
        withdraw(applicant,id,"FORMAL_PROJECT").andExpect(status().isNotFound());
        withdraw(applicant,id,"UNKNOWN").andExpect(status().isBadRequest());
        mvc.perform(post(TASKS + "/{id}/withdraw",id).header(ACTOR,applicant)
                .contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        for (String permission : java.util.List.of("opportunities:edit","approvals:view")) {
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NOW()
                    WHERE role_code='PROVINCE_REPORTER' AND permission_key=?
                    """,permission);
            withdraw(applicant,id,"PROJECT_STAGE").andExpect(status().isForbidden());
            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=NULL
                    WHERE role_code='PROVINCE_REPORTER' AND permission_key=?
                    """,permission);
        }
        withdraw(applicant,id,"PROJECT_STAGE").andExpect(status().isOk());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({
            "PROJECT_STAGE,true", "PROJECT_STAGE,false", "REVENUE_RECOGNITION,true", "REVENUE_RECOGNITION,false",
            "AGENT_REVIEW,true", "AGENT_REVIEW,false", "FORMAL_PROJECT,true", "FORMAL_PROJECT,false"})
    void concurrentWithdrawOrRejectHasExactlyOneWinner(String source, boolean bothWithdraw) throws Exception {
        var id = pending(source);
        var start = new java.util.concurrent.CyclicBarrier(2);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> {
                start.await(10,java.util.concurrent.TimeUnit.SECONDS);
                return withdraw(applicant,id,source).andReturn().getResponse().getStatus();
            });
            var second = pool.submit(() -> {
                start.await(10,java.util.concurrent.TimeUnit.SECONDS);
                return (bothWithdraw ? withdraw(applicant,id,source) : decide(reviewer,id,source,"REJECTED","退回"))
                        .andReturn().getResponse().getStatus();
            });
            var left = first.get(30,java.util.concurrent.TimeUnit.SECONDS);
            var right = second.get(30,java.util.concurrent.TimeUnit.SECONDS);
            org.assertj.core.api.Assertions.assertThat(left).isIn(200,409);
            org.assertj.core.api.Assertions.assertThat(right).isIn(200,409,403);
            org.assertj.core.api.Assertions.assertThat((left == 200) ^ (right == 200)).isTrue();
            if (bothWithdraw) org.assertj.core.api.Assertions.assertThat(right).isIn(200,409);
        }
        withdraw(applicant,id,source).andExpect(status().isConflict());
    }

    @Test void sixSourcesWithMergePreviewAndDomainDecisions() throws Exception {
        var stage = project("STAGE_ADVANCEMENT","CITY");
        var cityChange = project("MAJOR_CHANGE","CITY");
        var provinceChange = project("MAJOR_CHANGE","PROVINCE");
        jdbc.update("UPDATE project_project SET city_id=NULL WHERE id=UUID_TO_BIN(?)", provinceChange.toString());
        var agentId = agent(reviewer);
        var entry = recognition();
        revenue("MASTER");
        revenue("ALIAS");
        var target = sync.syncByRef(reviewer,"CONTRACT","MASTER").projectId();
        var source = sync.syncByRef(reviewer,"CONTRACT","ALIAS").projectId();
        var merge = merges.submit(applicant,new com.pluto.ndi.formal.dto.FormalMerge.Submit(
                target,source,false,"重复项目")).approvalId();
        mvc.perform(get(TASKS + "?view=inbox&size=2").header(ACTOR,reviewer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(6)).andExpect(jsonPath("$.data.items.length()").value(2));
        mvc.perform(get(COUNTS).header(ACTOR,reviewer)).andExpect(jsonPath("$.data.pendingApprovalCount").value(6));
        mvc.perform(get(TASKS + "?view=submitted&sourceType=PROJECT_CITY_CHANGE&keyword=工作流").header(ACTOR,applicant))
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(cityChange.toString()))
                .andExpect(jsonPath("$.data.items[0].canDecide").value(false));
        mvc.perform(get(TASKS + "?sourceType=FORMAL_PROJECT").header(ACTOR,reviewer))
                .andExpect(jsonPath("$.data.items[0].mergePreview.approvalId").value(merge.toString()))
                .andExpect(jsonPath("$.data.items[0].mergePreview.fieldDiffs.length()").value(9))
                .andExpect(jsonPath("$.data.items[0].mergePreview.sourceRef").value("合同编号 ALIAS"));
        decide(reviewer,stage,"PROJECT_CITY_CHANGE","REJECTED","来源错误").andExpect(status().isForbidden());
        decide(reviewer,stage,"PROJECT_STAGE","REJECTED","补材料").andExpect(status().isOk());
        decide(reviewer,cityChange,"PROJECT_CITY_CHANGE","REJECTED","需调整").andExpect(status().isOk());
        decide(reviewer,provinceChange,"PROJECT_PROVINCE_CHANGE","REJECTED","需调整").andExpect(status().isOk());
        decide(reviewer,entry,"REVENUE_RECOGNITION","REJECTED","需调整").andExpect(status().isOk());
        decide(reviewer,agentId,"AGENT_REVIEW","REJECTED","需调整").andExpect(status().isOk());
        decide(reviewer,merge,"FORMAL_PROJECT","APPROVED","同意").andExpect(status().isOk());
        mvc.perform(get(TASKS + "?view=processed&status=REJECTED&keyword=工作流").header(ACTOR,reviewer))
                .andExpect(jsonPath("$.data.totalElements").value(3))
                .andExpect(jsonPath("$.data.items[0].viewBucket").value("processed"));
        mvc.perform(get(TASKS + "?view=processed&status=APPROVED").header(ACTOR,reviewer))
                .andExpect(jsonPath("$.data.items[0].mergePreview.approvalId").value(merge.toString()));
        mvc.perform(get(COUNTS).header(ACTOR,reviewer)).andExpect(jsonPath("$.data.pendingApprovalCount").value(0));
    }

    @Test void revokedPermissionsBlockBothReadAndWrite() throws Exception {
        var id = project("MAJOR_CHANGE","CITY");
        jdbc.update("""
                UPDATE identity_role_permission_grant SET deleted_at=NOW()
                WHERE role_code='GROUP_REVIEWER' AND permission_key IN ('approvals:view','notifications:view')
                """);
        mvc.perform(get(MESSAGES).header(ACTOR,reviewer)).andExpect(status().isForbidden());
        mvc.perform(get(TASKS).header(ACTOR,reviewer)).andExpect(status().isForbidden());
        mvc.perform(post(MESSAGES + "/" + id + "/read").header(ACTOR,reviewer)
                .contentType("application/json").content("{\"sourceType\":\"APPROVAL\"}")).andExpect(status().isForbidden());
        decide(reviewer,id,"PROJECT_CITY_CHANGE","REJECTED","退回").andExpect(status().isForbidden());
        mvc.perform(get(COUNTS).header(ACTOR,reviewer)).andExpect(jsonPath("$.data.pendingApprovalCount").value(0));
    }

    @Test void processedIncludesWithdrawalsAndConflictsOnlyInScope() throws Exception {
        var outside = user("PROVINCE_REPORTER",formal.reference(reviewer).provinces().stream()
                .filter(p -> !p.id().equals(province)).findFirst().orElseThrow().id());
        for (String state : java.util.List.of("WITHDRAWN","CONFLICT")) {
            var id = project("MAJOR_CHANGE","CITY");
            jdbc.update("UPDATE project_approval_request SET status=?,decided_at=NOW() WHERE id=UUID_TO_BIN(?)",
                    state,id.toString());
            mvc.perform(get(TASKS + "?view=processed&status=" + state).header(ACTOR,reviewer))
                    .andExpect(jsonPath("$.data.items[0].status").value(state))
                    .andExpect(jsonPath("$.data.items[0].canDecide").value(false));
        }
        mvc.perform(get(TASKS + "?view=processed").header(ACTOR,outside))
                .andExpect(jsonPath("$.data.totalElements").value(0));
    }
}
