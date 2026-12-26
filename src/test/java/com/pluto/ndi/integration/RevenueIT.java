package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;

// Only the nested scenarios load their Spring configuration and reset application data.
class RevenueIT extends SharedMySqlIT {

    @Nested
    class RecognitionAndReporting extends RevenueScenarios {
        @Nested
        class FormalSync extends FormalSyncCases {}
    }

    @Nested
    class BusinessKeys extends RevenueBusinessKeyScenarios {
        @Nested
        class DatabaseIdentity extends DatabaseIdentityCases {}
    }
}
