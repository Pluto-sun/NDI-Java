# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-import-templates-province-select/`
- **最高层测试接缝（理想 1 个）**：`PC 下载 → 原表填数上传 → 映射 → 预检 → 修正重检`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-05 · inspectProject / previewProject / uploadProject / saveProject / previewToken / failedToken / confirmToken | 原任务表，shared/imports/importWizard.ts、ImportFieldMapping | 新旧列键往返与续传，月度列绑定 | [ ] |
| `SLICE-02` | `SLICE-01` | AC-06 · saveProject / saveHistory / saveProduction / saveRevenue / saveGewu / saveDevice / saveWangwu / saveLive / saveDevelopment / saveReview | 原任务表，沿用映射页 | POI 数值和文本同结果，非法值逐行失败 | [ ] |
| `SLICE-03` | `SLICE-02` | AC-01、02、04 · referenceProject / referenceProduction / referenceRevenue / referenceGewu / referenceDevice / referenceWangwu / referenceLive / referenceDevelopment / referenceReview | organization_province、organization_city，八页 API | 宽查看窄导入、撤权、跨省与跨市 | [ ] |
| `SLICE-04` | `SLICE-03` | AC-01、02 · 沿用 03 的 referenceProject 等查询及既有行修正 | shared/imports/ImportRowDialog.tsx、shared/ui/Select.tsx、八页配置 | 首次打开、改省、清搜索、仅归一即提交 | [ ] |
| `SLICE-05` | `SLICE-04` | AC-03～06 · templateProject / templateHistory / uploadHistory | project_industry_reference，项目与历史向导 | 两模板回读，行业及共创标杆，历史闭月 | [ ] |
| `SLICE-06` | `SLICE-05` | AC-03～06 · templateProduction / templateRevenue / uploadProduction / uploadRevenue | 原组织表，排产及计收向导 | 省市公式、三化、组织联动与审签日期 | [ ] |
| `SLICE-07` | `SLICE-06` | AC-03～06 · templateGewu / templateDevice / templateWangwu / templateLive / templateDevelopment / templateReview / uploadGewu / uploadDevice / uploadWangwu / uploadLive / uploadDevelopment / uploadReview | 原组织表，能力域四页 | 六模板逐列回读，角色差异及 Token | [ ] |
| `SLICE-08` | `SLICE-07` | AC-01～07 · 回归以上操作 | frontend/e2e，原任务表 | 同步断言、开发收口，独立 QA 验收 | [ ] |

## 4. 实施锚点与最低成本验证

同一工作树按表串行，每片先写失败样例再修复。无 DDL，跳过视觉阶段，保留分组、样式与普通导出。

### 01～02 先让读端兼容
- `shared/excel/ExcelWorkbook.headers/read`、`ProjectExcelReader`、`MonthlyTokenWorkbook.isMonthlyColumn/read` 与前端 `sourceTitle/suggestMapping/allowedMappingSource` 用同组向量。先识别列号尾缀，再去前导星和末尾完整要求注释。保留万、万元、集成等本体括号。比较用逻辑名，提交用 inspection 原键，保留旧别名优先级、重名消歧和禁止复用。
- 用 `ProjectExcelReaderTest`、`MonthlyTokenWorkbookTest` 加旧映射恢复、同月重复拒绝、截图相邻列、公式拒绝。Token 走独立上传，无单独模板 GET。
- 在共享读取器及项目专用读取器按字段类型解析，沿各域 Import 的预检、修正重检复用。POI 内存表参数化覆盖 PRD B.4 全部文本、日期样式及 General 数值序列，按工作簿 1900/1904 制，六位年月优先，严格校验闰日和非法月，避免非法年月落入序列分支。
- AC-06 月字段取年月（含 IntelligenceKind.MONTHS），仅拟招标月份由 ProjectPlanningFields.parseBidMonth 落库为首日。日字段仅收完整合法日期，拒绝纯年月（含数字 202605），保留原日。审签日期保留时间输入与 -- 空值。编号读原数值转普通十进制，文本保留原精度，条款编号沿原规则。百分比按样式转换一次，覆盖 50% 与 50。说明提示超长编号或前导零用单引号输入，Excel 已截精度无法恢复。

### 03～04 组织候选与修正
- 现有 reference-data 增加可选导入用途，调用方隔离缓存，加载失败禁用修正，禁止回退 App.tsx 的查看全集。历史沿用管理员参考。模板和修正复用后端同一裁剪逻辑，按实时授予导入权的角色范围并集过滤，保留省级无地市、地市级及附加地市边界。
- `ProjectContextService:72–94` 仍返回全量集合，按 importReferenceData 的可读 ID 同时裁剪省市。`RevenueService:86–100` 的 filterProvinces 未裁剪 provinces/cities，按 importAccess 和来源规则裁剪。保留具体组织、数科固定组织、集成组织合法选项，排除其参与省分别名匹配。
- `ProductionPlanService:77` 改用独立导入分支接 ProductionAccessService.importScope。格物部署、设备、IntelligenceController、AgentReviewController 复用模板的 import 查询。Mock 服务定点验证缺省查询不变、导入越界无候选、撤权拒绝。
- 八个入口（frontend/src/features 下）按字段显式配置，避免误匹配人员字段。
  - projects/ImportProjectsPage（省分、协作省份）、admin/HistoricalSnapshotsPage（月末归属省分）、production/ProductionPages（省分）、revenue/RevenuePages（省份名称、对应省分（集成））。
  - capabilities/GewuDeployments（省份）、GewuDevicesPage（所属省分）、IntelligencePages（三路省分）、AgentReviewPages（省分）。
- `ImportRowDialog:32,67` 仅初始化编辑副本，精确优先，按 PRD A.1 长后缀优先剥离后非空唯一等值才回填，不能用包含匹配代填。项目主省、历史、排产、格物两页按标准省 ID 查市，初始化保留原市供重检，主动换省清旧市，协作省不影响主市。对原 sourceCellsJson 差量提交并带 revisionNo。
- `Select.show` 仅对未匹配值预置关键词，原值仅回显，禁止混入可选目录。过滤不裁掉底层列表，清空只清搜索并恢复全量授权项。测试吉、错字、同别名多项、越权、空值、关闭重开和键盘选中。

### 05～07 写端逐域落地
- 从现有字段规则生成要求、条件及示例，统一列宽自适应与换行。ExcelDropdowns 按逻辑名定位。每片用 POI 重开真实生成字节，断言逐列标题、默认和预设行 General、校验区域、隐藏源值、级联公式、填写说明与上传全映射，保留旧版夹具。
- 05 从 ProjectImportWorkbookWriterTest 扩展，模板专用表头勿污染失败导出，说明补是否共创标杆。HistoricalSnapshotImport:88 下载限定 enabled=TRUE，对照 V84 九项，区分 :131 历史解析，不回刷存量。
- 06 ProductionPlanController:98 经服务按范围构建 ExcelDropdowns.dependent，RevenueExcel:60–96 补 Revenue.CATEGORIES，保留状态、省份及固定组织条件列表，删除强制文本说明。
- 07 核对 GewuDeploymentController、GewuDeviceLedgerService、IntelligenceController、AgentReviewTemplate 的各域选项和说明，取消文本锁列，保留评审申请与管理员两套列、开发进度及 Token 量单位。

### 08 开发与验收分开
- 开发各片用 `./mvnw -q -Dtest=具体测试类 test`，新增覆盖十模板的普通参数化 Test（含模拟参考数据和禁用项），收口 `./mvnw -q test`、frontend 下 `npm run format:check && npm run build`。
- 同步 import-projects.spec.ts:164–193 无效省分用真实下拉筛选替代直接 selectOption，新增简称不手改即提交、清空重选和地市断言。更新 import-revenue-device-dec07、gewu-devices-agent-reviews、session/import-wizard、import-limits、monthly-token-failure-export 规格，保留旧表头及权限负例。
- 独立 QA 运行 `NDI_E2E_BROWSER_MATRIX=1 ./scripts/run-project-e2e.sh`，Chrome / Firefox / Edge desktop 含 1440×850，覆盖十套新旧表上传预检、八页修正、旧任务恢复、Token、滚动及 SESSION 宽查看窄导入和撤权。截图与 trace 留主仓 .orca-artifacts/2026-12-import-templates-province-select/，不入库。
