# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（冻结基线 HEAD：`7a0b706c4e5e575721061c797c0899758fe765df`）
- **验收结论**：**【待修复】**（D-01、D-03 及绝大部分 D-02 缺陷已闭环，但仍有 4 项 P1 阻断项未清零）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-ui-standards-overhaul/03-schema.sql, DDL:scripts/seed-session-e2e.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/backups.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/auth/api.ts, AUTH/SEC:scripts/seed-session-e2e.sql, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityProfileService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityUserView.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/IdentityProfileServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionIT.java`
- **本地证据与可复用脚本目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-standards-overhaul/qa-artifacts/`（第 2 轮新增日志/截图/量测存 `round2/`）

## 1. 第 2 轮验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测、定向 IT 与黑盒 API/DB | PASS | `./mvnw -q test` 通过（60 套件 221 例含 `RemovedDeletionRouteTest` 2/2）；定向 IT（`IdentitySessionIT` 12、`ProjectApprovalIT` 53、`RevenueIT` 32、`GewuDevicesAndAgentReviewsIT` 20，共 4 套件 117 例 0 失败，`round2/mvn-it.log`）；黑盒复核 `LOCAL_ACTOR` 与 `SESSION` 下两条 `/filtered` 均返回 `404 COMMON_NOT_FOUND`、DB `project_project`/`system_audit_event` 零变化、CSRF 缺/错 403、四身份响应一致（`round2/qa-local-blackbox-report.json`、`round2/qa-session-blackbox-report.json`） |
| 端到端 E2E（Chrome/Firefox + `desktop` + SESSION） | FAIL | **按负责人决定跳过未安装 Edge**。Chrome 16 份：53 通过 / 3 跳过 / **3 失败**（`round2/e2e-local-chrome.log`）；Firefox 16 份：52 通过 / 3 跳过 / **4 失败**（`round2/e2e-local-firefox.log`），洁净 Firefox 复核 `ledger-filters-layout:12` 仍必现失败（`round2/e2e-firefox-ledger-filters-clean.log`）；`desktop` 补测：`import-limits` 4/4 通过、`batch-delete-and-topbar` 6/7 通过 **1 失败**（`round2/e2e-desktop-supplement.log`）；SESSION 2 份 Chrome+Firefox 串行 4/4 全通过（`round2/e2e-session-matrix.log`）。两处未复跑选择器修复（`intelligence-capability` 万悟预检、`november-requirements` 地市/组织）双端均已通过 |
| 视觉与布局（矮屏高度 + 两处裁决） | FAIL | D-01 闭环：`/revenue`（15 条）在 `1440×1000`/`1440×850`/`1280×720` 滚动区 `411/366/366px`，`/scheduling` `464/340/340px`，`/projects` 指标展开 `366/366/366px`，抽查 `/capability/gewu`、`/capability/wangwu` 在 `1440×850` 为 `390px`，零横向溢出且分页可达（`round2/qa-round2-visual-and-heights.json`）。但两处待裁决视觉/交互问题经像素与截图实测均确认属 P1 缺陷（见 D-04、D-05） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | `cd frontend && npm run format:check && npm run build` 通过；`frontend/dist/` 扫描零公网 CDN、零外部字体/脚本、零硬编码调试地址 |

## 2. AC-01～09 最新状态
| AC | 结果 | 实测结论 |
| :--- | :---: | :--- |
| `AC-01` | FAIL | 流式筛选栏排版达标；但 Firefox 下 `ledger-filters-layout:12` 点击「归属省分」触发器后搜索框超时必现（见 D-07） |
| `AC-02` | FAIL | `/projects`、`GewuDevicesPage` 等主按钮与标题栏已修复；但 `/capability/agent-reviews` DRAFT 顶栏按钮垂直错位 `9px`（见 D-04），`/capability/agents-development` 操作列 `72px` 溢出（见 D-05） |
| `AC-03` | PASS | 前端无「删除筛选结果」入口；两旧 `/filtered` 路径在 `LOCAL_ACTOR` 与 `SESSION` 下均返回 `404 COMMON_NOT_FOUND` 且零 DB/审计副作用 |
| `AC-04` | PASS | 9 台账删除权显隐、项目行选/批删、三域混合回滚（IT + E2E）与格物设备单删均通过（`batch-delete-and-topbar:152` 仅因 D-04 顶栏对齐失败） |
| `AC-05` | FAIL | 10 详情页描述表与弹窗关闭返回均通过；但 `/capability/agents-development` 列表操作列溢出导致固定列与「详情」点击定位异常（见 D-05） |
| `AC-06` | PASS | `/account` 双区块、四身份响应一致、SESSION/CSRF 及 Chrome+Firefox 串行分账号种子均全部通过 |
| `AC-07` | PASS | 顶部纯说明句移除、`approval-records` / `message-center` / `revenue` / `revenue-source-search` 标题与提示回归全部通过 |
| `AC-08` | PASS | `draft-deletion-network-import`、`november-requirements`、`import-preview-pagination`、`import-limits`、`historical-snapshots` 双端全通过 |
| `AC-09` | FAIL | 后端单测与定向 IT、前端构建、离线门禁及 SESSION 矩阵通过；Chrome/Firefox/`desktop` 尚有 4 项 P1 失败未清零（Edge 未安装已按决定跳过） |

## 3. 本轮已关闭缺陷
- **D-01（已关闭）**：`/revenue`（15 条）、`/scheduling`、`/projects`（指标展开）在 `1440×1000`/`1440×850`/`1280×720` 下表格滚动区均 `>=320px`（`340–464px`），分页栏可达且无横向溢出；未改共用台账 `/capability/gewu`、`/capability/wangwu` 无回归。
- **D-03（已关闭）**：`NoResourceFoundException` 映射 `404 COMMON_NOT_FOUND` 生效，真实运行态 `LOCAL_ACTOR` 与 `SESSION` 下两旧 `/filtered` 路径均返回 `404` 且零 DB/审计副作用。
- **D-02 历史子项（大部分已关闭）**：Chrome 原 22 败降至 3 败、Firefox 原 26 败降至 4 败、SESSION `account`+`backups` 串行 4/4 全通过；两处未复跑选择器修复（万悟预检第 4、5 行；`november-requirements` 地市/组织）已双端实测通过。

## 4. 当前未关闭缺陷清单（P1 阻断合入）
- **D-04 [P1][视觉偏移]（独立裁决 #1：确认需阻断修复）`/capability/agent-reviews` DRAFT 顶栏左侧切换按钮与右侧操作按钮垂直中心差 `9px`**：
  - 复现：管理员进入 `/capability/agent-reviews` 切至「草稿／退回」，或运行 `batch-delete-and-topbar.spec.ts:152`（Chrome / Firefox / `desktop`）。
  - 预期 vs 实际：对照 `01b-ui-spec.md` 与 `AC-02`（≥1280px 顶栏严格单行对齐，阈值 `<=2px`），实测左侧 3 枚按钮因父容器 `.action-row` 命中 `margin-bottom: 18px` 致 `top=84px / centerY=102px`，右侧「导出 CSV」「评审结果导入」（`.inline-actions` `margin-bottom: 0`）位于 `top=93px / centerY=111px`，肉眼可见错位 `9px` 且三端用例失败。
  - 证据：`round2/qa-round2-visual-and-heights.json`、`round2/screenshots/r2-verdict1-agent-reviews-draft-chrome.png`、`run-oQHa7SCq/.../batch-delete-and-topbar-...-chrome/test-failed-1.png`。
- **D-05 [P1][视觉偏移/前端逻辑缺陷]（独立裁决 #2：确认需阻断修复）`/capability/agents-development` 操作列宽 `72px` 溢出并致点击「详情」时 `scrollLeft` 跳至 `1386`**：
  - 复现：在 `/capability/agents-development` 存在数据时查看首行操作列并点击「详情」，或运行 `intelligence-capability.spec.ts:46`（Chrome / Firefox）。
  - 预期 vs 实际：对照 `01b-ui-spec.md`、`AC-02`、`AC-05`，操作列应完整容纳行内按钮且保持固定列不触发横滚；实测 `actionThWidth=actionTdWidth=72px`（`scrollerRight=1415px`），列内「转为已上线」（`width=79.3px, right=1432.3px`）+「详情」（`width=42.5px, right=1482.8px`）总宽 `121.8px`（`actionTdScrollWidth=140px`），明显溢出表头与滚动容器右边界，导致点击「详情」迫使 `scrollLeft` 由 `0` 跳至 `1386`（双端 `stickyActions.ts:16` 失败）。
  - 证据：`round2/qa-round2-visual-and-heights.json`、`round2/screenshots/r2-verdict2-agents-dev-before-chrome.png`、`run-oQHa7SCq/.../intelligence-capability-...-chrome/test-failed-1.png`。
- **D-06 [P1][测试断言缺陷] `project-list-viewport.spec.ts:84` 在 Chrome / Firefox 双端误报失败**：
  - 复现：运行 `project-list-viewport.spec.ts`（Chrome / Firefox，`1440×850`）。
  - 预期 vs 实际：`/scheduling` 在 `1440×850` 下 `panel>=480px`、`scroller.clientHeight>=320px` 且分页栏直接位于首屏内（无须外层纵滚，体验正常），但第 84 行强制断言 `document.documentElement.scrollHeight > innerHeight` 为 `true` 致双端失败。
  - 证据：`round2/e2e-local-chrome.log`、`round2/e2e-local-firefox.log`、`run-oQHa7SCq/.../project-list-viewport-...-chrome/test-failed-1.png`。
- **D-07 [P1][前端逻辑缺陷] Firefox 下 `ledger-filters-layout.spec.ts:12` 点击「归属省分」多选框后搜索框超时必现**：
  - 复现：在 Firefox 运行 `ledger-filters-layout.spec.ts`（矩阵与洁净单跑均必现）。
  - 预期 vs 实际：Chrome 通过；Firefox 在 `/projects` 指标展开态点击「归属省分」触发器后 `getByRole('combobox', { name: '搜索归属省分', exact: true })` 10s 超时未弹出/未聚焦。
  - 证据：`round2/e2e-local-firefox.log`、`round2/e2e-firefox-ledger-filters-clean.log`、`run-tCl2Fdqf/.../ledger-filters-layout-...-firefox/test-failed-1.png`。

## 5. 环境与资源释放确认
- **浏览器矩阵说明**：未安装 Edge，按负责人决定跳过 Edge 仅覆盖 Chrome / Firefox 桌面矩阵与 `desktop` 补测。
- **隔离资源清零确认**：验收结束后已核查 `docker compose -f docker/compose.e2e.yml ps -a -q` 为空，且 `18080/18081/15173` 端口全部释放。
