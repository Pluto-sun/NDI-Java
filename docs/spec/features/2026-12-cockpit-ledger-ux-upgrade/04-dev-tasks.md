# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- 对应需求目录：`docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/`
- 保持 `5c8d6cf` 定稿布局；同 Worktree 单写者，逐切片本地提交。
- 主测试接缝：业务 Service 公开方法；前端格式与构建；最终由独立 QA 验收。
- 全国聚合归属及排产 Scope 按 `01-prd` 负责人口径裁决执行。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 阻塞

## 3. 垂直切片清单

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-03` / `listGewuDeviceArchives`、`beginGewuDeviceArchiveUpload`、`completeGewuDeviceArchiveUpload`、`downloadGewuDeviceArchive`、`deleteGewuDeviceArchive` | 原归档库；已定稿入口 | 设备授权、旧部署授权拒绝、所有者范围保持 | `[v]` |
| `SLICE-02` | 无 | `AC-01`、`AC-02` / `listProjectsWithBenchmark`、`createProjectWithBenchmark`、`updateProjectBenchmark`、`getProjectWithBenchmark`、`getProjectStandardIndustries` | 项目主表/字典；项目表单及列表 | 默认值、导入导出、普通编辑、筛选 | `[v]` |
| `SLICE-03` | `SLICE-02` | `AC-04`、`AC-05`、`AC-07` / `getProjectNationalSummary`、`getRevenueNationalSummary`、`getProductionNationalSummary`、`getRevenueAnnualOverviewWithNationalProvinces`、`getSchedulingAnnualOverview` | 复用项目/计收/排产聚合；列表指标与省分图 | 全国聚合专用授权、明细隔离、补零、失败态 | `[v]` |
| `SLICE-04` | 前序切片 | `AC-06`、`AC-08`、`AC-09`、`AC-10`、`AC-11` | UI 定稿既有文件 | 源码核对与前端构建完成；交独立 QA 浏览器验收 | `[v]` |

## 4. 开发自测记录
- `SLICE-01`：`GewuArchiveServiceTest` 先红（设备查看被旧部署授权拒绝），修复后 3 项通过。
- `./mvnw -q test -Dtest=GewuArchiveServiceTest,ApplicationArchitectureTest` 通过。
- `SLICE-02`：项目 Query/Service/字典/导出/Excel 接缝与架构测试 45 项通过；前端 `format:check`、`build` 通过。V84 未执行真实数据库迁移，交 QA 验证。
- `SLICE-03`：全国统计与排产范围先红后绿；全国汇总、Excel 及架构定点 27 项通过；`node tests/cockpit-negative-amounts.test.mjs` 先复现负值被截断，修复后通过；前端 `format:check`、`build` 通过。
- 本任务不运行全量 IT 或完整浏览器 E2E；开发自测不替代独立 QA。

## 5. QA 交接与 AC 覆盖
- 本地提交：`36f8c99`（SLICE-01）、`fce61b6`（SLICE-02）、`928ae17`（SLICE-03）；SLICE-04 为本交接提交。
- `AC-01/02`：实体/请求/查询/普通编辑/导入导出/列配置与 UI 字段贯通；V84 保留旧字典行但停用，存量项目统一其他，历史快照不更新。九项代码 P01～P09，默认 P09。
- `AC-03`：前端定稿入口已在设备明细；后端五项归档操作均对齐设备权限，所有者和管理员约束保留。
- `AC-04/05/07`：三列表全国汇总独立授权；计收补 nationalProvinces；排产按 year 年度查询、保持 Scope，31 省补零并按计收降序；有映射归省，无映射仅入全国总额，保留负金额。
- `AC-06/08/09/10/11`：保留 UI 定稿的缩放滚动、深色滚动条、港澳台静默轮廓、业务浮窗、全宽与高级分析下线；仅源码核对，真实浏览器效果交 QA。
- 已执行后端命令：`./mvnw -q test -Dtest=GewuArchiveServiceTest,ApplicationArchitectureTest`；`./mvnw -q test -Dtest=ProjectQueryTest,ProjectServiceTest,ProjectContextServiceTest,ProjectExportFieldTest,ProjectCsvWriterTest,ProjectExportRowServiceTest,ProjectImportWorkbookWriterTest,ProjectExcelReaderTest,ApplicationArchitectureTest`；`./mvnw -q test -Dtest=RevenueNationalSummaryTest,SchedulingOverviewServiceTest,ProjectNationalSummaryTest,ProjectExcelReaderTest,ProjectImportWorkbookWriterTest,ApplicationArchitectureTest`；列目录补齐后再次定点 `ApplicationArchitectureTest`，均通过。
- 已执行前端命令：`cd frontend && npm run format:check && npm run build`；`node tests/cockpit-negative-amounts.test.mjs`，均通过。既有 Vite 大包体积提示为警告，不影响构建。
- 机械检查：`git diff --check` 通过；OpenAPI YAML 可解析、18 个 operationId 唯一；文档预算通过。
- 高危初筛：`HIGH_RISK=YES`，命中增量 schema、V84 DDL；另有归档权限键迁移及全国聚合授权例外，须负责人确认。
- 未自行 push、合入、清理 Worktree或生产部署；首轮独立 QA 结论见 `05-qa-report.md`，本轮两片返工已完成，待独立复验；开发侧仅运行本节列明定点 IT，未跑全量 IT 或完整浏览器 E2E。
- QA 优先验证：真实 MySQL 执行 V84 后九项字典、存量回填与快照保留；缺列/未映射/空白导入默认值及失败行修正；共创字段单独编辑与乐观锁；新列可配置、导出跟随筛选。
- QA 权限验证：只有列表查看权、没有驾驶舱权的非全国账号可见全国指标，明细/导出仍受限；排产驾驶舱仍按该账号 Scope；非省分金额不强归省；格物设备编辑用户可上传、部署编辑独享用户被拒绝。
- QA 浏览器验证：SESSION 模式及 1920/1280 桌面视口、31 省标签与排序、负值及零分母、浮窗深链接/关闭返回、地图静默区域、驾驶舱滚动；失败网络显示提示，不残留示例指标。
- 请协调者调 `ndi-qa` 独立验收；截图/trace 写主仓库 `.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/`，不入 Git。

## 6. QA 首轮返工（两片串行，保留 05 原始验收报告）
- 前端片：P1-1 五类导入改为路由背景+向导单一 Modal，关闭仍等待暂存，项目回退 `/projects`；P1-2 当前字典/标签、年度过滤、下线入口与经营总览轮询用例对齐，保留权限、并发、防迟到响应、视口、排序及提示覆盖；P2-2 参考图 02 使用全称，恢复通栏省名全称并限制长标签的文字宽度，其他样式不变。
- 前端证据：`node tests/import-route-modal.test.mjs`、`node tests/cockpit-negative-amounts.test.mjs` 均先红后绿；`format:check`、`build` 通过；Playwright 仅 `--list`，LOCAL_ACTOR 154 项/SESSION 25 项收集成功，未宣称浏览器通过。
- 后端片：P1-3 对 13 类 QA 失败记录逐类定位，当前创建/编辑/筛选夹具改用 P01（能源）与 P02（化工），Excel 使用有效行业名；手工历史 C25 快照保留。新增共创下拉导致 6→7、字段目录 23→24、默认导出 11→12 的断言同步，原私有性、金额、审批与审计断言不放宽。
- RevenueIT 使用真实省市替代无法上图的随机虚拟省名；严格断言 31 省补零、降序、省分合计 9/总额 10、未归省金额仅入总额，原地市/接口人 Scope 断言保留。P2-1 为缺必填查询参数统一补 400 处理；P2-2 接口返回完整省/市/自治区名，地图代码仍兼容简称。
- 后端先红：`ProductionOverviewControllerTest` 复现缺 year 为 500、`SchedulingOverviewServiceTest` 复现简称；修复后两者与 `RevenueNationalSummaryTest,ApiWebContractTest,ApplicationArchitectureTest` 共 20 项通过。曾并发编译产生瞬态 class 文件错误，已串行 `./mvnw -q clean test -Dtest=ProductionOverviewControllerTest,SchedulingOverviewServiceTest,RevenueNationalSummaryTest,ApiWebContractTest,ApplicationArchitectureTest` 重建并通过。
- 定点 IT：`./mvnw -q test '-Dtest=ProjectImportIT#downloadedDropdownTemplateUsesEnabledDictionariesAndImportsWithoutFormulaErrors+importsEmptyOrPartiallyFilledProgressWithoutCreatingEmptyRecords,ProjectApprovalIT#draftIsPrivateAndConsumedWhenProjectIsCreated+creationAttributesRoundTripAndValidateBothOwnerFieldNames+exportFieldsArePersistedOrderedValidatedAndEnrichedWithinScope+legacyTasksKeepDefaultFieldsAndInvalidTaskFieldsFailWithoutBlockingQueue,ProjectMonthlySnapshotIT#appliesApprovalsInDecisionMonthAndKeepsHistoricalIndustry,RevenueIT#schedulingOverviewUsesFeeMonthsEffectiveRecognitionAndIndependentScopes,ProjectImportWizardIT#persistsAdjacentStepsVersionsAndCompletesOnlyOnceWithSelectedRows'` 共 9 项通过；未跑全量 IT。
- 待 QA：重跑 13 类受影响 IT 与本节前端浏览器规格，确认五个导入关闭和来源页回退、年度 URL 会话恢复、轮询/撤权、全称标签在 1920/1680/1366/1280 下无重叠；179 项规格仅收集，不能写成执行通过。
- 返工证据：主仓 `.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/dev-rework-1/`（失败/通过日志、定点 XML、夹具分析及机械结果）；原 `05-qa-report.md` 和 QA 证据保持不变。
- 证据限制：主仓未发现 `ui-preview/`，现有 `refs/02-scheduling-cockpit-layout.jpg` 明确显示“广东省”等全称；Edge 未安装，未擅自安装；V84 覆盖风险保持待负责人确认。

## 7. P1-2 限定三项断言修复（2026-12-17）
- 基点 `3ef8e4f`，启动核实 31 修改 + 3 未跟踪；仅纳入三个目标规格中已审查的同任务浮窗/下线高级分析适配，其余原有 dirty 保留待协调者收口，不作为干净冻结交付。
- NETWORK：已选方案交流时仅一条图例，精确断言名称及选中态；全部阶段的四条图例和切换覆盖仍由 dashboard 规格保留。依据 `WorkbenchPage.tsx` 的 trendStages 与 AC-11。
- 地图：原节点仍存在；本地演示省无真实轮廓，排行点击不产生 activeShape。改为 fixture 北京市轮廓 hover，精确验证北京市读数，保留暂停下钻断言；不改生产地图或 Scope。
- 按钮：按 UI 定稿 `shell.css` 浮窗规则 32px 精确断言创建/保存按钮，保留颜色、边界及关闭覆盖，不改样式。
- 接缝：`workbench-contract-alignment.test.mjs` 使用真实 StageTrendChart SSR 验证单阶段/全部阶段 1/4 条图例，并检查 E2E 与冻结 CSS、地理 fixture 的一致性；三项先红后绿。含既有六个回归脚本共 9 项通过；format:check、build、diff-check 通过。
- 浏览器事件与布局尚未复验，源码一致性检查不能替代浏览器通过；完整 E2E、SESSION、矩阵与原报告未覆盖项交新独立 QA。05 原报告不改，V84/权限/金额口径/生产样式均未改。
- 证据：主仓 `.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/repair-final/short-slice-{red,green,format,build}.log`；原熔断报告保留。具体衔接及剩余 dirty 见同目录 `short-slice-handoff.md`。

## 8. 既有 dirty 审查收口（2026-12-17）
- 起点 e52fe49638e3fbdfd47f3dc8d8339e224a97c353；28 修改+3 未跟踪逐文件审查；既有适配提交 d607ac3（26 文件）。未新增逻辑修复或格式改动。
- 已纳入：浮窗关闭/来源列表与选择器适配，共创导出和筛选数量，设备归档入口，顶栏消息入口，真实省份评审账号夹具，撤权数据清除断言；AgentReviewPages 仅通过时显示必填金额的既有 TS 分支修正；support/modals 和两份既有定点脚本。未发现新增临时绝对路径、真实秘密或权限绕过；测试账号密码为本地 E2E 夹具。
- 保留五项 dirty 阻塞：import-limits.spec.ts 删除 skip 且改单批规模为分批；session/logout-resume.spec.ts 将原拒绝详情恢复首页场景替换为关闭后恢复列表；project-ui-layout.spec.ts 排除港澳台标签重叠检查且未实际验证静默轮廓；workbench.spec.ts 减少实时地图路径数量断言；revenue.spec.ts 更改必填字段及错误场景，归属本需求未明确。均未改动、未暂存，须负责人裁决，不能称干净冻结。
- 本次实际执行 frontend 内 node tests/{agent-review-decision,session-destination-revoked,import-route-modal,modal-cancel-boundary,workbench-access-revocation,workbench-contract-alignment,cockpit-negative-amounts}.test.mjs 七脚本全部退出 0（契约脚本含3子测试）；npm run format:check、npm run build、git diff --check、git diff --cached --check 均退出 0。SSR 有既有 SVG title children 提示，Vite 有 >500kB 警告，未修复。
- 未执行全量 IT、完整 E2E、SESSION 或浏览器矩阵；P1-2 与整体 QA 仍待独立真实浏览器复验，05 原始报告不变；V84、Scope、定稿样式与业务口径不变。未 push、合入、清理或部署。
- 五项 QA 衔接包与逐文件阻塞：主仓 .orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/repair-final/dirty-review-handoff.md；此提交为记录，候选代码 d607ac3 仍叠有上述五文件未审定 dirty。
