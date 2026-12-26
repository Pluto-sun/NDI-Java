package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;
import org.springframework.test.context.NestedTestConfiguration;

// Each group inherits only its own Spring configuration and application reset.
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class WorkflowIT extends SharedMySqlIT {

    @Nested
    class ApprovalPolicies extends ProjectApprovalPoliciesScenarios {}

    @Nested
    class ApprovalDecisions extends ProjectApprovalDecisionsScenarios {}

    @Nested
    class ApprovalHistory extends ProjectApprovalHistoryScenarios {}

    @Nested
    class FieldChanges extends ProjectFieldChangesScenarios {}

    @Nested
    class Inactivity extends ProjectInactivityScenarios {}

    @Nested
    class UnifiedInbox extends UnifiedWorkflowScenarios {}
}
