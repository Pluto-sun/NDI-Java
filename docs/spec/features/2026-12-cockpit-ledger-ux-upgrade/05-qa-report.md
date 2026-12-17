# 测试验收报告（05-qa-report）

- **测试轮次**：第 3 轮（第 2 次返工/五文件限定收口后独立复验）；第 1/2 轮报告原样留档于主仓库 `qa-artifacts/05-qa-report-round1.md`、`qa-artifacts/05-qa-report-round2.md`。
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `d2fe27618762fddf7322be47a30088e1a84ce840`（旧冻结 `a69335a3ab6a6770c7ee9de67f50d49649d15bf3`；开始前 `git rev-parse HEAD` 一致、`git status --porcelain` 干净；本轮仅更新本报告并本地提交）。
- **验收结论**：**【验收不通过】**（P1-2 未清零：LOCAL 87 项 18 失败、SESSION 15 项 2 失败；另发现 P1 前端布局缺陷：`/projects` 1440×850 下项目表格高度 0；P1-1/P1-3/P2-1/P2-2 回归通过）。
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, SQL_KEYWORD:DDL变更`
- **本轮证据根目录**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round3/`（round1/round2 证据未覆盖）。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 复用 round2 API 套件 128/128 全过（`round3/api-results.json`）；fresh MySQL 13317 Flyway 84 迁移成功+`ddl-auto=validate` 启动（`migration-checks-r3.txt`、`logs/backend-custom.log`）。 |
| 端到端 E2E（PC desktop） | **FAIL** | 官方 helper 当前 HEAD JAR（sha256 `27b3ab98…`）：LOCAL 30 规格/87 项 69 过 18 败（`run-OT2HhzoI`）；SESSION 10 规格/15 项 13 过 2 败（`run-poYmPeuv`）；LIVE_MAP 真实边界 2/2 过（`run-wUC2dx7k`）；矩阵 Chrome/Firefox 过、Edge 缺失（`run-acVuakbN`、`run-C0n8VSP3`）。 |
| 视觉还原度/布局 | **FAIL** | 三项真浏览器断言全部通过（见第 4 节）；但 `/projects` 1440×850 下 `.ledger-table-scroll` 高度 0px、分页与表格区域重叠（`three-and-layout-probe.json`、`screenshots/r3-probe-project-list-1440x850.png`）。 |
| 交付合规（offline） | PASS | `format:check`/`build` exit 0；离线扫描 `frontend/dist` 无公网 CDN/远程字体/脚本（仅 `w3.org` 命名空间与 React/Router 错误文案字符串）；7 个 node 测试脚本全过（`mechanical-gates-r3.txt`、`logs/node-tests-and-format.log`）。 |

## 2. 冻结范围与五文件覆盖等价性核对
- `git diff --stat a69335a..d2fe276`：42 文件 +945/-327；`src/` diff **0 行**、`src/main/resources/db/migration/` diff **0 文件**；生产前端仅 4 文件（`3ef8e4f` Modal stopPropagation/useLiveQuery accessDenied/WorkbenchPage 403 清空；`d607ac3` AgentReviewPages 认定金额仅通过时显示必填）。未修改 V84/Scope/权限业务口径/金额/定稿布局/样式；未发现删除/跳过/放宽权限、审批、审计、金额断言；无越权生产逻辑改动证据。
- 五文件覆盖等价性：`import-limits` 4/4 通过（2001 单批确认 400 且零落库、2001/4200 分批完整落库、失败行筛选导出/防重入/任务清除、Token 超 2000 源行拒绝与 2004 展开保留）；`logout-resume` 3/3 通过（含 403/404 真实读取一次后回首页）；`project-ui-layout` 新增 34 标签/三静默 path 断言但 `shape.hover()` 因 `.is-static{pointer-events:none}` 被 Playwright 拦截于 line 55 失败（测试实现缺陷，产品静默行为正确）；`workbench` LIVE_MAP 2/2 通过（真实 FeatureCollection/34 省/31+3 path/环数/南海插图/MultiPolygon）；`revenue` 9 失败（见第 3 节）。

## 3. P1-2 复验结果与精确失败清单（阻断）
- **LOCAL 18 失败**（run-OT2HhzoI，exit 1，6.7m；完整明细 `round3/e2e-local-failures.txt`）：
  - `revenue.spec.ts` 9 项：`50/245/315` 月账期位于折叠「其他来源字段（选填）」未展开；`389` 合同编号标签按 reference.required 拼成（选填）与 UI 必填 `合同编号 *` 不一致；`147` `getByText('产品名称必填',{exact:true})` 不匹配含更多文本的单元格且遗留未完成导入任务，`591/661/751` 因恢复任务浮窗级联失败；`464` 手工新增表单无「网络化」选项却尝试选择；`625` `合同编号必填` 精确文本不匹配「来源字段合同编号必填；…」。
  - `lifecycle.spec.ts:28` `closeOpenDialogs` 的 `dialog.last()` 动态重解析：关闭审批详情返回项目详情浮窗后误判未关闭；`notifications.spec.ts:6` `showCounts` 在路由浮窗异步打开前检查无浮窗，随后顶栏点击被审批详情浮窗拦截。
  - `production.spec.ts:17` 仍找 `地市 *`，冻结表单为 `地市（选填）`；`import-revenue-device-dec07.spec.ts:11` `getByText('客户全称')` 同时命中底层列表与详情 `<dd>` 触发 strict mode；`ledger-details-and-anchored-filters.spec.ts:73` 未限定 `getByRole('table')`，命中 4 张阶段分布表致行数 17；`project-ui-layout.spec.ts:10` 静默轮廓 `pointer-events:none` 致 `hover()` 被 SVG 拦截；`scheduling-cockpit.spec.ts:162` 新建接口人夹具 loginName/displayName/email 不符「11 位手机号/姓名邮箱格式」返回 400 `IDENTITY_ACCOUNT_INVALID`。
  - `project-list-viewport.spec.ts:4` 关键几何实测：`/projects` 1440×850 `.ledger-table-scroll` clientHeight=0（panel 78px，pagination y=801 与表格区重叠），1440×1000 才 115px；属产品布局缺陷（第 6 节 P1-布局），非单纯测试断言。
- **SESSION 2 失败**（run-poYmPeuv，exit 1，1.1m；`round3/e2e-session-failures.txt`）：`session/import-wizard.spec.ts:6` 仅将 goto 改为 `/projects`，仍断言 `项目创建` 标题且未点「新建项目」打开浮窗；`session/role-permission-messages.spec.ts:37` `zeroCounts` 拦截响应缺少 `code:"OK"` 信封，前端 request 包装失败显示「消息与审批数量加载失败」。
- **第2轮失败已清零规格**：attribution-workbench、dashboard、workbench、workbench-refresh、recent-activities、export-fields、gewu-archives、gewu-devices-agent-reviews、import-projects（11 项）、import-preview-pagination、project-filters、module-navigation、design-changes、design-consistency、import-limits、logout-resume、reviewer-provinces、role-permissions、inactivity-administration；仍失败规格：revenue、lifecycle、notifications、production、import-revenue-device-dec07、ledger-details-and-anchored-filters、project-ui-layout、scheduling-cockpit（1/2）、project-list-viewport、session/import-wizard、session/role-permission-messages。

## 4. 三项真浏览器断言复验
- NETWORK 单阶段图例 PASS：方案交流快捷筛选+NETWORK 产品时仅 1 条图例且 `aria-pressed=true`；官方 attribution-workbench 通过；`screenshots/r3-three-network-legend.png`。
- 北京市 hover 读数 PASS：`strong=北京市`、`span=无数据或不在授权范围`；官方 dashboard 在 LOCAL 与 Chrome/Firefox 矩阵通过；`screenshots/r3-three-map-beijing-readout.png`。
- 32px 按钮 PASS：新建项目浮窗 创建项目/保存草稿 bounding height=32、computed min-height 32px；官方 design-consistency 通过；`screenshots/r3-three-modal-buttons-32px.png`。

## 5. 回归、后端与机械门禁
- **P1-1 回归 PASS**：browser-main 135/135（含 AC10 导入路由/单浮窗/关闭回退）、probes 48/48（含五类导入深链探针）、p1-1 暂存恢复 5/5、roles-fix 通过；官方 E2E import-projects 11 项/import-preview-pagination/import-limits 全过（`logs/browser-main-r3.log`、`logs/browser-probes-r3.log`、`logs/p1-1-pending-r3.log`）。
- **P1-3 回归 PASS**：后端 `src/` diff 0 → 未重跑全量 IT；第 2 轮 `./mvnw -q verify` 40 类/259 IT 全过结论继续有效；本轮 `./mvnw -q test` exit 0（52 类/142 用例 0F/0E/0S）；fresh MySQL Flyway 84 迁移+validate 通过。
- **P2-1 回归 PASS**：year 缺失/999/10000 → 400 `COMMON_INVALID_ARGUMENT`、`year=abc` → 400 `COMMON_TYPE_MISMATCH`，均 `application/problem+json` 字段一致；**P2-2 回归 PASS**：31 省全称、p2-2 套件 26/26（`logs/browser-p2-2-r3.log`）。
- **AC-01～AC-11 最新结论**：均 PASS（业务/UI 层；AC-09 本轮另有 LIVE_MAP 真实边界证据，AC-10 单浮窗/关闭回退/全宽通过；整体验收仍因第 3/6 节 P1 缺陷不通过）。
- **机械门禁**：`check-high-risk.sh`（见上）、`check-doc-budget.sh` 通过、`git diff --check` 通过、`cd frontend && npm run format:check && npm run build` 均 exit 0（仅旧 >500kB 警告）、离线零 CDN 扫描通过、7 个既有/新增 node 测试脚本全过（contract 脚本 3 子测试通过，SSR title 提示保留）。

## 6. 缺陷清单（P0/P1/P2）
- **P0**：无。
- **P1-2 [前端逻辑/测试同步缺陷，未关闭，阻断]**：19 项 E2E 失败/10 规格（LOCAL 17 项 + SESSION 2 项，逐条原因见第 3 节及 `e2e-local-failures.txt`、`e2e-session-failures.txt`）；均为冻结测试断言/夹具/辅助函数与当前 UI/契约不一致，非产品权限/金额/审批回归。
- **P1-布局 [前端布局缺陷，未关闭，阻断]**：`/projects` 在 1440×850 视口下 `.ledger-table-scroll` 高度 0px（面板 76px、分页 71px 与表格区重叠），项目清单表格体不可见且无法滚动；1440×1000 才恢复 115px。新增 KPI 卡+阶段分布+筛选区占满 `.ledger-list-page` 固定高度，表格面板被压至 78px 触发；证据 `three-and-layout-probe.json`、`screenshots/r3-probe-project-list-1440x850.png`、`run-OT2HhzoI` 失败用例 6 截图；既有 `project-list-viewport.spec.ts` 因此失败。
- **P2-观察项 [后端错误体一致性]**：同第 2 轮（非数字 year 为 `COMMON_TYPE_MISMATCH`，缺失/越界为 `COMMON_INVALID_ARGUMENT`，均 400 且 ProblemDetail 结构一致）。
- **P2-环境/未覆盖**：Edge 未安装（矩阵 Chrome/Firefox 通过、Edge 启动失败，未静默绕过）。

## 7. 实际执行命令、用例数、浏览器与环境
- **官方 helper**（固定隔离端口 18080/15173/18081/13317/19000，当前 HEAD 构建 JAR）：
  - LOCAL 受影响 30 规格：`.agents/skills/verify-ndi-java/helpers/run.sh <30 specs> --project=desktop` → exit 1（87 项：69 过/18 败，6.7m，run-OT2HhzoI）。
  - SESSION 受影响 10 规格：`NDI_E2E_AUTH_MODE=SESSION ... run.sh project-export-download.spec.ts logout-resume.spec.ts scheduling-cockpit.spec.ts revenue-cockpit.spec.ts approval-self-review.spec.ts inactivity-administration.spec.ts reviewer-provinces.spec.ts role-permissions.spec.ts role-permission-messages.spec.ts import-wizard.spec.ts --project=desktop` → exit 1（15 项：13 过/2 败，run-poYmPeuv）。
  - LIVE_MAP：`NDI_E2E_LIVE_MAP=1 ... run.sh workbench.spec.ts --project=desktop` → exit 0（2 项通过，run-wUC2dx7k，读取真实 `geo.datav.aliyun.com` 边界，非 fixture）。
  - 矩阵：`NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 ... logout-resume.spec.ts --grep 取消保持会话` → exit 1（chrome/firefox 通过、edge 缺失，run-acVuakbN）；`NDI_E2E_BROWSER_MATRIX=1 ... dashboard.spec.ts` → exit 1（chrome/firefox 通过、edge 缺失，run-C0n8VSP3）。
- 复用 round2 等价套件（隔离 SESSION 栈，当前 HEAD JAR）：API 128/128、browser-main 135/135、probes 48/48、p2-2 26/26、p1-1 5/5、roles-fix 通过、three-layout-probe 4/5（仅布局失败）。
- 其他：`./mvnw -q test` exit 0（52 类/142 用例）；`npm run format:check` exit 0、`npm run build` exit 0；7 node tests 全 exit 0；环境 Node 22.24.0、Java 21、Chrome/Firefox 可用、Edge 缺失、Docker MySQL/MinIO 已清理（`compose.e2e.yml ps -a -q` 空、18080/18081/15173 无监听）。

## 8. 高危迁移影响与回滚建议确认
- `a69335a..d2fe276` 核对：`src/` 0 行、migration 0 文件、V84 sha256 `9cf8a212116299d3eeaa0d1e85ef5e5f9e442e8baeeee52c4ec879d91ca92e65` 与第 2 轮一致；未改 V84/Scope/权限业务口径/金额/定稿布局。HIGH_RISK 新增仅 e2e/tests 文件名含 `filter`/`session` 的路径正则误报（ledger-details、project-filters、session/*.spec.ts、session-destination-revoked.test.mjs）及既有 DDL/schema，无新增生产权限或迁移风险。
- 沿用第 1/2 轮结论：V84 已加 `co_creation_benchmark BOOLEAN NOT NULL DEFAULT FALSE`、停用旧 41 行保留、新增 P01～P09、存量 `industry_code` 改 P09、历史快照不回刷；权限键 `capability.gewu:edit`→`capability.gewu_devices:edit`、三 `national-summary` 与计收 `nationalProvinces` 全国聚合例外、排产 cockpit 保留账号组织 Scope。回滚建议同首轮：发布前全量逻辑备份；DB 回滚优先恢复备份（或手工恢复旧字典 enabled、项目原 `industry_code`、DROP 新列并核对 Flyway history）；权限回退恢复 GewuArchiveService 权限键并撤销聚合例外；历史快照无需回滚。

## 9. 证据路径指针与未覆盖项（主仓库，不入 Git）
- 根目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round3/`
- 文件：`e2e-local-failures.txt`、`e2e-session-failures.txt`、`api-results.json`、`browser-results.json`、`browser-probes-results.json`、`browser-roles-fix.json`、`p2-2-results.json`、`p2-2-layout.json`、`p1-1-pending-results.json`、`three-and-layout-probe.json`、`screenshots/`（含 `r3-three-*.png`、`r3-probe-project-list-*.png` 等）、`logs/`、`scripts/`、`migration-checks-r3.txt`、`mechanical-gates-r3.txt`、`verify-ndi-java/README.md`。
- 官方 helper 运行目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-OT2HhzoI`、`run-poYmPeuv`、`run-wUC2dx7k`、`run-acVuakbN`、`run-C0n8VSP3`；第 2 轮报告留档 `qa-artifacts/05-qa-report-round2.md`。
- 未覆盖项：Edge 浏览器（环境未安装）；未重跑全量 `./mvnw -q verify`（后端 `src/` diff 0，沿用第 2 轮 259 IT 结论）；未做生产部署、未 push/合入/清理 Worktree；未修改任何业务/测试/样式/迁移源码（仅本地提交本报告）。
