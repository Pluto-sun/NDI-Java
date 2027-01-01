package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

abstract class ProjectConversionScenarios extends ProjectFixture {

    @Test
    void opportunityAliasesShareScopeAndPreserveBenchmark() throws Exception {
        var actor = cityUserId.toString();
        var path = "/api/v1/opportunities";
        var payload = """
                {"provinceId":"%s","cityId":"%s","projectName":"能源商机","customerName":"客户",
                 "industryCode":"P08","industryProduct":"能源版","customerNeed":"需求","totalAmount":100,
                 "provinceLeaderUserId":"%s","cityAccountManagerName":"经理","coCreationBenchmark":true,
                 "categoryAmounts":[{"categoryCode":"NETWORK","expectedAmount":80}],
                 "initialProgress":"初次交流","nextAction":"提交方案"}
                """.formatted(provinceId, cityId, provinceUserId);
        for (var route : List.of(path, "/api/v1/projects")) {
            mockMvc.perform(post(route).header("X-NDI-Actor-Id", actor)
                            .contentType("application/json").content(payload.replace("能源版", "钢铁版")))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(get(route).header("X-NDI-Actor-Id", actor).param("industryProduct", "钢铁版"))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(post("/api/v1/projects/drafts").header("X-NDI-Actor-Id", actor)
                        .contentType("application/json").content("""
                                {"title":"待完善","data":{"industryProduct":"钢铁版"}}
                                """))
                .andExpect(status().isBadRequest());
        var created = mockMvc.perform(post(path).header("X-NDI-Actor-Id", actor)
                        .contentType("application/json").content(payload))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.data.industryProduct").value("能源版"))
                .andExpect(jsonPath("$.data.coCreationBenchmark").value(false))
                .andReturn().getResponse().getContentAsByteArray();
        var row = json.readTree(created).path("data");
        var id = row.path("id").asText();
        jdbc.update("UPDATE project_project SET co_creation_benchmark=TRUE WHERE id=UUID_TO_BIN(?)", id);
        var profile = """
                {"expectedVersion":%d,"customerName":"客户","customerNeed":"需求","industryCode":"P08",
                 "industryProduct":"汽车版","coCreationBenchmark":false}
                """.formatted(row.path("version").asLong());
        for (var route : List.of(path, "/api/v1/projects")) {
            mockMvc.perform(put(route + "/" + id + "/profile").header("X-NDI-Actor-Id", actor)
                            .contentType("application/json").content(profile.replace("汽车版", "钢铁版")))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(put(path + "/" + id + "/profile").header("X-NDI-Actor-Id", actor)
                        .contentType("application/json").content(profile))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.coCreationBenchmark").value(true));
        mockMvc.perform(get("/api/v1/projects/" + id).header("X-NDI-Actor-Id", actor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.industryProduct").value("汽车版"))
                .andExpect(jsonPath("$.data.coCreationBenchmark").value(true));
        mockMvc.perform(get(path).header("X-NDI-Actor-Id", actor).param("industryProduct", "汽车版"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(id));
        jdbc.update("UPDATE project_project SET current_stage_code='LEGACY_SIGNED' WHERE id=UUID_TO_BIN(?)", id);
        mockMvc.perform(get(path).header("X-NDI-Actor-Id", actor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mockMvc.perform(get(path).param("stage", "LEGACY_SIGNED").header("X-NDI-Actor-Id", actor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(id));
        mockMvc.perform(get(path + "/national-summary").header("X-NDI-Actor-Id", actor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.stageRows.length()").value(4));
        mockMvc.perform(get(path + "/dev/actors").header("X-NDI-Actor-Id", actor)).andExpect(status().isForbidden());
        mockMvc.perform(post(path + "/exports").header("X-NDI-Actor-Id", actor).contentType("application/json")
                .content("""
                        {"filter":{"industryProduct":"汽车版","stage":["LEGACY_SIGNED"]},"selectedFields":["industryProduct"]}
                        """)).andExpect(status().isAccepted()).andExpect(jsonPath("$.data.fields[0]").value("industryProduct"));
        var admin = UUID.randomUUID();
        addUser(admin, "SYSTEM_ADMIN", false);
        var selected = json.writeValueAsString(List.of(Map.of("id",id, "version",projectService
                .findDetail(cityUserId, UUID.fromString(id)).versionNo())));
        mockMvc.perform(post(path + "/batch-delete").header("X-NDI-Actor-Id", actor)
                        .contentType("application/json").content(selected)).andExpect(status().isForbidden());
        jdbc.update("""
                UPDATE identity_role_permission_grant SET deleted_at=NOW()
                WHERE role_code='CITY_REPORTER' AND permission_key='opportunities:view'
                """);
        for (var root : List.of(path, "/api/v1/projects")) {
            mockMvc.perform(get(root + "/" + id).header("X-NDI-Actor-Id", actor)).andExpect(status().isForbidden());
            mockMvc.perform(get(root).header("X-NDI-Actor-Id", actor)).andExpect(status().isForbidden());
        }
        mockMvc.perform(post(path + "/batch-delete").header("X-NDI-Actor-Id", admin.toString())
                        .contentType("application/json").content(selected))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("APPLIED"))
                .andExpect(jsonPath("$.data.affected").value(1));
        mockMvc.perform(get(path + "/" + id).header("X-NDI-Actor-Id", admin.toString())).andExpect(status().isNotFound());
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder conversion(
            UUID id, long version, String number, int amount) throws Exception {
        return post("/api/v1/opportunities/{id}/convert-to-project", id).contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("approverId", interfaceUserId, "version", version,
                        "bizNoFallback", number.equals("B"), "refNo", "　"+number+"　", "sourceOrg", "来源组织", "sourceProvince", "来源省",
                        "contractAmount", amount, "products", Map.of("net5g", 10, "gewu", 20, "bigData", 0, "wangwu", 0))));
    }

    @Test
    void unifiedWithdrawalReleasesTheConversionNumber() throws Exception {
        var id = createProject();
        jdbc.update("INSERT INTO organization_province(id,province_code,province_name,enabled) VALUES(UUID_TO_BIN(UUID()),'OTHER','来源省',true)");
        jdbc.update("UPDATE project_project SET current_stage_code='LEGACY_SIGNED' WHERE id=UUID_TO_BIN(?)", id.toString());
        var header = "X-NDI-Actor-Id";
        long version = projectService.findDetail(cityUserId,id).versionNo();
        var response = mockMvc.perform(conversion(id,version,"A",30).header(header,cityUserId))
                .andExpect(status().isOk()).andReturn().getResponse();
        var approval = json.readTree(response.getContentAsByteArray()).at("/data/approvalId").asText();
        mockMvc.perform(post("/api/v1/approvals/unified/{id}/withdraw",approval).header(header,cityUserId)
                .contentType("application/json").content(json.writeValueAsBytes(Map.of("sourceType","PROJECT_STAGE"))))
                .andExpect(status().isOk());
        mockMvc.perform(conversion(id,projectService.findDetail(cityUserId,id).versionNo(),"A",30).header(header,cityUserId))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("PENDING"));
    }

    @Test
    void conversionApprovesMultipleContractsWithOriginalStageRole() throws Exception {
        var id = createProject();
        var other = UUID.randomUUID();
        jdbc.update("INSERT INTO organization_province(id,province_code,province_name,enabled) VALUES(UUID_TO_BIN(?),'OTHER','来源省',true)", other.toString());
        jdbc.update("UPDATE project_project SET current_stage_code='LEGACY_SIGNED',contract_no='OLD',signed_amount=98,co_creation_benchmark=true,industry_product='能源版' WHERE id=UUID_TO_BIN(?)", id.toString());
        var outsider = UUID.randomUUID();
        addUserInProvince(outsider, other, null, "PROVINCE_REPORTER");
        String header = "X-NDI-Actor-Id";
        mockMvc.perform(conversion(id,0,"A",30)).andExpect(status().isUnauthorized());
        mockMvc.perform(conversion(id,0,"A",30).header(header, outsider)).andExpect(status().isForbidden());
        mockMvc.perform(conversion(id,0,"A",29).header(header, cityUserId)).andExpect(status().isBadRequest());
        long version = projectService.findDetail(cityUserId,id).versionNo();
        boolean rejectedOnce = false;
        for (var number : List.of("A","A","B")) {
            var submitted = mockMvc.perform(conversion(id,version,number,30).header(header,cityUserId))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("PENDING"))
                    .andReturn().getResponse();
            var approval = json.readTree(submitted.getContentAsByteArray()).at("/data/approvalId").asText();
            var path = "/api/v1/projects/approvals/" + approval;
            mockMvc.perform(get(path).header(header,interfaceUserId)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.conversionPayload.refNo").value(number))
                    .andExpect(jsonPath("$.data.conversionPayload.bizNoFallback").value(number.equals("B")));
            mockMvc.perform(conversion(id,version,"OTHER",30).header(header,cityUserId)).andExpect(status().isConflict());
            var approve = !number.equals("A") || rejectedOnce;
            var decision = post(path+"/decision").header(header,interfaceUserId).contentType("application/json")
                    .content(json.writeValueAsBytes(Map.of("approved",approve,"opinion","核对")));
            mockMvc.perform(decision).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value(approve?"APPROVED":"REJECTED"));
            mockMvc.perform(decision).andExpect(status().isConflict());
            var detail = projectService.findDetail(cityUserId,id);
            assertThat(detail.currentStageCode()).isEqualTo(approve?"CONVERTED":"LEGACY_SIGNED");
            assertThat(detail.contractNo()).isEqualTo("OLD");
            assertThat(detail.signedAmount()).isEqualByComparingTo("98");
            version = detail.versionNo();
            rejectedOnce = true;
        }
        var body = mockMvc.perform(get("/api/v1/opportunities/{id}",id).header(header,cityUserId))
                .andExpect(status().isOk()).andReturn().getResponse();
        var linked = json.readTree(body.getContentAsByteArray()).at("/data/linkedProjects");
        assertThat(linked.size()).isEqualTo(2);
        jdbc.update("UPDATE project_project SET co_creation_benchmark=false WHERE id=UUID_TO_BIN(?)",id.toString());
        for (var row : linked) {
            assertThat(row.get("bizNoFallback").asBoolean()).isEqualTo(row.get("refNo").asText().equals("B"));
            mockMvc.perform(get("/api/v1/formal-projects/{id}",row.get("id").asText()).header(header,cityUserId))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.opportunityId").value(id.toString()))
                    .andExpect(jsonPath("$.data.benchmark").value(true)).andExpect(jsonPath("$.data.sourceProvince").value("来源省"))
                    .andExpect(jsonPath("$.data.customerNeed").value("客户需要系统升级"))
                    .andExpect(jsonPath("$.data.industryProduct").doesNotExist());
        }
    }
}
