# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结基线 HEAD：`cc54f5dc36e72a43dadf1456ecd09322a707c0f6`）
- **验收结论**：**【待修复】**
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-ui-standards-overhaul/03-schema.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/backups.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/auth/api.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityProfileService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityUserView.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/IdentityProfileServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionIT.java`
- **本地证据与可复用脚本目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-standards-overhaul/qa-artifacts/`（脚本：`qa_blackbox_local.mjs`、`qa_blackbox_session.mjs`、`qa_blackbox_deep.mjs`）

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端构建与契约（Maven `verify` + 黑盒 API/DB） | PASS（含 1 项 P2） | `./mvnw -q verify` 通过（59 单测套件 219 例 + 42 IT 套件 276 例，0 失败；`mvn-verify.log`）；`IdentityUserView` 四响应一致；SESSION 匿名 401、CSRF 缺/错 403 且零落库、越权 403；两旧 `/filtered` 路径实测返回 500 且零 DB/审计副作用（记 P2） |
| 端到端 E2E（桌面矩阵 + `desktop` 补测） | FAIL | **按负责人决定跳过未安装的 Edge**。Chrome 22 份 LOCAL_ACTOR：56 通过 / 3 跳过 / **22 失败**（`e2e-local-chrome.log`）；Firefox 洁净库 22 份：52 通过 / 3 跳过 / **26 失败**（`e2e-local-firefox.log`）；`desktop` 补测：`import-limits` 4/4 通过、`batch-delete-and-topbar` 5/7 通过 **2 失败**（`e2e-desktop-supplement.log`）；SESSION 4 份矩阵：`backups` 双端失败（`e2e-session-matrix.log`），`account` 洁净 Firefox 复核通过（`e2e-session-firefox-clean.log`） |
| 视觉与布局（对照 `01b-ui-spec.md`，无 `ui-preview/` 静态图） | FAIL | `/account`、项目/计收详情 Bordered Descriptions、8 导入页折叠规则及 1280 表格标题栏单行均达标；但 `/revenue` 在 `1440×850` 表格滚动区跌至 `300px`（`<320px` 基线）且外层溢出 `905px`、分页栏裁切（`screenshots/revenue-populated-*.png`） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | `npm run format:check && npm run build` 通过；`frontend/dist/` 扫描零公网 CDN、零外部字体/脚本、零硬编码本地调试地址 |

## 2. AC-01～09 验收矩阵
| AC | 结果 | 实测结论 |
| :--- | :---: | :--- |
| `AC-01` | PASS | 9 台账筛选栏已改流式左对齐；`/revenue` 6 项在 1440 下换行（`126px`）加重矮屏高度挤压（见 D-01） |
| `AC-02` | FAIL | 9 台账表格标题栏单行与文案统一达标；但 `/projects` 管理员顶栏末按钮为 `secondary-button`（`batch-delete-and-topbar:152` 失败，见 D-02） |
| `AC-03` | PASS（含 P2） | 前端无「删除筛选结果」入口；管理员可按 ID 批删项目；两旧 `/filtered` 路径零 DB/审计副作用但返回 500（见 D-03） |
| `AC-04` | FAIL | 后端 IT 覆盖混合回滚与权限；但 E2E 中 `gewu-devices-agent-reviews:354`、`draft-deletion-network-import:66`、`batch-delete-and-topbar:152/370` 失败（见 D-02） |
| `AC-05` | FAIL | 项目/计收详情网格描述表视觉达标（`detail-project-1440x850.png`）；但 `ledger-filters-layout:148` 计收详情弹窗化后缺失 `返回计收列表`（见 D-02） |
| `AC-06` | PASS | `/account` 双区块、角色/组织标签与 `ⓘ` 提示、四接口响应一致、SESSION/CSRF 及 Firefox 洁净复核均通过（`session-account-1440x850.png`） |
| `AC-07` | FAIL | 8 导入页 `<details>` 默认折叠通过；但 `approval-records`、`message-center`、`revenue`、`revenue-source-search` 文案/标题与布局多处回归（见 D-02） |
| `AC-08` | FAIL | `import-projects` 通过；但 `draft-deletion-network-import:155`、`november-requirements:50/135/182`、`import-preview-pagination:66`、`historical-snapshots`（Firefox）失败（见 D-02） |
| `AC-09` | FAIL | Maven `verify`、前端构建与离线门禁通过；Chrome/Firefox 矩阵与 `desktop` 补测存在未清零失败（Edge 未安装已按决定跳过） |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **D-01 [P1][视觉偏移] `/revenue`（及 `/projects` 指标展开态、`/scheduling`）在 `1440×850` 矮屏表格滚动区低于 `320px` 基线且外层溢出**：
  - 复现：15 条计收数据访问 `/revenue`（`1440×1000` / `1440×850` / `1280×720`）或运行 `project-list-viewport.spec.ts`。
  - 预期 vs 实际：预期桌面矮屏表格滚动区 `>=320px` 且无外层纵向溢出；实测 `/revenue` 在 `1440×1000` 为 `411px`（可见 9 行），但在 `1440×850` 因两层摘要带（6 KPI 卡 + `81px` 统计条）叠加换行筛选栏（`126px`）将表格压至 `top=503px`，滚动区落到 `300px`（`<320px`），`docScrollHeight=905px` 导致分页栏底部裁切；`1280×720` 为 `300px`/可见 4 行；`/scheduling` 在 `1440×850` 为 `314px`；`/projects` 指标展开态亦触及 `300px` 致 `project-list-viewport:76` 双端失败。
  - 证据：`qa-artifacts/qa-deep-blackbox-report.json`、`qa-artifacts/screenshots/revenue-populated-1440x850.png`。
- **D-02 [P1][前端逻辑缺陷] 同步后的 26 份 E2E 在 Chrome/Firefox 矩阵与 `desktop` 补测大面积失败（Chrome 22 败、Firefox 26 败、`desktop` 补测 2 败、SESSION `backups` 双端败）**：
  - 核心失败项：① `batch-delete-and-topbar:152,370`（`/projects` 管理员顶栏末按钮为 `secondary-button`；标题 `项目清单 共 0 个项目` 致精确匹配失败）；② `approval-records:44` 水平溢出；③ `message-center:27`、`revenue:126,290` 缺失 `计收审核待办`/`计收通知` 标题；④ `ledger-filters-layout:148` 计收详情改弹窗后缺 `返回计收列表`；⑤ `session/backups:93` 非管理员跳 `/workbench` 而非 `/projects`；⑥ `intelligence-capability:68` 跨地市 GET 返回 `403` 而非 `404`；⑦ `ledger-details-and-anchored-filters:224`、`november-requirements:50,135,182,224`、`revenue-source-search:133`、`gewu-devices-agent-reviews:367`、`draft-deletion-network-import:66,155`、`project-dates:32`、`import-preview-pagination:66`、`historical-snapshots:23`（FF）均失败。
  - 证据：`qa-artifacts/e2e-local-chrome.log`、`e2e-local-firefox.log`、`e2e-desktop-supplement.log`、`e2e-session-matrix.log`。
- **D-03 [P2][后端缺陷] 已下线两条 `/filtered` 路径返回 `500 COMMON_INTERNAL_ERROR`（已确认零副作用）**：
  - 复现：`LOCAL_ACTOR` 与 `SESSION`（含有效 CSRF）分别 POST `/api/v1/record-deletions/PROJECTS/filtered` 与 `/api/v1/admin/record-deletions/PROJECTS/filtered`。
  - 预期 vs 实际：预期未注册路由返回 404/405 且零副作用；实测返回 `500 COMMON_INTERNAL_ERROR`，直连 MySQL 核验 `project_project` 与 `system_audit_event` 行数零变化（绝对零副作用），建议将 `NoResourceFoundException` 映射为 404 避免 5xx 告警。
  - 证据：`qa-artifacts/qa-local-blackbox-report.json`、`qa-artifacts/qa-session-blackbox-report.json`。

## 4. 本轮已关闭历史缺陷与环境说明
- 环境说明：Edge 未安装按负责人决定跳过；`session/account.spec.ts` 在 Chrome+Firefox 共享库串行时受 `local_province` 改密污染，洁净 Firefox 实例复核通过（`e2e-session-firefox-clean.log`）；验收后隔离容器与 `18080/18081/15173` 端口已全部清零释放。
