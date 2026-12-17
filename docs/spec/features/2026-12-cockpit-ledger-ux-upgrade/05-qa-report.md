# 测试验收报告（05-qa-report）

- **测试轮次**：第 6 轮独立终验（第 5 轮剩余 5 项收口后）；第 5 轮报告留档主仓库 `qa-artifacts/05-qa-report-round5.md`（round1~5 报告与证据均未覆盖）。
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `9de67500643e4592aedf0b6c0a05b7f52a6f9e2b`（旧冻结 `4f3fec56846610643263c62ff3e863ce15c9a1a8`；开始前 `git rev-parse HEAD` 一致、`git status --porcelain` 干净；本轮仅本地提交本报告，不 push）。
- **验收结论**：**【验收不通过】**（P0 无；P1 未清零：P1-2 测试脚本/夹具缺陷 3 项 + P1-布局 `/revenue` 空态 scroller <320px 且对应断言弱化；LOCAL 30 规格 87 项 84 过 3 败，Chrome+Firefox LOCAL 矩阵 12 项 10 过 2 败，SESSION 10 规格 15/15 与 SESSION 矩阵 6/6 全过；生产后端 `src/`、迁移 0 改动，未发现产品权限/金额/审批/审计新回归）。
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, SQL_KEYWORD:DDL变更`
- **本轮证据根目录**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round6/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 后端 `src/` 与迁移 0 改动；本轮 `./mvnw -q test` exit 0，52 类/142 用例 0F/0E/0S（`logs/mvn-test-r6.log`）；V84 sha256 未变；API 128/128 沿用 round4/5 证据。 |
| 端到端 E2E（PC desktop） | **FAIL** | LOCAL 87 项 84 过 3 败（`run-ZMC5aiXZ`）；SESSION 10 规格 15/15 过（`run-Vf9F59gM`）；Chrome+Firefox LOCAL 矩阵 12 项 10 过 2 败（`run-T2o1nrAp`）；SESSION 矩阵 `logout-resume` 6/6 过（`run-Fr1oXUPs`）；Edge 按负责人确认跳过。 |
| 视觉还原度/布局 | **FAIL（部分）** | `/revenue` 有数据 9 条时 323px≥320、面板 480px、分页零重叠、纵向滚动与滚轮通过（Chrome/Firefox×1440/1120×850）；空态 0 条时 `.ledger-table-scroll` 仅 187–189px<320（两浏览器两视口）；`/projects` 367px 通过；其余 5 张列表视口锁定通过。地图静态 3 轮廓属性/不激活/2 个非重叠轮廓读数不变与海南 4 环探针双浏览器通过，但验收 spec L108 被 strict mode 阻断。 |
| 交付合规（offline） | PASS | `format:check`、`build` exit 0（仅既有 Vite 包体警告）；离线零公网 CDN 扫描 `NO_REMOTE_URL_IN_HTML_CSS`/`NO_REMOTE_SCRIPT_OR_LINK`；7 个 node 脚本 9/9 通过（`logs/frontend-node-r6.log`、`logs/offline-scan-r6.log`）。 |

## 2. 冻结范围与 5 处修复逐项核对
- **范围核对**：`git diff --stat 4f3fec5..9de6750` 仅 8 文件（`04-dev-tasks.md`、`05-qa-report.md` + 4 份 E2E：production/project-list-viewport/project-ui-layout/support-modals + 生产前端 `RevenuePages.tsx`、`styles.css`）；`src/`、`db/migration` 0 行；V84 sha256 `9cf8a212116299d3eeaa0d1e85ef5e5f9e442e8baeeee52c4ec879d91ca92e65` 与 round3~5 一致；无新增/删除 skip/only/fixme。
- **(1) `support/modals.ts` closeOpenDialogs —— 未关闭**：`revenue:74/238`、SESSION `logout-resume`/`role-permissions` 恢复通过（round5 回归已修复）；但 `lifecycle:28` 仍在 `modals.ts:20` 失败：前两次关闭正常，第 3 次取得 `ElementHandle` 后 dialog 自动关闭/卸载，live locator `dialog[open] .modal-close-button` 等待 5s 超时（`failures-local/lifecycle-*`、trace `test.trace`；失败快照 `dialog[open]` 为 0）。
- **(2) `production.spec.ts` 名称检索 —— 部分修复，整项未关闭**：L64 检索修复生效（`POST /plans` 创建、检索响应、新建行可见、编辑/刷新/滚动/零值空值断言通过至 L116）；L117 删除步骤失败：测试账号 `77777777…`（GROUP_REVIEWER）无 `production:delete`，行内仅渲染「编辑」链接，删除按钮按 `admin={can('production:delete')}` 仅 SYSTEM_ADMIN 可见（`failures-local/production-*`、V80 权限表）。
- **(3) `project-ui-layout.spec.ts` 地图/静态轮廓 —— 部分修复，整项未关闭**：地图产品代码 0 改动；海南夹具 4 环断言 L86 在 desktop/Chrome/Firefox 均通过；`elementsFromPoint` 过滤生效（双浏览器 2 个非重叠静态轮廓读数不变）；但 L108 确定性失败：`locator('.dashboard-map').locator('svg')` strict mode 命中 2 个 SVG（主地图 + `.dashboard-map-islands` svg），desktop/Chrome/Firefox 均复现（`failures-local/project-ui-layout-*`、`failures-matrix/`）。另 `nonOverlappingStaticChecked` 由 `>=2` 放宽为 `>=1`，而探针双浏览器实测均为 2，属不必要覆盖弱化（P2）。
- **(4) `/revenue` 新规布局（`RevenuePages.tsx` + `styles.css`）—— 部分修复，未关闭**：`revenue-list-page` 类与 `:is(.project-list-page,.revenue-list-page)` 仅影响 `/revenue`（其余 5 张列表均保持视口锁定，`/projects` 回归通过）；有数据状态 1440/1120×850（Chrome/Firefox）表格面板 480px、scroller 323px≥320、分页在表格下方零重叠、浏览器级纵向滚动且下滑后分页/表体可见可操作、表体滚轮可滚、无横向溢出、KPI 6 卡/筛选/表格顺序与视觉无回退，`revenue.spec.ts` 在 LOCAL 30 中全过。但空态 0 条时 scroller `clientHeight` 仅 187–189px（Chrome 189、Firefox 187，两视口均 <320）；`project-list-viewport.spec.ts` 将空态阈值改为 120px 掩盖该差距（与 `/projects` 320px 不统一）。
- **(5) skip/only/fixme 与断言放宽审计**：无新增/删除 skip/only/fixme；无权限、审批、审计、金额断言整体放宽；发现局部弱化两处：`project-list-viewport.spec.ts` `/revenue` 空态 scroller 最低 120px（关联 P1-布局）、`project-ui-layout.spec.ts` 非重叠静态轮廓计数 `>=2`→`>=1`（P2，实测双浏览器均为 2）。

## 3. 实际执行命令、用例数、浏览器与环境
- 官方 helper（固定隔离端口 18080/15173/18081/13317/19000，当前 HEAD 构建 JAR sha256 `27b3ab98…`，Doctor PASS，JAR 与 round5 同哈希因后端源码未变）：
  - LOCAL 30 规格（复用 round5 精确命令）：`... run.sh lifecycle.spec.ts dashboard.spec.ts workbench-refresh.spec.ts revenue-cockpit.spec.ts scheduling-cockpit.spec.ts import-projects.spec.ts import-preview-pagination.spec.ts import-limits.spec.ts import-revenue-device-dec07.spec.ts blocking-overlay.spec.ts design-changes.spec.ts disabled-leader.spec.ts export-fields.spec.ts notifications.spec.ts project-filters.spec.ts project-list-summary.spec.ts recent-activities.spec.ts project-ui-layout.spec.ts project-list-viewport.spec.ts ledger-details-and-anchored-filters.spec.ts compact-ledgers.spec.ts module-navigation.spec.ts gewu-archives.spec.ts gewu-devices-agent-reviews.spec.ts role-permission-local-actor.spec.ts revenue.spec.ts production.spec.ts workbench.spec.ts design-consistency.spec.ts project-region-filters.spec.ts --project=desktop` → exit 1，87 项 84 过 3 败（`run-ZMC5aiXZ`：lifecycle:28、production:17、project-ui-layout:10）。
  - SESSION 10 规格：`NDI_E2E_AUTH_MODE=SESSION ... run.sh project-export-download.spec.ts logout-resume.spec.ts scheduling-cockpit.spec.ts revenue-cockpit.spec.ts approval-self-review.spec.ts inactivity-administration.spec.ts reviewer-provinces.spec.ts role-permissions.spec.ts role-permission-messages.spec.ts import-wizard.spec.ts --project=desktop` → exit 0，15/15 通过（`run-Vf9F59gM`）。
  - Chrome+Firefox LOCAL 矩阵：`NDI_E2E_BROWSER_MATRIX=1 ... run.sh attribution-workbench.spec.ts dashboard.spec.ts project-list-viewport.spec.ts project-ui-layout.spec.ts --project=chrome --project=firefox` → exit 1，12 项 10 过 2 败（`run-T2o1nrAp`，两浏览器均为 `project-ui-layout:10` L108；`[firefox] project-list-viewport:4` 通过）。
  - SESSION 矩阵：`NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 ... run.sh logout-resume.spec.ts --project=chrome --project=firefox` → exit 0，6/6 通过（`run-Fr1oXUPs`）。
- 独立探针（同隔离端口 SESSION 栈，同一 JAR、Flyway V84）：`run-probe-stack-r6.sh` + `qa-r6-layout-probe.cjs`（Chrome+Firefox）：空态 110 项 102 过 8 败（4 项 scroller<320 + 4 项空态分页跳转禁用，后者为 0 行预期行为不计缺陷）；有数据 92/92 过；截图 26 张、`layout-probe-empty.json`/`layout-probe-data.json`/`layout-probe-summary-r6.txt`。
- 浏览器：Chrome/Firefox 实跑；Edge 本机未安装按负责人确认跳过（不列缺陷）。环境 Node 22.24.0、Java 21；结束后 `compose.e2e.yml ps -a -q` 空、隔离端口无监听（`logs/cleanup-check-r6.txt`）。

## 4. 缺陷清单（P0/P1/P2）
- **P0**：无。
- **P1-2 [前端测试脚本/夹具缺陷，未关闭，阻断]**：
  - (a) `support/modals.ts:20` closeOpenDialogs 仍有卸载竞态，致 LOCAL `lifecycle:28` 失败（`run-ZMC5aiXZ`）。
  - (b) `production.spec.ts:117` 删除步骤使用无 `production:delete` 的 GROUP_REVIEWER 账号，期望的删除按钮仅 SYSTEM_ADMIN 渲染，致 LOCAL `production:17` 失败（检索修复本身有效）。
  - (c) `project-ui-layout.spec.ts:108` `.dashboard-map svg` strict mode 命中 2 个 SVG，desktop/Chrome/Firefox 确定性失败（L86 海南 4 环已通过）。
- **P1-布局 [/revenue 空态，未关闭]**：空态 0 条在 1440×850/1120×850（Chrome/Firefox）`.ledger-table-scroll` clientHeight 187–189px<320，未达到“与 /projects 统一”新规；`project-list-viewport.spec.ts` 空态阈值放宽至 120px 掩盖；有数据态 323px 与其余布局项通过。
- **P2-观察项/测试覆盖弱化**：`project-ui-layout.spec.ts` 非重叠静态轮廓计数断言 `>=2`→`>=1`，双浏览器实测均为 2（台湾/香港读数不变），属不必要弱化；澳门静态轮廓中心穿透命中广东交互 path（沿用负责人裁决产品不改，探针 STATIC_2 记录 `广东省994 万元`）。
- **P2-环境/未覆盖**：Edge 按负责人确认跳过；未重跑 `LIVE_MAP`（沿用 round4 真实边界 2/2）与全量 `./mvnw -q verify`（后端/迁移 0 改动，沿用 round2 259 IT）；未做生产部署、未 push/合入/清理 Worktree。

## 5. AC-01～11 与 P1-1/P1-3/P2-1/P2-2 回归
- **AC-01～AC-11 最新结论**：AC-01/02/03/04/05/06/07/08/10/11 产品/UI 维持 PASS（生产代码自 round2 仅本轮 `/revenue` 类与样式 2 处小改，其余沿用 round4/5 实跑证据；本轮 LOCAL revenue/scheduling/revenue-cockpit/project-\* 等实跑通过，AC-05/AC-07 由本轮实跑复验）；AC-09 产品/UI 经双浏览器独立探针通过（3 个 `.is-static` 属性/不激活/2 个非重叠轮廓读数不变、海南 4 环、34 标签无重叠、5 callout），但验收 spec 被 P1-2(c) L108 阻断，官方用例未通过。
- **P1-1/P1-3/P2-1/P2-2 回归**：P1-1（导入浮窗/暂存）与 P1-3、P2-1、P2-2 沿用 round4/5 等价证据（API 128/128、browser-main 135/135、probes 48/48、p2-2 26/26、p1-1 5/5、roles-fix）；本轮后端 `src/`、迁移 0 改动，`./mvnw -q test` 52 类/142 通过；`/revenue` KPI/筛选/表格视觉与交互由探针+`revenue.spec.ts` 复验无回归。

## 6. 机械门禁
- `bash scripts/check-high-risk.sh` → 原样单行见顶部，exit 0；`bash scripts/check-doc-budget.sh docs/spec/features/2026-12-cockpit-ledger-ux-upgrade` 通过；`git diff --check` 通过；`cd frontend && npm run format:check && npm run build` exit 0；离线零公网 CDN 扫描通过；7 个 node 测试脚本 9/9 通过；`./mvnw -q test` exit 0（`logs/mechanical-gates-part1-r6.log`、`logs/frontend-node-r6.log`、`logs/offline-scan-r6.log`、`logs/mvn-test-r6.log`）。

## 7. 高危迁移影响与回滚建议确认
- 本轮 `4f3fec5..9de6750`、前两轮 `d2fe276..c7e63d8` 与 `c7e63d8..4f3fec5` 的 `src/`、`db/migration` 均 0 行改动，V84 sha256 与 round3/4/5 一致；HIGH_RISK 命中为既有 `03-schema.sql`/V84 与 e2e/tests 路径含 `filter`/`session` 的正则误报，无新增生产权限或迁移风险。
- 沿用首轮/2 轮 V84 影响与回滚建议：V84 新增 `co_creation_benchmark NOT NULL DEFAULT FALSE`、停用旧 41 项并新增 P01～P09、存量 `industry_code` 归 P09、历史快照不回刷；权限键 `capability.gewu:edit`→`capability.gewu_devices:edit`、全国聚合例外与排产 Scope 保持。回滚建议：发布前全量逻辑备份；DB 优先恢复备份（或手工恢复旧字典 enabled/项目原 `industry_code`、DROP 新列并核对 Flyway history）；权限回退恢复 GewuArchiveService 权限键并撤销聚合例外；历史快照无需回滚。

## 8. 证据路径与未覆盖项（主仓库，不入 Git）
- 根目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round6/`（`logs/` 全部 helper/探针/门禁日志、`failures-local/`、`failures-matrix/`、`screenshots/` 26 张、`layout-probe-empty.json`、`layout-probe-data.json`、`layout-probe-summary-r6.txt`、`e2e-*-failures-r6.txt`、`migration-checks-r6.txt`、`scripts/`）；round5 报告留档 `../05-qa-report-round5.md`。
- 官方 helper 运行目录（`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/`）：`run-ZMC5aiXZ`、`run-Vf9F59gM`、`run-T2o1nrAp`、`run-Fr1oXUPs`。
- 未覆盖项：Edge（负责人确认跳过）；LIVE_MAP（沿用 round4 2/2）；全量 `./mvnw -q verify`（后端/迁移 0 改动，沿用 round2 259 IT）；未做生产部署、未 push/合入/清理 Worktree；未改动业务/前端/测试/样式/迁移源码（仅本地提交本报告）。
