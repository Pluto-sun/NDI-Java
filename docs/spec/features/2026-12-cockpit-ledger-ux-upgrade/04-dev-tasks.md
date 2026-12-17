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


## 9. 五文件限定收口（2026-12-17，独立 QA 待复验）
- 授权：负责人 item:23 e225；限定五份 E2E 与本记录，不改生产代码、V84、Scope、金额或定稿布局；本地提交，不 push/合入/部署。承接 HEAD `8a55024797bad1c5983bda3e851767031d5e420c` 的五项 dirty，未 reset/checkout/stash。
- 既有规则证据：`baseline/system-map.md` 排产/计收/公共导入入口；`git show main:src/main/java/com/pluto/ndi/shared/excel/ExcelImportLimits.java` 与 `RevenueFields.java` 均与当前逐字相同，`git diff main...HEAD -- <两路径>` 为空。总账及本需求 01/01b/02 无相反约定；这是既有规则，非本需求新增/负责人重新确认。
- 边界细分：排产 `shared/imports/TabularImportEngine.java:confirm` 限制选中行数最多 2000，上传/预检可超过；`capabilities/MonthlyTokenWorkbook.java` 限源行数 2000，允许 2004 条月度展开记录。计收 `revenue/util/RevenueFields.java` 四必填为费用账期/省份名称/产品名称/三化分类，数字化/智能化合同号条件必填。
- Red 证据为改前静态覆盖审计：拒绝详情恢复首页断言已被替换；港澳台 shape locator 未使用且标签排除三地；实时地图 path 数量断言缺失。旧单批确认大于 2000 与六必填断言由 main 既有校验直接证明失配；本切片未运行旧浏览器测试，不能称浏览器失败复现。

| 文件 | 原覆盖与最小等价映射 |
| :--- | :--- |
| `import-limits.spec.ts` | 保留 multipart 字节边界、关闭/恢复及无导入权；2001 条通过预检后整批确认 400 且零落库；2001/4200 总量多批全量落库；预检/确认处理中禁重入；失败行筛选/导出、通过行选择、成功/失败数量及任务清除；Token 2001 源行拒绝、分批完整导入与 2004 展开保留。未新增 skip，既有 Token desktop 去重 skip 保留。 |
| `session/logout-resume.spec.ts` | 保留取消退出、筛选恢复、换账号首页与关闭详情恢复列表；新增真实退出后的同账号快照详情夹具，403/404 都断言实际详情读取一次、首页内容、无详情浮窗，覆盖原恢复首页场景。 |
| `project-ui-layout.spec.ts` | 恢复全部 34 标签无重叠检查；三静默轮廓实际 path 非空、无 button/title、hover/click 不激活且读数不变；保留南海插图、海南单主环、99.4%轨道、长文本和详情布局。 |
| `workbench.spec.ts` | 高级分析下线按定稿适配；保留键盘缩放/平移/复位、筛选和动态跳转；LIVE_MAP 验证真实 FeatureCollection、34 省级轮廓、31 普通+3 静默 path、非空几何及南海插图与无错误占位，保留 MultiPolygon 检查。 |
| `revenue.spec.ts` | 浮窗及选填标签按既有行为适配；四必填分别验证 UI required/API 400，数字化/智能化无合同号拒绝、网络化无合同号和其他选填值接受；导入仍验证缺产品名称失败、修正、重复条款和仅导一次，不以空条款金额作为错误夹具。 |

- 实际验证：`node --test tests/session-destination-revoked.test.mjs tests/workbench-contract-alignment.test.mjs` 4 项通过；`npm run format:check`、`npm run build`、`git diff --check` 均退出 0。保留既有 SSR title 提示及 Vite 包体积警告。
- 规格收集：`NDI_E2E_ENABLED=1 npx playwright test --list` 指定四份非 SESSION 文件共 20 项；`NDI_E2E_AUTH_MODE=SESSION` 指定 logout-resume 共 3 项。仅收集，未跑完整浏览器 E2E/矩阵/全量 IT；新增浏览器断言与 SESSION 快照夹具待独立 QA 实跑，P1-2/整体 QA 仍未通过，HIGH_RISK 门禁保留。
- 独立 QA 五项包、精确冻结 SHA、原 QA 脚本路径见主仓 `.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/repair-final/five-file-handoff.md`；原 `05-qa-report.md` 不改写，不替代独立 QA 结论。

## 10. P1-布局短修复（2026-12-17，待 QA 复验）
- 缺陷背景：`05-qa-report.md` 第 6 节 `P1-布局`——`/projects` 在 1440×850 视口下 KPI 卡+阶段分布+筛选区占满 `.ledger-list-page` 固定视口高度，导致 `.ledger-table-scroll` 被压至 `clientHeight=0px` 且分页栏重叠。
- 布局变更（按负责人裁决，仅作用于 `/projects`，其余 6 张列表保持原视口锁定）：
  - `frontend/src/styles.css`：为 `.ledger-list-page.project-list-page` 设为 `height: auto; min-height: calc(100dvh - var(--ledger-list-top, 90px) - 12px)`，并为 `.ledger-list-page.project-list-page > .panel:has(.personalized-table)` 设定 `min-height: 480px`（含表头 40px 与分页栏 71px 后，表格区 `.ledger-table-scroll` 保底约 367px，处于 320px～400px 区间且不与分页栏重叠）；矮视口（如 1440×850 / 1120×850）超出视口高度时由浏览器级纵向滚动条下滑查看，高视口或收起指标卡时仍贴合视口填充；顶部 KPI 卡、阶段分布与筛选区顺序及视觉样式不变。
  - `frontend/src/shared/ui/LedgerListPage.tsx`：测量 `--ledger-list-top` 时叠加 `window.scrollY`，防止页面纵向滚动后触发重测导致偏移量失真（其余 6 张列表 `scrollY=0` 行为不变）。
- E2E 同步：`frontend/e2e/project-list-viewport.spec.ts` 仅更新 `/projects` 滚动方式断言（校验表格区高度与 `clientHeight >= 320px`、分页栏位于表格区下方无重叠、矮视口出现浏览器级纵向滚动且下滑后分页可见并支持表体滚轮滚动），其余 6 张列表原视口断言未弱化；未修改其余 19 项 E2E 文件、后端、权限、口径或迁移。
- 轻量自测：`cd frontend && npm run format:check && npm run build` 退出 0，`node --test tests/*.test.mjs` 9/9 通过，`NDI_E2E_ENABLED=1 npx playwright test --list e2e/project-list-viewport.spec.ts --project=desktop` 收集 1 项通过，`bash scripts/check-doc-budget.sh docs/spec/features/2026-12-cockpit-ledger-ux-upgrade` 与 `git diff --check` 通过；未跑全量 E2E 或 `*IT`，请 QA 在 1440×850 / 1120×850 复验 `/projects` 与 `project-list-viewport.spec.ts`。

## 11. 第 5 轮 QA 剩余 5 项收口（2026-12-17，待 QA 复验）
- `support/modals.ts`：`closeOpenDialogs` 取消按 URL 提前返回，改为点击前持有顶层 `dialog[open]` 的 `ElementHandle` 并等待非 `aria-busy` 后点击关闭，轮询该具体元素变为 `!el.isConnected || !el.hasAttribute('open')`（同容器复用的路由浮窗则校验 `aria-label`/标题变化）并最终断言 `dialog[open]` 为 0。
- `production.spec.ts`：新建 `2026-10` 排产并关闭弹窗后，先按唯一项目名筛选查询定位再校验新建行，避免被前序 `2099-11` 批量导入记录挤出首页；后续编辑、刷新、滚动、删除与零值/空值断言保持不变。
- `project-ui-layout.spec.ts`：保持地图产品代码不变；海南轮廓断言对齐夹具北纬 18° 以北的 4 个陆地轮廓块（仍排除其余 129 个远海离岛）；静态轮廓点击前改用 `document.elementsFromPoint` 配合取整中心坐标跳过穿透命中交互省分的轮廓，保留 3 个 `.is-static` 属性与不激活断言及非重叠静态轮廓（台湾）点击读数不变断言。
- `/revenue` 窄矮视口空态折叠修复：`RevenuePages.tsx` 为 `<LedgerListPage>` 增加 `revenue-list-page`，`styles.css` 按负责人统一规则将 `.project-list-page` 的 `height: auto; min-height: calc(100dvh - ...)` 与面板 `min-height: 480px` 同步扩展至 `.revenue-list-page`；`project-list-viewport.spec.ts` 同步 `/revenue` 最小高度、防重叠与浏览器级纵向滚动校验（其余 5 张列表视口锁定断言不变）。
- 轻量自测：`cd frontend && npm run format:check && npm run build`、`node --test tests/*.test.mjs`、受影响 spec `playwright --list`、`check-doc-budget.sh` 与 `git diff --check` 全过；未跑全量 E2E 或 `*IT`，待独立 QA 复验。
