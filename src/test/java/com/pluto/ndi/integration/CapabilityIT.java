package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;
import org.springframework.test.context.NestedTestConfiguration;

// Only the nested scenarios load their Spring configuration and reset application data.
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class CapabilityIT extends SharedMySqlIT {

    @Nested
    class Promotions extends AgentPromotionScenarios {}

    @Nested
    class DevicesAndReviews extends GewuDevicesAndAgentReviewsScenarios {}

    @Nested
    class Imports extends GewuImportScenarios {}
}
