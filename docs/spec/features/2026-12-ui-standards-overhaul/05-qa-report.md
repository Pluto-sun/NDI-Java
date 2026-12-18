# 测试验收报告（05-qa-report）

- **测试轮次**：第 3 轮（冻结基线 HEAD：`e0d01a73912990b588c693e8846f8da8e430e204`）
- **验收结论**：**【验收通过】**（D-04～D-07 全部闭环，`ListNationalKpis` 公共组件抽查无回归，AC-01～09 全通过，P0/P1 未关闭缺陷清零）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-ui-standards-overhaul/03-schema.sql, DDL:scripts/seed-session-e2e.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/backups.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/auth/api.ts, AUTH/SEC:scripts/seed-session-e2e.sql, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityProfileService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityUserView.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/IdentityProfileServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionIT.java`
- **本地证据与可复用脚本目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-standards-overhaul/qa-artifacts/round3/`

## 1. 第 3 轮验证矩阵（Diff 核查驱动）
- **Diff 核查（`29fefe7f..e0d01a73`）**：仅改动 8 个前端文件（`IntelligencePages.tsx`、`device-review.css`、`ProjectsPage.tsx`、`ListNationalKpis.tsx`、3 份 E2E 与 `ledger-height.test.mjs`），**后端（`src/main`、`src/test`、`pom.xml`、`scripts/seed*`）零改动**。

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测、定向 IT 与 D-03 黑盒（沿用第 2 轮） | PASS | 本轮后端零改动，直接沿用第 2 轮全通证据：单测 60 套件 221 例、定向 IT 4 套件 117 例（`IdentitySessionIT` / `ProjectApprovalIT` / `RevenueIT` / `GewuDevicesAndAgentReviewsIT`）及 `LOCAL_ACTOR`/`SESSION` 旧 `/filtered` 路径 `404 COMMON_NOT_FOUND` 与零 DB/审计副作用（`round2/mvn-test.log`、`round2/mvn-it.log`、`round2/qa-*-blackbox-report.json`） |
| 前端构建、单测与离线交付合规 | PASS | `npm run format:check && npm run build` 通过；`node --test tests/ledger-height.test.mjs` 4/4 通过；`frontend/dist/` 扫描零公网 CDN、零外部字体/脚本、零硬编码调试地址 |
| 定向 E2E（Chrome / 洁净 Firefox / `desktop` / SESSION） | PASS | **按负责人决定跳过未安装 Edge**。Chrome 6 份（`batch-delete-and-topbar`、`intelligence-capability`、`project-list-viewport`、`ledger-filters-layout`、`ledger-details-and-anchored-filters`、`project-region-filters`）：**20 通过 / 2 跳过 / 0 失败**（`round3/e2e-local-chrome.log`，`run-j6MWxbsy`）；洁净 Firefox 同 6 份：**20 通过 / 2 跳过 / 0 失败**（`round3/e2e-local-firefox.log`，`run-fr0P6UHt`）；`desktop` 项目 `batch-delete-and-topbar`：**7/7 通过**（`round3/e2e-desktop-batch-topbar.log`，`run-ztFLtbDJ`）；SESSION `agent-promote`（Chrome+Firefox）：**2/2 通过**（`round3/e2e-session-agent-promote.log`，`run-e20oYKpD`）。其余未触及 E2E 沿用第 1/2 轮通过证据，全量回归交 GitHub CI |
| D-04～D-07 黑盒探针与 `ListNationalKpis` 抽查 | PASS | 合并探针 `round3/qa_round3_probe.mjs` 经 `run.sh --exec` 在 Chrome/Firefox（`1440×850`、`1440×1000`）实测通过（`round3/qa-round3-probe-report.json`、`round3/screenshots/`、`run-IvWT48jM`）；详见第 3 节 |

## 2. AC-01～09 全量状态
| AC | 结果 | 实测结论 |
| :--- | :---: | :--- |
| `AC-01` | PASS | 流式筛选栏达标；洁净 Firefox 与 Chrome 下 `/projects` 指标展开态「归属省分」浮窗弹出、自动聚焦、键入筛选、键盘选择与失焦关闭全通过（D-07 闭环） |
| `AC-02` | PASS | `/capability/agent-reviews` DRAFT 顶栏 5 按钮 `maxCenterYDiffPx=0px`（D-04 闭环）；`/capability/agents-development` 操作列 `168px` 完整容纳无溢出（D-05 闭环） |
| `AC-03` | PASS | 沿用第 2 轮实测：前端无「删除筛选结果」入口，两旧 `/filtered` 路径在 `LOCAL_ACTOR`/`SESSION` 下均返回 `404 COMMON_NOT_FOUND` 且零 DB/审计副作用 |
| `AC-04` | PASS | `batch-delete-and-topbar` 在 Chrome / Firefox / `desktop` 全通过，9 台账删除权显隐与批删/单删无回归 |
| `AC-05` | PASS | `/capability/agents-development` 点击「详情」固定列 `scrollLeft=0` 不横跳且正常打开详情页（`基本信息`），10 详情页回归通过 |
| `AC-06` | PASS | 沿用第 2 轮实测：`/account` 双区块、四身份响应一致、SESSION/CSRF 及 Chrome+Firefox 串行种子全通过 |
| `AC-07` | PASS | 沿用第 2 轮实测：顶部纯说明句移除与标题/提示回归全通过 |
| `AC-08` | PASS | 沿用第 2 轮实测：导入校验、分页预览、上限与历史快照回归全通过 |
| `AC-09` | PASS | 本轮定向 E2E、黑盒探针、前端构建与离线门禁全通；后端单测/IT 沿用第 2 轮全通证据；Edge 未安装已按决定跳过 |

## 3. D-04～D-07 闭环与 `ListNationalKpis` 抽查实测数据
- **D-04（已关闭）**：`/capability/agent-reviews` DRAFT 顶栏嵌套 `.action-row` 的 `margin-bottom` 已清零（`0px`）；Chrome 与 Firefox 在 `1440×850` / `1440×1000` 下左侧 3 按钮与右侧 2 按钮均 `top=84px, bottom=120px, centerY=102px`，`maxCenterYDiffPx=0px`（`<=2px`），三端 `batch-delete-and-topbar` 全通过（`round3/screenshots/r3-d04-agent-reviews-draft-*.png`）。
- **D-05（已关闭）**：`/capability/agents-development` 双操作列宽 `actionThWidth=actionTdWidth=168px`（`actionTdScrollWidth=actionTdClientWidth=168px`），「转为已上线」（`1257–1336.3px`）+「详情」（`1344.3–1386.8px`）完整落于 `scrollerRight=1415px` 内零溢出；Chrome/Firefox 实点「详情」前后 `scrollLeft=0`（含 `trial` 校验），正常跳转详情页 `基本信息`，`intelligence-capability` 与 SESSION `agent-promote` 双端全通过（`round3/screenshots/r3-d05-agents-dev-*.png`）。
- **D-06（已关闭）**：`project-list-viewport.spec.ts` 在 Chrome/Firefox 双端通过；按分页底边分支后 `/revenue`、`/scheduling`、`/projects`（指标展开）仍严格满足 `panel>=480px`、`scroller>=320px`、表格内滚与分页可达，无放水。
- **D-07（已关闭）**：洁净 Firefox 与 Chrome 下 `ledger-filters-layout`、`ledger-details-and-anchored-filters`、`project-region-filters` 全部通过；探针实测 Firefox/Chrome（`1440×850` & `1440×1000`）在 `/projects` 指标展开态点击「归属省分」后浮窗稳定保留、`搜索归属省分` 输入框自动聚焦（`activeElement` 命中）、键入「本地」筛选后 `ArrowDown`+`Enter` 成功选中「本地演示省」、`Escape` 与外部点击失焦均正常关闭、浮窗交互零控制台报错（`round3/screenshots/r3-d07-projects-province-open-firefox.png`）。
- **`ListNationalKpis` 公共组件抽查（PASS）**：Chrome/Firefox `1440×850` 抽查 `/revenue`（15 条，`scrollClientH=366px, panelRectH=480px`，零横向溢出、分页可达、筛选正常）与 `/scheduling`（`scrollClientH=340px, panelRectH=544–545px`，零横向溢出、分页可达、筛选正常），无回归（`round3/screenshots/r3-kpi-*.png`）。

## 4. 未关闭缺陷清单
- **无 P0/P1 未关闭缺陷**（本轮 4 项 P1 缺陷 D-04～D-07 已全部闭环验证通过）。

## 5. 环境与资源释放确认
- **浏览器矩阵说明**：未安装 Edge，按负责人决定跳过 Edge，覆盖 Chrome / Firefox 桌面矩阵、`desktop` 项目与 SESSION 关联回归。
- **隔离资源清零确认**：验收结束后已核查 `docker compose -f docker/compose.e2e.yml ps -a -q` 为空，且 `18080/18081/15173` 端口全部释放。
