"""Exact current names. Spec stems are relative to frontend/e2e in each mode.
Targets describe the migration only. Never select a future file to replace a live one.
"""

# domain -> target IT, golden spec stem, current application ITs
DOMAINS = {
    'opportunities': ('OpportunityIT', 'opportunities', '''
        ProjectApprovalIT ProjectAttributionIT ProjectImportIT ProjectImportWizardIT
        HistoricalTrendImportIT ProjectMonthlySnapshotIT ProjectResponsiblePersonIT
        ZeroDataProjectIT AllocationIT'''),
    'formal': ('FormalProjectIT', 'formal', 'FormalProjectIT FormalBatchIT'),
    'revenue': ('RevenueIT', 'revenue', 'RevenueIT RevenueBusinessKeyIT'),
    'scheduling': ('ProductionPlanIT', 'scheduling', 'ProductionPlanIT'),
    'capability': ('CapabilityIT', 'capability', 'AgentPromotionIT GewuDevicesAndAgentReviewsIT GewuImportIT'),
    'admin': ('AdministrationIT', 'admin', '''
        IdentityAdministrationIT IdentitySessionIT ReviewerProvinceScopeIT BackupTaskIT ApplicationIT'''),
    'workflow': ('WorkflowIT', 'workflow', '''
        ProjectApprovalIT ProjectFieldChangesIT ProjectInactivityIT UnifiedWorkflowIT'''),
}
ALIASES = {'formal-projects': 'formal'}
SPECIAL = {
    'admin': 'ApplicationHarnessIT MinioObjectStorageIT BackupArchiveIT',
    'capability': 'WangwuCockpitIT',
}
BASES = {'ApplicationMySqlIT', 'SharedMySqlIT'}
SESSION_GOLDEN = 'session/session'

# Shared changes expand via --impact. A normal domain run includes its shared
# checks without recursively pulling in all other consumers.
SHARED = {
    'sorting': 'opportunities formal revenue scheduling capability admin workflow',
    'export': 'opportunities formal revenue scheduling capability',
    'permission': 'opportunities formal revenue scheduling capability admin workflow',
    'shell': 'opportunities formal revenue scheduling capability admin workflow',
    'import': 'opportunities formal revenue scheduling capability admin',
    'cockpit': 'opportunities revenue scheduling capability',
}

# Group keys can name a shared dependency or multiple direct consumers.
UNIT = {
    'opportunities': '''
        AllocationPermissionTest AttributionBaselineTest ConversionTest DocumentServiceTest
        HistoricalSnapshotOverwriteTest OpportunityContractTest OpportunityRulesTest ProjectActivityServiceTest
        ProjectAttributionFilterTest ProjectContextServiceTest ProjectCsvWriterTest ProjectDraftServiceTest
        ProjectDuplicateServiceTest ProjectExcelReaderTest ProjectExpertNamesTest ProjectExportFieldTest
        ProjectExportRowServiceTest ProjectExportServiceTest ProjectHistoryServiceTest ProjectImportAttributesTest
        ProjectImportWorkbookWriterTest ProjectNameMatcherTest ProjectNarrativeTextTest ProjectNationalSummaryTest
        ProjectPlanningFieldsTest ProjectQueryTest ProjectServiceTest''',
    'formal': 'FormalExportTest FormalMergeRulesTest FormalRulesTest FormalSnapshotArchitectureTest FormalWorkbookTest',
    'formal revenue': 'FormalRevenueSyncCalculatorTest',
    'revenue': '''
        RevenueDeletionTest RevenueFieldsTest RevenueImportReferenceTest RevenueNationalSummaryTest
        RevenueSourceNormalizerTest RevenueSourceOptionsTest''',
    'scheduling': '''
        ProductionImportMonthTest ProductionImportReferenceTest ProductionOverviewControllerTest
        SchedulingOverviewServiceTest''',
    'capability': '''
        ArchiveUploadPolicyTest CapabilityImportDayTest CapabilityImportReferenceTest CapabilityTemplateTest
        GewuArchiveServiceTest MonthlyTokenImportTest MonthlyTokenWorkbookTest WangwuCockpitServiceTest''',
    'admin': '''
        BackupTaskWorkerTest IdentityProfileServiceTest OrganizationServiceTest OrganizationShortNamesTest
        RecordDeletionTest RemovedDeletionRouteTest RestoreSafetyTest TestSchedulingConfigurationTest''',
    'admin opportunities capability': 'BrowserStorageEndpointResolverTest MinioObjectStorageSigningTest',
    'workflow opportunities revenue': 'ApprovalPolicyServiceTest ProjectApprovalInboxServiceTest UnifiedApprovalTest',
    'shell': 'ApiWebContractTest ApplicationArchitectureTest PageResponseTest RegionAdcodeCatalogTest',
    'permission': 'ApiSecurityContractTest RolePermissionKeyTest SessionCookieSupportTest',
    'sorting': 'ListColumnConfigurationServiceTest ListSortingTest',
    'export': 'ExportColumnSelectorTest FilteredCsvExportTest',
    'import': '''
        ExcelHeaderMappingTest ExcelImportLimitsTest ExcelTemplateStylesTest ImportCellTest
        ImportTemplateConfigurationServiceTest ScopedImportTemplateTest''',
}
FRONTEND = {
    'cockpit': 'cockpit-drill cockpit provinces',
    'import': 'import-templates',
    'sorting': 'list-columns',
    'revenue': 'revenue-precision revenue-source revenue-trend',
    'shell': 'shell',
    'capability': 'wangwu-metrics',
}
LOCAL_ACTOR = {
    'opportunities': '''
        attribution-workbench collaboration-province dashboard design-changes disabled-leader
        draft-deletion-network-import historical-snapshots import-projects lifecycle map-attribution-range
        map-stage-filter project-dates project-filters project-list-summary project-list-viewport
        project-region-filters project-ui-layout read-only-documents recent-activities workbench
        workbench-history workbench-refresh''',
    'opportunities formal': 'benchmark-mappings',
    'opportunities revenue capability': 'november-requirements',
    'formal': 'formal-merge-governance formal-project-batch formal-project-single formal-unified-number',
    'revenue': '''
        revenue revenue-category-and-month-filter revenue-cockpit revenue-list-design
        revenue-network-duplicates revenue-source-search''',
    'revenue capability': 'import-revenue-device-dec07',
    'scheduling': 'production scheduling-cockpit',
    'capability': '''
        capability-ledger-views gewu-archives gewu-cockpit-link gewu-devices-agent-reviews
        intelligence-capability monthly-token-failure-export wangwu-cockpit''',
    'admin': 'http-crypto management-ledger-views operation-audit',
    'admin formal revenue': 'admin-permissions-columns-product-filter',
    'workflow opportunities': 'approval-records drafts-and-decisions inactivity major-change',
    'workflow opportunities revenue': 'message-center notifications unified-approval-policy',
    'cockpit': 'cockpit-polish module-dashboards',
    'permission': 'batch-delete-and-topbar role-permission-local-actor',
    'sorting': 'list-column-pagination list-columns sorting-reminder-configuration',
    'export': 'export-fields ledger-dec09',
    'import': 'import-limits import-preview-pagination import-templates',
    'shell': '''
        antd-overlays blocking-overlay compact-ledgers design-consistency ledger-details-and-anchored-filters
        ledger-filters-layout module-navigation overlay-history pack1-antd-health pack2-antd-health''',
}
# SESSION is a mode, not an eighth domain. Admin owns the whole auth suite.
SESSION = {
    'admin': 'account administration backups insecure-http-auth provinces',
    'permission': 'logout-resume role-permissions',
    'sorting': 'column-order',
    'capability': 'agent-promote gewu-archives',
    'opportunities workflow revenue': 'approval-self-review',
    'opportunities capability': 'browser-file-entries',
    'opportunities': 'import-wizard project-export-download reviewer-provinces',
    'workflow': 'inactivity-administration role-permission-messages',
    'scheduling': 'production scheduling-cockpit',
    'revenue': 'revenue revenue-cockpit',
}

# The existing specs explicitly skip these three titles on matrix projects.
DESKTOP_ONLY = {
    ('batch-delete-and-topbar.spec.ts', '管理员可批量删除六个台账，非管理员与过期版本被拒绝'),
    ('batch-delete-and-topbar.spec.ts', '排产跨页只删除当前页勾选项且不拉取分页快照'),
    ('import-limits.spec.ts', '月度 Token 拒绝超限源行，分批导入2001行并允许2004条展开记录'),
}
