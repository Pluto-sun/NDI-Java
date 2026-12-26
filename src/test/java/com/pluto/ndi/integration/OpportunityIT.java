package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;
import org.springframework.test.context.NestedTestConfiguration;

// Each group inherits only its own Spring configuration and application reset.
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class OpportunityIT extends SharedMySqlIT {

    @Nested
    class Creation extends ProjectCreationScenarios {}

    @Nested
    class ProfileAndProgress extends ProjectProfileAndProgressScenarios {}

    @Nested
    class Workbench extends ProjectWorkbenchScenarios {}

    @Nested
    class SearchAndExport extends ProjectSearchAndExportScenarios {}

    @Nested
    class Documents extends ProjectDocumentsScenarios {}

    @Nested
    class Conversion extends ProjectConversionScenarios {}

    @Nested
    class Attribution extends ProjectAttributionScenarios {}

    @Nested
    class Imports extends ProjectImportScenarios {}

    @Nested
    class ImportWizard extends ProjectImportWizardScenarios {}

    @Nested
    class HistoricalTrends extends HistoricalTrendImportScenarios {}

    @Nested
    class MonthlySnapshots extends ProjectMonthlySnapshotScenarios {}

    @Nested
    class Responsibility extends ProjectResponsiblePersonScenarios {}

    @Nested
    class EmptyData extends ZeroDataProjectScenarios {}

    @Nested
    class Allocations extends AllocationScenarios {}
}
