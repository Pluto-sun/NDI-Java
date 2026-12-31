# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-system-ux-export/`
- **最高层测试接缝（理想 1 个）**：`PC 台账筛选 → 导出 → 解析下载文件并与授权数据逐列比对`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-06、AC-08，§4 全部 operationId | 后端整包，业务表只读，复用 project_export_task、project_export_download、system_audit_event | 格式兼容、列序与范围、异步生命周期 | [ ] |
| `SLICE-02` | SLICE-01 本地提交 | AC-01 至 AC-08，§4 同一契约 | 前端整包，含 frontend/e2e 静态改造与 scripts/test_registry.py 登记 | §5 纯测、构建、规格核对，浏览器交独立 QA | [ ] |

单 Worktree 单写者串行。跳过 UI 阶段。表数按 PRD 与 ListColumnCatalog，忽略 system-map 旧计数。标杆无导入导出，格物部署清单保持退役。

## 4. SLICE-01 接口与测试定位

源码根 src/main/java/com/pluto/ndi，以下均引用 02-openapi.yaml。沿用已有路由与授权，无增量 DDL。

| operationId | 源码与约束 | 既有测试及门禁域 |
| --- | --- | --- |
| exportFormalProjects | formal/controller/FormalController 撤除固定 produces，FormalService、FormalExport 共享选列行映射，保留 products 多选，补成功审计 | FormalExportTest、FormalProjectIT / formal |
| exportRevenue、exportProduction | RevenueController、ProductionPlanController 的 exportRows 与各 Mapper.Filter，保留费用账期和原金额单位 | RevenueIT / revenue、ProductionPlanIT / scheduling |
| exportGewuDevices、exportGewuDevicesLegacyCsv | GewuDeviceLedgerController 两址共用 EXPORT_SPEC 和 exportRows，消除旧直写全列旁路。旧 /export 无选列保留 FIELDS 顺序并裁隐，更新时间按需选，不含附件 | CapabilityIT / capability |
| exportWangwu、exportLiveAgents、exportDevelopmentAgents、exportAgentReviews | IntelligenceController 三子类按 kind 分表，AgentReviewController 保留 view，核对多选与各自列目录 | CapabilityIT / capability |
| submitProjectExport、submitOpportunityExport、getProjectExport、downloadProjectExport | projects/controller/ProjectExportController、ProjectExportRequest，service/ProjectExportService、ProjectExportSummary、ProjectExportWorker、ProjectExportDownload | ProjectExportServiceTest、ProjectExportFieldTest、OpportunityIT.SearchAndExport / opportunities |

- shared/excel 下抽取格式解析与有序表头、行投影，复用 FilteredCsvExport、TabularWorkbook 和域专用映射。保留 CSV 转义、公式防护、编码与 Excel 文本编号。同步按原分页遍历，验证空表、跨 100 行与筛选外哨兵。
- ExportColumnSelector.select 移除默认列全隐藏时回退全列的分支。ExportColumnSelectorTest、FilteredCsvExportTest 覆盖别名、默认、全隐藏、非法格式、两格式内容与审计次数，归 shared/export 影响项。
- 商机新任务在 filter_json 原平铺对象附加保留键 _exportFormat，读取时先提取并移除再反序列化 ProjectQuery.resumeExport。仅缺键按旧 CSV，未知值拒绝，损坏任务隔离失败。selected_fields 缺失沿用默认，保留多省及附加地市快照。
- ExportWork 携带格式，沿用 ProjectExportRowService 与 ProjectCsvWriter 的字段取值。生成前和入存储前复查 Scope 与隐藏列，失效转 FAILED。下载再次校验归属、权限、Scope 与隐藏列，禁发过期文件。
- documents/service/ExportFileDirectory、MinioObjectStorage 与 util/ObjectStorageKeys 按任务格式统一读写键及媒体类型，保留旧 CSV 方法兼容。覆盖旧待领、旧已完成、新双格式、撤权、跨人、超限、缺对象、下载审计及失败不串档。
- 五域逐址断言缺省与显式两格式、400/403、仅查看权、混合角色限域、响应头与文件实读。纯逻辑先补 JUnit，IT 追加现有域分组，登记变动同步注册表。

## 5. SLICE-02 源码与验收映射

源码根 frontend/src。静态扫描 frontend/e2e 旧文案、选择器、下载扩展名、遮罩与请求次数断言，保留等价业务覆盖。

| AC | 源码落点 | 纯测与浏览器断言 / 门禁域 |
| --- | --- | --- |
| AC-01 | shared/ui/OverlayShell、DetailDrawerShell、FormModalShell 接通调用方 dirty/submitting 与 useDirtyFormGuard，保留 ImportWizardModal 例外 | overlay-guard、modal-cancel-boundary，查看、保存后、脏态、提交中及显式取消确认，核对返回历史 / shared、shell |
| AC-02 | shared/list-columns/PersonalizedTable、useTableColumnPreferences、ColumnSettingsPopover 共享宽度逻辑。独立 BenchmarksPage 主表与 FormalProjectsPage 分别核对，ApprovalsPage、NotificationsPage、AccountsPage、FeedbackPage 等直用 Table 同接，无列设置者补复位入口 | list-columns、table-header-sort、session/column-order、benchmark-mappings。10 表及管理列表验证最小宽、拖动不排序、固定列、按账号和页面隔离、重置、坏缓存与子表排除 / sorting、admin、workflow |
| AC-03、AC-04 | shared/api/refreshPolicy.ts、useLiveQuery、LedgerViewTools、useNotificationCounts，清点 BackupsPage 独立监听与标杆加载。区分路由、查询和写成功失效，保留 ImportReview 结果查询与 useProjectExport 活跃任务轮询 | 模拟时钟跨 61 秒、切窗零重拉，进入、换路由、重载、增改删审批与已读更新，检查重复订阅和卸载 / shell、workflow、admin |
| AC-05 | 四站内驾驶舱调用方显式选用统一策略，WorkbenchPage 多请求同轮刷新，CockpitShell 手动入口与文案，排除外部格物 | cockpit、cockpit-polish，模拟 30 分钟前后请求增量、手动刷新与离页释放 / cockpit |
| AC-06 | shared/ui/ColumnExportModal、CsvExportButton、formal-projects/api 与 FormalProjectsPage、GewuDevicesPage 合并双按钮走 exportGewuDevices。projects/hooks/useProjectExport 和 API、shared/projects/types 按任务摘要下载，隔离旧请求 | export-fields.spec.ts 扩至九表各两格式，重开默认 Excel、可见列与恢复、拖序、隐藏、筛选、权限、错误恢复、真实内容及文件名 / export |
| AC-07 | app/AppHeader、FeedbackBox、TopbarMessageCenter、useNotificationCounts | feedback.spec.ts 与顶栏旅程覆盖图标尺寸、文字、角标、两权四组合及路由更新 / workflow、admin、shell |
| AC-08 | 沿用旧 ID，新增控件小写短横线，资源本地化，沿用统一客户端 | shell-test-ids、离线资源扫描、规格与注册表逐例核对 / shared、all |

## 6. 验证交接

- 开发先用 bash scripts/verify-gate.sh all --list 核对登记。后端按授权通过 scripts/test-compact.sh 定点纯测及域 IT，前端执行纯测、npm run format:check 和 npm run build。静态 E2E 改造不计浏览器通过。
- 独立 QA 在冻结点执行 bash scripts/verify-gate.sh all --e2e，按项目矩阵覆盖 LOCAL_ACTOR 与 SESSION、1440×850、三浏览器 desktop。按域记录执行数与缺口，证据外置，缺项、跳过或失败阻断。
