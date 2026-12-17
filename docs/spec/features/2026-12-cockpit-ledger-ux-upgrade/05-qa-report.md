# 测试验收报告（05-qa-report）

- **测试轮次**：第 4 轮（P1-布局短修复 + P1-2 剩余 19 项 E2E 校准后独立复验）；第 3 轮报告留档于主仓库 `qa-artifacts/05-qa-report-round3.md`（round1/2/3 报告与证据未覆盖）。
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `c7e63d886f83a7dff39a85967948bc4440187821`（旧冻结 `d2fe27618762fddf7322be47a30088e1a84ce840`；开始前 `git rev-parse HEAD` 一致、`git status --porcelain` 干净；本轮仅本地提交本报告，不 push）。
- **验收结论**：**【验收不通过】**（P1-布局已关闭；P1-2 仍未清零：LOCAL 30 规格 87 项 6 失败、SESSION 10 规格 15 项 1 失败、Firefox 矩阵 `project-list-viewport` 稳定复现 1 失败，均复跑复现；无 P0；P1-1/P1-3/P2-1/P2-2 回归通过）。
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, SQL_KEYWORD:DDL变更`
- **本轮证据根目录**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round4/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | round2 等价 API 套件 128/128（`round4/api-results.json`）；fresh MySQL 13317 Flyway V84 成功+`ddl-auto=validate` 启动（`logs/migration-flyway-r4.log`、`logs/backend-custom.log`）。 |
| 端到端 E2E（PC desktop） | **FAIL** | LOCAL 30 规格 87 项 81 过 6 败（`run-BBlPyAxF`），复跑 21 项 15 过 6 败同因（`run-k6HRY4d7`）；SESSION 10 规格 15 项 14 过 1 败（`run-FmdimIlR`），复跑复现（`run-X1OUP8jj`）；LIVE_MAP 2/2 过（`run-P4A449gk`）。 |
| 视觉还原度/布局 | **PASS** | P1-布局关闭：官方 `project-list-viewport` desktop 通过、Chrome 矩阵通过；探针 27/27：1440×850 / 1120×850 / 1440×1000 面板 480px、表体 367px、分页零重叠、矮视口纵向滚动下滑可见可操作且表体滚轮可滚、1440×1000 仍填充视口；KPI4+阶段4+筛选12 顺序与视觉无回退（`layout-probe.json`、`layout-geometry.json`、`screenshots/r4-layout-*.png`）。 |
| 交付合规（offline） | PASS | `format:check`/`build` exit 0；离线扫描 `frontend/dist` 无公网 CDN/远程字体/脚本；7 个 node 测试脚本全过（9/9 子测试）（`logs/offline-scan-r4.log`、`logs/node-tests-r4.log`）。 |

## 2. 冻结范围核对（d2fe276..c7e63d8）
- `git diff --stat d2fe276..c7e63d8`：15 文件；`src/` **0 行**、`db/migration/` **0 文件**；生产前端仅 `LedgerListPage.tsx`（`--ledger-list-top` 叠加 `window.scrollY`）与 `styles.css`（`/projects` `.project-list-page` `height:auto/min-height` + 表格 panel `min-height:480px`）；V84 sha256 `9cf8a212116299d3eeaa0d1e85ef5e5f9e442e8baeeee52c4ec879d91ca92e65` 未变。
- `ce29061` 仅作用于 `/projects`（`.project-list-page` 仅 ProjectsPage 使用）；其余 6 张列表不套用新规则，`project-list-viewport` 原断言的筛选 y、分页在视口、`scrollHeight<=innerHeight+2` 保留在 else 分支；探针与 desktop/Chrome 实跑通过。
- `bd2887f`/`c7e63d8` 仅改 11 个 E2E 规格/`support/modals.ts`，未改生产代码；无新增/删除 skip/only/fixme；26 行被替换断言均被等价或更严格断言替代（dialog/table/row/cell 作用域、新增重复/分类枚举/负金额逐项断言），权限/审批/审计/金额/覆盖断言未整体放宽；但多处校准不完整，构成本轮 P1-2 失败（第 3 节）。

## 3. P1-2 复验结果与精确失败清单（未清零，阻断）
- **LOCAL 30 规格 87 项：81 过 / 6 失败**（`run-BBlPyAxF`，5.4m，exit 1；复跑 `run-k6HRY4d7` 同 6 项同因；明细 `e2e-local-failures.txt`、`e2e-local-failures-confirm.txt`）：
  - `lifecycle.spec.ts:28` 与 `revenue.spec.ts:73`（2 项）：`support/modals.ts` 的 `closeOpenDialogs` 逐次要求 `dialog[open]` 数量递减；关闭路由浮窗用 `navigate(-1)` 返回上一路由（`/projects/{id}`、`/revenue/new`）并重新打开浮窗，计数保持 1 致 5s 超时（测试辅助语义缺陷，产品「关闭返回打开前页面」行为正常）。
  - `production.spec.ts:17`（1 项）：line 33 `getByLabel('客户名称',{exact:true})` strict mode 命中底层列表 `<th aria-label="客户名称">` 与表单输入 2 元素；需限定弹窗作用域（测试定位缺陷）。
  - `project-ui-layout.spec.ts:10`（1 项）：line 62 点击澳门静态轮廓区域后读数变为 `广东省994 万元`；探针证实 3 个静态轮廓属性正确（`aria-hidden=true`、无 `role`/`title`、`pointer-events:none`），台湾/香港中心点击读数不变，但简化边界夹具中澳门轮廓区域落在广东交互 path 内，点击穿透选中广东（`map-static-probe.json`；3/3 属性 PASS，澳门穿透 FAIL）。属测试坐标/夹具重叠 + 穿透行为；是否调整产品交互请负责人裁决（观察项）。
  - `revenue.spec.ts:171`（1 项）：line 228 期望 `INTERFACE_REVIEWER`（5555…）读取 `/api/v1/revenue/entries/imports/task` 返回 403，实际 200；V80 既有默认授权给 INTERFACE_REVIEWER `revenue:create`、`revenue:import`（与 `main` 逐字相同、本轮未改），且前端 223/224 断言在页面仍「正在加载…」时通过；测试前提与既有角色权限规则不一致（测试/夹具失配，非本轮权限回归）。
  - `revenue.spec.ts:701`（1 项）：line 778 等待 `月度排产与计收趋势`/`g[tabindex]` 超时；该卡片已按 AC-05 由排产驾驶舱新结构替换（`frontend/src` 已无此文案，URL `from/to` 已改为 `year`），负金额趋势等价覆盖在 `revenue-cockpit.spec.ts:250` 通过；测试断言未随定稿更新（测试失配）。
- **SESSION 10 规格 15 项：14 过 / 1 失败**（`run-FmdimIlR`，1.2m，exit 1；复跑 `run-X1OUP8jj` 同因；`e2e-session-failures.txt`）：
  - `session/import-wizard.spec.ts:7`：预检 1 行失败「行业名称未匹配有效代码」，夹具仍用已停用旧行业 `石油、煤炭及其他燃料加工业`，按钮为「确认导入 0 行并结束任务」；产品按 AC-02 正确拒绝旧行业（API `AC02_IMPORT_OLD_INDUSTRY_REJECTED` 通过），夹具未同步新 9 项（测试夹具失配）。
- **浏览器矩阵（按负责人确认仅 Chrome+Firefox，Edge 未安装跳过、不列缺陷）**：LOCAL Chrome 全部通过（attribution-workbench/dashboard/project-list-viewport），Firefox attribution-workbench/dashboard 通过、`project-list-viewport` 2/2 次稳定失败（`run-wKMeCQKa`、`run-xVGn8Xr3`）：`chooseActor` 后未等待账号切换完成即 `page.goto`，Firefox 停留选择账号页致表格不可见（测试竞态，非布局/产品缺陷）；SESSION Chrome+Firefox `logout-resume` 6/6 通过（`run-42E3BDCV`）。
- **三项与五文件**：NETWORK 单阶段 1 条图例选中、北京市 hover 读数、浮窗按钮 32px 三项真浏览器探针全过（`screenshots/r4-three-*.png`）；`import-limits`、`project-ui-layout`、`revenue` 在 LOCAL 30 规格中实际执行（project-ui-layout/revenue 各有 1 项上述失败），`logout-resume` SESSION 3 项全过、`workbench` LIVE_MAP 2 项全过（真实边界）。

## 4. 回归、后端与机械门禁
- **P1-1/P1-3/P2-1/P2-2/AC 回归**：API 128/128、browser-main 135/135、probes 48/48、p2-2 26/26、p1-1 暂存恢复 5/5、roles-fix 通过（`round4/*-results.json`、`round4/logs/`）；后端 `src/` diff 0 → 沿用第 2 轮 `./mvnw -q verify` 40 类/259 IT 全过结论；本轮 `./mvnw -q test` exit 0（52 类/142 用例 0F/0E/0S）；fresh MySQL Flyway V84 成功+validate 通过。
- **AC-01～AC-11 最新结论**：产品/UI 层均 PASS（AC-02 旧行业拒绝、AC-05 新排产驾驶舱、AC-07 全国指标/Scope、AC-09 静态轮廓属性与 LIVE_MAP、AC-10 单浮窗/关闭回退、AC-11 下线高级分析实跑通过）；AC-09 附带澳门轮廓区域点击穿透选中广东的观察项（第 3 节），整体验收仍因 P1-2 不通过。
- **机械门禁**：`bash scripts/check-high-risk.sh`（见上）、`bash scripts/check-doc-budget.sh docs/spec/features/2026-12-cockpit-ledger-ux-upgrade` 通过、`git diff --check` 通过、`cd frontend && npm run format:check && npm run build` exit 0、离线零 CDN 扫描通过、7 个 node 测试脚本 exit 0（含契约脚本 3 子测试，保留既有 SSR title 提示与 Vite 包体警告）；`mvn test` 见上。

## 5. 缺陷清单（P0/P1/P2）
- **P0**：无。
- **P1-布局 [已关闭]**：`/projects` 1440×850 / 1120×850 / 1440×1000 表体 367px、分页零重叠、纵向滚动与滚轮可用，官方规格与探针通过。
- **P1-2 [前端测试同步/夹具缺陷，未关闭，阻断]**：共 7 项 E2E 失败（LOCAL 6 + SESSION 1）+ Firefox 矩阵 `project-list-viewport` 竞态复现 1 项；逐项根因见第 3 节及 `e2e-local-failures.txt`、`e2e-session-failures.txt`；均为冻结测试断言/夹具/辅助函数与当前 UI/契约/既有规则不一致，未发现由此引起的产品权限/金额/审批回归。
- **P2-观察项 [地图静态轮廓穿透]**：简化边界夹具下澳门静态轮廓区域点击穿透命中下层广东交互 path（静态轮廓自身属性正确、不激活）；请负责人确认是否需产品侧拦截或仅修测试夹具。
- **P2-环境/未覆盖**：Edge 按负责人确认跳过（未安装，不列缺陷）；未重跑全量 `./mvnw -q verify`（后端 `src/` 与迁移 diff 0，沿用第 2 轮 259 IT）；未做生产部署/未 push/未合入/未清理 Worktree。

## 6. 实际执行命令、用例数、浏览器与环境
- 官方 helper（固定隔离端口 18080/15173/18081/13317/19000，当前 HEAD 构建 JAR sha256 `27b3ab98…`）：
  - LOCAL 30 规格：`.agents/skills/verify-ndi-java/helpers/run.sh lifecycle dashboard workbench-refresh revenue-cockpit scheduling-cockpit import-projects import-preview-pagination import-limits import-revenue-device-dec07 blocking-overlay design-changes disabled-leader export-fields notifications project-filters project-list-summary recent-activities project-ui-layout project-list-viewport ledger-details-and-anchored-filters compact-ledgers module-navigation gewu-archives gewu-devices-agent-reviews role-permission-local-actor revenue production workbench design-consistency project-region-filters --project=desktop` → exit 1（87 项 81 过 6 败，`run-BBlPyAxF`）；复跑 `lifecycle production project-ui-layout revenue` → exit 1（21 项 15 过 6 败，`run-k6HRY4d7`）。
  - SESSION 10 规格：`NDI_E2E_AUTH_MODE=SESSION ... project-export-download logout-resume scheduling-cockpit revenue-cockpit approval-self-review inactivity-administration reviewer-provinces role-permissions role-permission-messages import-wizard --project=desktop` → exit 1（15 项 14 过 1 败，`run-FmdimIlR`）；复跑 `import-wizard` → exit 1（`run-X1OUP8jj`）。
  - 矩阵：`NDI_E2E_BROWSER_MATRIX=1 ... attribution-workbench dashboard project-list-viewport --project=chrome --project=firefox` → exit 1（6 项 5 过 1 败，`run-wKMeCQKa`）；Firefox 单复跑 `project-list-viewport` → exit 1（`run-xVGn8Xr3`）；`NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 ... logout-resume --project=chrome --project=firefox` → exit 0（6/6，`run-42E3BDCV`）；`NDI_E2E_LIVE_MAP=1 ... workbench --project=desktop` → exit 0（2/2，`run-P4A449gk`）。
- 复用套件（隔离 SESSION 栈当前 HEAD JAR）：API 128/128、browser-main 135/135、probes 48/48、p2-2 26/26、p1-1 5/5、roles-fix、three-layout-probe 27/27、map-static-probe 5/6（澳门穿透）；环境 Node 22.24.0、Java 21、Chrome/Firefox 可用、Edge 缺失；`compose.e2e.yml ps -a -q` 空、18080/18081/15173 无监听（`logs/docker-cleanup-check.txt`）。

## 7. 高危迁移影响与回滚建议确认
- `d2fe276..c7e63d8`：`src/` 0 行、migration 0 文件、V84 sha256 与第 3 轮一致；未改 V84/Scope/权限业务口径/金额/定稿布局。HIGH_RISK 命中为既有 schema/V84 与 e2e/tests 文件名含 `filter`/`session` 的路径正则误报，无新增生产权限或迁移风险。
- 沿用第 1/2 轮结论：V84 新增 `co_creation_benchmark NOT NULL DEFAULT FALSE`、停用旧 41 项保留并新增 P01～P09、存量 `industry_code` 改 P09、历史快照不回刷；权限键 `capability.gewu:edit`→`capability.gewu_devices:edit`、全国聚合例外与排产 Scope 保持。回滚建议：发布前全量逻辑备份；DB 优先恢复备份（或手工恢复旧字典 enabled/项目原 industry_code、DROP 新列并核对 Flyway history）；权限回退恢复 GewuArchiveService 权限键并撤销聚合例外；历史快照无需回滚。

## 8. 证据路径指针与未覆盖项（主仓库，不入 Git）
- 根目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round4/`
- 文件：`e2e-local-failures.txt`、`e2e-local-failures-confirm.txt`、`e2e-session-failures.txt`、`e2e-session-failures-confirm.txt`、`api-results.json`、`browser-results.json`、`browser-probes-results.json`、`browser-roles-fix.json`、`p2-2-results.json`、`p2-2-layout.json`、`p1-1-pending-results.json`、`layout-probe.json`、`layout-geometry.json`、`map-static-probe.json`、`migration-checks-r4.txt`、`mechanical-gates-r4.txt`、`screenshots/`（`r4-layout-*.png`、`r4-three-*.png` 等）、`logs/`、`scripts/`、`verify-ndi-java/README.md`。
- 官方 helper 运行目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/` 下 `run-BBlPyAxF`、`run-k6HRY4d7`、`run-FmdimIlR`、`run-X1OUP8jj`、`run-wKMeCQKa`、`run-xVGn8Xr3`、`run-42E3BDCV`、`run-P4A449gk`；第 3 轮报告留档 `qa-artifacts/05-qa-report-round3.md`。
- 未覆盖项：Edge（负责人确认跳过）；未重跑全量 IT（后端/迁移 0 改动，沿用第 2 轮 259 IT）；未做生产部署、未 push/合入/清理 Worktree；未改业务/前端/测试/样式/迁移源码（仅本地提交本报告）。
