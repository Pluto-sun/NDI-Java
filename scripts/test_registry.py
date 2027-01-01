"""Exact current names. Spec stems are relative to frontend/e2e in each mode.
Seven domain suites and their shared desktop checks run before SESSION.
"""

# domain -> application IT, golden spec stem
DOMAINS = {
    'opportunities': ('OpportunityIT', 'opportunities'),
    'formal': ('FormalProjectIT', 'formal'),
    'revenue': ('RevenueIT', 'revenue'),
    'scheduling': ('ProductionPlanIT', 'scheduling'),
    'capability': ('CapabilityIT', 'capability'),
    'admin': ('AdministrationIT', 'admin'),
    'workflow': ('WorkflowIT', 'workflow'),
}
ALIASES = {'formal-projects': 'formal'}
SPECIAL = {
    'admin': 'ApplicationHarnessIT MinioObjectStorageIT BackupArchiveIT',
    'capability': 'WangwuCockpitIT',
}
BASES = {'ApplicationMySqlIT', 'SharedMySqlIT'}
SESSION_GOLDEN = 'session/session'

# Shared L1 consumers. Explicit --impact also selects shared browser checks.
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
        AllocationPermissionTest AttributionBaselineTest ConversionTest
        HistoricalSnapshotOverwriteTest OpportunityContractTest OpportunityRulesTest ProjectActivityServiceTest
        ProjectAttributionFilterTest ProjectContextServiceTest ProjectCsvWriterTest ProjectDraftServiceTest
        ProjectDuplicateServiceTest ProjectExcelReaderTest ProjectExpertNamesTest ProjectExportFieldTest
        ProjectExportRowServiceTest ProjectExportServiceTest ProjectHistoryServiceTest ProjectImportAttributesTest
        ProjectImportWorkbookWriterTest ProjectMonthlySnapshotServiceTest ProjectNameMatcherTest ProjectNarrativeTextTest ProjectNationalSummaryTest
        ProjectBindingAccountsTest ProjectPlanningFieldsTest ProjectQueryTest ProjectServiceTest''',
    'opportunities scheduling capability revenue': 'CockpitProvincesTest',
    'opportunities admin capability': 'DocumentServiceTest',
    'formal': 'FormalDeletionTest FormalExportTest FormalMergeRulesTest FormalRulesTest FormalRegionTest FormalSnapshotArchitectureTest FormalWorkbookTest',
    'formal revenue': 'FormalRevenueSyncCalculatorTest',
    'revenue': '''
        RevenueAccessScopeTest RevenueProductsTest RevenueDeletionTest RevenueFieldsTest RevenueImportReferenceTest RevenueNationalSummaryTest
        RevenueSourceNormalizerTest RevenueSourceOptionsTest''',
    'scheduling': '''
        ProductionImportMonthTest ProductionImportReferenceTest ProductionOverviewControllerTest
        SchedulingOverviewServiceTest''',
    'capability': '''
        ArchiveUploadPolicyTest CapabilityImportDayTest CapabilityImportReferenceTest CapabilityTemplateTest
        DeviceProjectTest GewuArchiveServiceTest MonthlyTokenImportTest MonthlyTokenWorkbookTest TokenScreenshotTest WangwuCockpitServiceTest''',
    'admin': '''
        AuditWriterTest OperationLogTest FeedbackRulesTest AccountImportRulesTest AccountImportServiceTest BackupTaskWorkerTest IdentityAdministrationServiceTest IdentityProfileServiceTest OrganizationServiceTest OrganizationShortNamesTest
        ProvinceCityMatcherTest RecordDeletionTest RemovedDeletionRouteTest RestoreSafetyTest TestSchedulingConfigurationTest''',
    'admin opportunities capability': 'BrowserStorageEndpointResolverTest MinioObjectStorageSigningTest',
    'workflow opportunities revenue': 'ApprovalPolicyServiceTest ProjectApprovalInboxServiceTest UnifiedApprovalTest',
    'shell': 'ApiWebContractTest ApplicationArchitectureTest TestDatabaseIsolationTest PageResponseTest RegionAdcodeCatalogTest',
    'permission': 'ApiSecurityContractTest RolePermissionKeyTest SessionCookieSupportTest',
    'sorting': 'ListColumnConfigurationServiceTest ListSortingTest',
    'export': 'ExportColumnSelectorTest FilteredCsvExportTest',
    'import': '''
        ExcelHeaderMappingTest ExcelImportLimitsTest ExcelTemplateStylesTest ImportCellTest
        ImportTemplateConfigurationServiceTest ScopedImportTemplateTest''',
}
FRONTEND = {
    'admin capability': 'screenshot-upload',
    'opportunities': 'opportunities opportunity workbench-contract-alignment',
    'opportunities formal': 'benchmark-provinces',
    'workflow': 'workflow message-titles',
    'admin': 'admin agent-promotion-permissions account-import feedback operation-logs',
    'formal': 'formal formal-projects merge-governance',
    'cockpit': 'cockpit-scope cockpit-drill cockpit provinces chart-export map-fixture cockpit-negative-amounts',
    'import': 'import-templates import-header-mapping import-province',
    'sorting': 'list-columns list-column-catalog table-header-sort',
    'permission': 'permission-coverage session-destination-revoked',
    'revenue': 'revenue-precision revenue-source revenue-trend',
    'shell': '''shell ledger-drawer ledger-height ledger-state modal-cancel-boundary navigation
                overlay-guard shell-recovery shell-test-ids inline-async-select''',
    'capability': 'wangwu-metrics capability-ledger agent-review-decision device-delete',
}
LOCAL_ACTOR = {
    **{domain: golden for domain, (_, golden) in DOMAINS.items() if domain not in ("opportunities", "admin")},
    'opportunities': 'opportunities overlay-history',
    'admin': 'admin http-crypto import-templates account-import feedback operation-logs',
    'revenue capability': 'cockpit-year',
    'admin formal': 'admin-permissions-columns-product-filter',
    'shared': """
        antd-overlays batch-delete-and-topbar blocking-overlay cockpit-scope cockpit-polish compact-ledgers
        design-consistency system-ux export-fields import-preview-pagination ledger-dec09 ledger-details-and-anchored-filters
        ledger-filters-layout list-column-pagination management-ledger-views module-navigation
        pack1-antd-health pack2-antd-health shared-ledger-filters sorting-reminder-configuration""",
}
SESSION = {
    'admin': 'administration insecure-http-auth provinces account-import operation-logs',
    'shared': 'column-order session',
    'opportunities formal': 'import-wizard',
    **{domain: domain for domain in ('opportunities', 'formal', 'workflow', 'revenue', 'scheduling', 'capability')},
}

# Mixed files use title prefixes. The mode table supplies the default when present.
# A file without a default requires explicit ownership for every new case.
MIXED = {
    'opportunities': {'七张列表': 'shared', '五类导入深链接': 'shared'},
    'admin': {'十张表': 'shared', '较窄 PC 窗口': 'shared'},
    'benchmark-mappings': {'标杆分配': 'formal opportunities', '数字化产品映射': 'admin'},
    'import-limits': {'项目 Excel': 'opportunities', '计收导入': 'revenue', '2001和4200': 'scheduling',
                      '月度 Token': 'capability'},
    'module-dashboards': {'原排产': 'scheduling', '计收费用': 'revenue', '能力统计': 'capability'},
    'batch-delete-and-topbar': {'排产跨页': 'scheduling', '三个能力指标': 'capability',
                                '管理员勾选并删除': 'opportunities'},
    'ledger-dec09': {'设备父项': 'capability'},
    'ledger-details-and-anchored-filters': {'组织归属管理': 'revenue', '产品筛选': 'opportunities',
                                            '排产详情': 'scheduling', '详情切窗不重拉': 'scheduling'},
    'sorting-reminder-configuration': {'督办配置': 'admin workflow', '集团失败': 'workflow',
                                       '集团配置': 'workflow', '管理员五类': 'admin'},
    'capability': {'统一撤回智能体评审': 'capability workflow'},
    'revenue': {'统一撤回计收认定': 'revenue workflow'},
    'formal': {'正式项目按四大产品': 'formal revenue', '统一列表撤回正式项目': 'formal workflow'},
    'workflow': {'统一撤回商机申请': 'workflow opportunities', '未填完整项目': 'workflow opportunities',
                 '撤销与驳回': 'workflow opportunities',
                 '审批规则保存': 'workflow revenue opportunities'},
    'session/approval-self-review': {'真实会话动态授权': 'workflow opportunities',
                                     '真实接口人': 'workflow revenue'},
    SESSION_GOLDEN: {'两套登录入口': 'shared capability', '同源对象代理': 'shared capability',
                     '正式登录': 'admin', '管理员保存': 'admin', '快捷勾选': 'admin',
                     '管理员创建': 'admin', '在线排产': 'scheduling admin'},
}
SHARED_PATHS = (
    'frontend/src/shared/', 'frontend/src/app/', 'frontend/src/styles/', 'frontend/src/index.css',
    'frontend/src/main.tsx', 'frontend/e2e/support/', 'frontend/e2e/antd-helpers.ts',
    'frontend/playwright.config.', 'frontend/package', 'frontend/vite.config.',
    'src/main/java/com/pluto/ndi/shared/',
)

# The existing specs explicitly skip these three titles on matrix projects.
DESKTOP_ONLY = {
    ('batch-delete-and-topbar.spec.ts', '管理员可批量删除五个台账，非管理员与过期版本被拒绝'),
    ('batch-delete-and-topbar.spec.ts', '排产跨页只删除当前页勾选项且不拉取分页快照'),
    ('import-limits.spec.ts', '月度 Token 拒绝超限源行，分批导入2001行并允许2004条展开记录'),
}
