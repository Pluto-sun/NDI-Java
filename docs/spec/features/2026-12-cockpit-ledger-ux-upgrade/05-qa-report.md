# 测试验收报告（05-qa-report）

- **测试轮次**：第 5 轮终验（7 处纯测试脚本收口后独立复验）；第 4 轮报告留档于主仓库 `qa-artifacts/05-qa-report-round4.md`（round1~4 报告与证据均未覆盖）。
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `4f3fec56846610643263c62ff3e863ce15c9a1a8`（旧冻结 `c7e63d886f83a7dff39a85967948bc4440187821`；开始前 `git rev-parse HEAD` 一致、`git status --porcelain` 干净；本轮仅本地提交本报告，不 push）。
- **验收结论**：**【验收不通过】**（P0 无；P1-布局仍关闭；**P1-2 未清零**：LOCAL 30 规格 87 项 82 过 5 败、SESSION 10 规格 15 项 13 过 2 败、Chrome+Firefox 矩阵 12 项 9 过 3 败（Firefox `project-list-viewport` 仍失败）、SESSION 矩阵 6 项 5 过 1 败；本轮 `closeOpenDialogs` 改动还使 round4 通过的 SESSION `logout-resume:49`、`role-permissions:41` 回归失败；生产代码 0 改动，未发现产品权限/金额/审批/审计新回归）。
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, SQL_KEYWORD:DDL变更`
- **本轮证据根目录**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round5/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 沿用 round4 API 等价套件 128/128 与 fresh MySQL Flyway V84+`ddl-auto=validate`（后端 `src/`、迁移 0 改动）；本轮 `./mvnw -q test` exit 0，52 类/142 用例 0F/0E/0S（`logs/mvn-test-r5.log`）。 |
| 端到端 E2E（PC desktop） | **FAIL** | LOCAL 30 规格 87 项 82 过 5 败（`run-8L6SDOGx`）；SESSION 10 规格 15 项 13 过 2 败（`run-XLsCyYFN`，复跑复现 `run-isN4zEKv`）；Chrome+Firefox LOCAL 矩阵 12 项 9 过 3 败（`run-kgYPVnlU`）；SESSION 矩阵 `logout-resume` 6 项 5 过 1 败（`run-CynQfagl`）；Edge 按负责人确认跳过。 |
| 视觉还原度/布局 | **FAIL（部分）** | `/projects` P1-布局保持关闭（desktop LOCAL 与 Chrome 均通过）；Firefox `project-list-viewport:4` 在 1120×850 `/revenue` 空态（0 条）`.ledger-table-scroll` 不可见于 L88 失败；round4 三视口/27 项 layout-probe 证据沿用。 |
| 交付合规（offline） | PASS | `format:check`、`build` exit 0；离线扫描 `NO_REMOTE_URL_IN_HTML_CSS`/`NO_REMOTE_SCRIPT_OR_LINK`；7 个 node 测试脚本全过（9/9 子测试）（`logs/format-check-r5.log`、`logs/build-r5.log`、`logs/offline-scan-r5.log`、`logs/node-tests-r5.log`）。 |

## 2. 冻结范围与 7 处修复逐项核对
- **范围核对**：`git diff --stat c7e63d8..4f3fec5` 仅 7 文件（`05-qa-report.md` + 6 份 E2E：production/project-list-viewport/project-ui-layout/revenue/session-import-wizard/support-modals）；`src/`、`frontend/src/`、样式、地图、`db/migration` **0 行**；V84 sha256 `9cf8a212116299d3eeaa0d1e85ef5e5f9e442e8baeeee52c4ec879d91ca92e65` 未变；无新增/删除 skip/only/fixme；未发现权限/审批/审计/金额/覆盖断言整体放宽（static 轮廓按负责人裁决限定至不重叠轮廓已记录）。
- **(1) `support/modals.ts` closeOpenDialogs —— 未关闭（且引入回归）**：poll 在 URL 变化即返回、未等待 dialog 卸载/新 dialog 稳定，下一轮读取过期 `dialog[open]` 致 modals.ts:17/18 超时；LOCAL `lifecycle:28`、`revenue:74`、`revenue:238` 及 SESSION `logout-resume:49`、`role-permissions:41` 失败；trace 见 `run-v7ZVyBu6`（3 次成功关闭后第 4 次点击已卸载按钮）。
- **(2) `production.spec.ts:17` —— 部分修复**：弹窗作用域已消除 strict mode（越过原 L33）；新失败在 L64 新行不可见：trace 显示 `POST /api/v1/production/plans` 201 已创建，但列表回到无筛选 `GET /plans?size=20` 且按排产月份降序，前序 `import-limits` 写入 4200+2001 条 2099-11 记录，2026-10 新行不在首页（测试未按名称/月份检索）。
- **(3) `project-ui-layout.spec.ts:10` —— 静态部分通过，整项未关闭**：按负责人裁决产品不改，3 静态轮廓属性（aria-hidden/无 role 与 title/pointer-events:none）与台湾/香港读数不变在 desktop/Chrome 通过（spec 已越过 L47-83、`nonOverlappingStaticChecked>=2`）；但 L86 失败：海南 `d` 含 4 个 `M`（期望 1），fixture 海南 4 个 lat≥18 onshore 多边形被 5c8d6cf `chinaMapBoundaries` 保留（旧 `mapShapes(geojson,true)` 仅取最大环），desktop/Chrome/Firefox 均失败；Firefox 另在 L80 静态点击后读数变为 `广东省994 万元`。
- **(4) `revenue.spec.ts:171`（现 172）—— 已关闭**：按 main V80 对齐，页面加载完成后校验 CITY_REPORTER/`4444` 与 PROVINCE_REPORTER/`3333` 无导入入口且 `/imports/task` 返回 403。
- **(5) `revenue.spec.ts:701`（现 708）—— 已关闭**：同步 AC-05 `year=2097` 排产驾驶舱口径（6 指标、累计计收 `-74.07 万元`/`-0.01`、兑现率 `-74.1%`），保留负金额冲减与旧「月度排产与计收趋势」不存在断言。
- **(6) `session/import-wizard.spec.ts:7` —— 已关闭**：旧行业替换为 V84 P07「装备」，SESSION 实跑通过。
- **(7) `project-list-viewport` / `revenue.switchActor` 等待账号切换 —— 部分修复**：chooseActor 竞态消除；revenue `switchActor` 其余失败转为 (1)；desktop LOCAL 与 Chrome 的 `project-list-viewport` 通过，但 Firefox 矩阵 L88 仍失败（0 条空态 scroller 不可见），Firefox 探针要求未满足。

## 3. P1-2 失败精确清单（本轮实跑）
- **LOCAL（`run-8L6SDOGx`，87 项：82 过 5 败，exit 1；超集误跑 `run-v7ZVyBu6` 99 项同见这 5 项 + 5 个非 30 规格旧文件）**：
  - `lifecycle.spec.ts:28`：`support/modals.ts:18` 点击已卸载 `.modal-close-button` 超时（测试辅助竞态）。
  - `production.spec.ts:17`：L64 新行不在首页（POST 201 成功；列表无筛选按排产月份降序，被前序 2099-11 批量数据挤出第一页）。
  - `project-ui-layout.spec.ts:10`：L86 海南 `d` 4 个 M 期望 1（fixture/mapGeometry 口径；静态属性与台湾/香港读数不变已通过）。
  - `revenue.spec.ts:74`、`revenue.spec.ts:238`：`support/modals.ts:18/17` 关闭路由浮窗竞态（同 (1)）。
- **SESSION（`run-XLsCyYFN`，15 项：13 过 2 败，exit 1；复跑 `run-isN4zEKv` 5 项 3 过 2 败同因）**：`session/logout-resume.spec.ts:49`、`session/role-permissions.spec.ts:41` 均因 `support/modals.ts:17/18` 关闭浮窗竞态；二者 round4 均通过，属本轮辅助函数改动回归（产品关闭返回行为正常）。`session/import-wizard.spec.ts:7` 通过。
- **Chrome+Firefox LOCAL 矩阵（`run-kgYPVnlU`，12 项：9 过 3 败，exit 1）**：`[chrome] project-ui-layout:10`（L86）；`[firefox] project-list-viewport:4`（L88，1120×850 `/revenue` 0 条空态 `.ledger-table-scroll` 不可见）；`[firefox] project-ui-layout:10`（L80 静态点击后读数变为 `广东省994 万元`）。attribution-workbench/dashboard 双浏览器通过。
- **SESSION 矩阵（`run-CynQfagl`，6 项：5 过 1 败，exit 1）**：`[chrome] logout-resume:49` 失败（`modals.ts:17` 竞态）；Firefox 3/3 通过（同一竞态跨浏览器间歇）。

## 4. 回归、后端与机械门禁
- **P1-1/P1-3/P2-1/P2-2/AC 回归**：生产代码（前端/后端/样式/地图/迁移）自 round2 起 0 改动，沿用 round4 等价证据：API 128/128、browser-main 135/135、probes 48/48、p2-2 26/26、p1-1 5/5、roles-fix、layout-probe 27/27、map-static-probe 5/6（3/3 静态属性 PASS、台湾/香港读数不变、澳门穿透为观察项）；round2 全量 `./mvnw -q verify` 40 类/259 IT 沿用；本轮实跑 `./mvnw -q test` 52 类/142 用例通过。
- **AC-01～AC-11 最新结论**：产品/UI 层维持 PASS（AC-01/02/03/04/06/07/08/10/11 沿用 round4 实跑证据；AC-05 由本轮 `revenue:708` 与 `scheduling-cockpit` 实跑复验通过）；AC-09 静态属性与台湾/香港读数在 desktop/Chrome 通过，但验收 spec 因 L86 海南环数与 Firefox L80 点击读数失败而未通过，待 P1-2 关闭后复核。
- **机械门禁**：`bash scripts/check-high-risk.sh`（见上，exit 0）、`bash scripts/check-doc-budget.sh docs/spec/features/2026-12-cockpit-ledger-ux-upgrade` 通过、`git diff --check` 通过、`format:check`/`build` exit 0（保留既有 Vite >500kB 警告）、离线零公网 CDN 扫描通过、7 个 node 脚本 9/9 通过、`mvn test` 通过（`mechanical-gates-r5.txt`）。

## 5. 缺陷清单（P0/P1/P2）
- **P0**：无。
- **P1-布局 [已关闭]**：`/projects` 1440×850/1120×850 表体与分页在 desktop LOCAL 与 Chrome 实跑通过（round4 探针证据沿用）。
- **P1-2 [前端测试脚本/辅助函数缺陷，未关闭，阻断]**：5 项子缺陷——(a) `support/modals.ts` closeOpenDialogs 路由浮窗关闭竞态（影响 LOCAL lifecycle:28、revenue:74、revenue:238，SESSION logout-resume:49、role-permissions:41 回归，SESSION 矩阵 chrome logout-resume:49）；(b) `production.spec.ts:17` L64 新行检索/排序夹具缺陷；(c) `project-ui-layout.spec.ts:86` 海南环数断言与定稿地图几何（4 onshore 环）不一致，需负责人裁决改测试或地图几何；(d) Firefox `project-list-viewport:88` 1120×850 `/revenue` 空态 scroller 不可见；(e) Firefox `project-ui-layout:80` 静态轮廓命中判定与点击读数不一致。均为测试/夹具/浏览器差异，未见产品功能回归。
- **P2-观察项 [地图静态轮廓穿透]**：简化边界夹具下澳门静态轮廓中心点击命中下层广东交互 path（round4 `map-static-probe.json` STATIC_2）；负责人裁决保持产品不改，测试仅对非重叠轮廓校验读数（>=2）；Firefox 下仍触发 L80（见 P1-2e）。
- **P2-环境/未覆盖**：Edge 按负责人确认跳过（未安装，不列缺陷）；未重跑 `LIVE_MAP`（可选，沿用 round4 `run-P4A449gk` 2/2 真实边界）与全量 `./mvnw -q verify`（后端/迁移 0 改动，沿用 round2 259 IT）；未做生产部署、未 push/合入/清理 Worktree。

## 6. 实际执行命令、用例数、浏览器与环境
- 官方 helper（固定隔离端口 18080/15173/18081/13317/19000，当前 HEAD 构建 JAR sha256 `27b3ab98…`，Doctor PASS）：
  - LOCAL 30 规格：`... run.sh lifecycle.spec.ts dashboard.spec.ts workbench-refresh.spec.ts revenue-cockpit.spec.ts scheduling-cockpit.spec.ts import-projects.spec.ts import-preview-pagination.spec.ts import-limits.spec.ts import-revenue-device-dec07.spec.ts blocking-overlay.spec.ts design-changes.spec.ts disabled-leader.spec.ts export-fields.spec.ts notifications.spec.ts project-filters.spec.ts project-list-summary.spec.ts recent-activities.spec.ts project-ui-layout.spec.ts project-list-viewport.spec.ts ledger-details-and-anchored-filters.spec.ts compact-ledgers.spec.ts module-navigation.spec.ts gewu-archives.spec.ts gewu-devices-agent-reviews.spec.ts role-permission-local-actor.spec.ts revenue.spec.ts production.spec.ts workbench.spec.ts design-consistency.spec.ts project-region-filters.spec.ts --project=desktop` → exit 1（87 项 82 过 5 败，`run-8L6SDOGx`）。
  - SESSION 10 规格：`NDI_E2E_AUTH_MODE=SESSION ... run.sh project-export-download.spec.ts logout-resume.spec.ts scheduling-cockpit.spec.ts revenue-cockpit.spec.ts approval-self-review.spec.ts inactivity-administration.spec.ts reviewer-provinces.spec.ts role-permissions.spec.ts role-permission-messages.spec.ts import-wizard.spec.ts --project=desktop` → exit 1（15 项 13 过 2 败，`run-XLsCyYFN`）；复跑 `logout-resume.spec.ts role-permissions.spec.ts` → exit 1（5 项 3 过 2 败，`run-isN4zEKv`）。
  - 矩阵：`NDI_E2E_BROWSER_MATRIX=1 ... run.sh attribution-workbench.spec.ts dashboard.spec.ts project-list-viewport.spec.ts project-ui-layout.spec.ts --project=chrome --project=firefox` → exit 1（12 项 9 过 3 败，`run-kgYPVnlU`）；`NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 ... logout-resume.spec.ts --project=chrome --project=firefox` → exit 1（6 项 5 过 1 败，`run-CynQfagl`）。
- 浏览器：Chrome/Firefox 可用并实跑；Edge 缺失按负责人确认跳过。环境 Node 22.24.0、Java 21；结束后 `compose.e2e.yml ps -a -q` 空、18080/15173/18081/13317/19000 无监听（`logs/cleanup-check-r5.txt`）。
- 复用套件（生产 0 改动，round4 证据沿用）：API 128/128、browser-main 135/135、probes 48/48、p2-2 26/26、p1-1 5/5、layout-probe 27/27、map-static-probe 5/6。

## 7. 高危迁移影响与回滚建议确认
- `d2fe276..c7e63d8` 与 `c7e63d8..4f3fec5`：`src/`、`db/migration` 均 0 行改动，`frontend/src/` 与样式/地图在 `c7e63d8..4f3fec5` 0 行；V84 sha256 与 round3/4 一致；HIGH_RISK 命中为既有 schema/V84 与 e2e/tests 路径含 `filter`/`session` 的正则误报，无新增生产权限或迁移风险。
- 沿用首轮/2 轮 V84 影响与回滚建议：V84 新增 `co_creation_benchmark NOT NULL DEFAULT FALSE`、停用旧 41 项并新增 P01～P09、存量 `industry_code` 归 P09、历史快照不回刷；权限键 `capability.gewu:edit`→`capability.gewu_devices:edit`、全国聚合例外与排产 Scope 保持。回滚建议：发布前全量逻辑备份；DB 优先恢复备份（或手工恢复旧字典 enabled/项目原 `industry_code`、DROP 新列并核对 Flyway history）；权限回退恢复 GewuArchiveService 权限键并撤销聚合例外；历史快照无需回滚。

## 8. 证据路径指针与未覆盖项（主仓库，不入 Git）
- 根目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round5/`（`README.md`、`failure-analysis-r5.md`、`e2e-*-failures-r5.txt`、`failures/`、`failures-session/`、`failures-matrix/`、`logs/`、`mechanical-gates-r5.txt`、`migration-checks-r5.txt`）；round4 报告留档 `../05-qa-report-round4.md`。
- 官方 helper 运行目录（`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/`）：`run-8L6SDOGx`、`run-XLsCyYFN`、`run-isN4zEKv`、`run-kgYPVnlU`、`run-CynQfagl`、`run-v7ZVyBu6`。
- 未覆盖项：Edge（负责人确认跳过）；LIVE_MAP 本轮未重跑（沿用 round4 真实边界 2/2）；全量 `./mvnw -q verify` 未重跑（后端/迁移 0 改动，沿用 round2 259 IT）；未做生产部署、未 push/合入/清理 Worktree；未改业务/前端/多份测试/样式/迁移源码（仅本地提交本报告）。误用短名参数的一次扩展运行（99 项）额外触及 5 个非 30 规格旧文件并失败（引用已下线高级分析/旧返回链接），不属本轮官方 30 规格范围，已用精确 `.spec.ts` 重跑 87 项为准。
