package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.springframework.test.context.NestedTestConfiguration;

// Only the nested scenarios load their Spring configuration and reset application data.
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class CapabilityIT extends SharedMySqlIT {

    @Nested
    class Promotions extends AgentPromotionScenarios {
        @org.junit.jupiter.api.Test void cockpitFiltersAgentsBeforeCustomerAndTokenTotals() throws Exception {
            var local = java.util.UUID.randomUUID().toString();
            jdbc.update("""
                    INSERT INTO identity_user_account(id,login_name,display_name,province_id,enabled)
                    SELECT UUID_TO_BIN(?),?,'省用户',id,TRUE FROM organization_province WHERE province_code='440000'
                    """, local, local);
            jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'PROVINCE_REPORTER')", local);
            jdbc.update("DELETE FROM intelligence_capability WHERE id=UUID_TO_BIN(?)", source.toString());
            for (String code : java.util.List.of("440000", "320000")) {
                var agent = java.util.UUID.randomUUID().toString();
                jdbc.update("""
                        INSERT INTO intelligence_capability(id,kind,province_id,details,updated_at)
                        SELECT UUID_TO_BIN(?),'AGENTS_LIVE',id,JSON_OBJECT('最终客户名称','同一客户',
                            '上线月份',IF(province_code='440000','2026-01','2025-12')),NOW(6)
                        FROM organization_province WHERE province_code=?
                        """, agent, code);
                jdbc.update("INSERT INTO intelligence_token(id,agent_id,metric_month,amount) VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),'2026-01',7)", agent);
            }
            var api = new CockpitRequests(mvc, "/api/v1/capability/wangwu-cockpit");
            api.verify(actor, java.util.UUID.fromString(local));
            mvc.perform(api.request(actor).param("year","2026","2026")).andExpect(status().isBadRequest());
            mvc.perform(api.request(actor).param("year","2026")).andExpect(jsonPath("$.data.customers").value(1))
                    .andExpect(jsonPath("$.data.agents").value(1))
                    .andExpect(jsonPath("$.data.tokenAmount").value(14));
            mvc.perform(api.request(actor, "广东省").param("year","2026")).andExpect(jsonPath("$.data.agents").value(1))
                    .andExpect(jsonPath("$.data.tokenAmount").value(7));
            mvc.perform(api.request(actor, "海南省").param("year","2026")).andExpect(jsonPath("$.data.customerRanking").isEmpty());
        }
    }

    @Nested
    class DevicesAndReviews extends GewuDevicesAndAgentReviewsScenarios {}

    @Nested
    class Imports extends GewuImportScenarios {}
}
