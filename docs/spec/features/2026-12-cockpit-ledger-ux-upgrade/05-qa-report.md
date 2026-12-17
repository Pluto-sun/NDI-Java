# 测试验收报告（05-qa-report）

- **测试轮次**：第 7 轮独立终验（第 6 轮最后 4 处收口后）；第 6 轮报告留档主仓库 `qa-artifacts/05-qa-report-round6.md`（round1~6 报告与证据均保留未覆盖）。
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `eaf174031c31151c61af7891dc6190b5fcf6864a`（旧冻结 `9de67500643e4592aedf0b6c0a05b7f52a6f9e2b`；开始前 `git rev-parse HEAD` 一致、`git status --porcelain` 干净；本轮仅本地提交本报告，不 push）。
- **验收结论**：**【验收通过】**（P0/P1/P2 阻断清零；第 6 轮 P1-2、P1-布局与 P2 覆盖弱化全部关闭；LOCAL 29/29、Chrome+Firefox 矩阵 8/8、SESSION 6/6、SESSION 矩阵 10/10、独立探针空态 108/108 + 有数据态 92/92 全过；后端 `src/`、迁移 0 改动，未发现新缺陷）。
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, SQL_KEYWORD:DDL变更`
- **本轮证据根目录**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round7/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 后端 `src/` 与迁移 0 改动；本轮 `./mvnw -q test` exit 0，52 类/142 用例 0F/0E/0S（`logs/mvn-test-r7.log`）；V84 sha256 `9cf8a212…` 未变；Flyway V84 实库 success=1（`logs/migration-flyway-r7.log`）。 |
| 端到端 E2E（PC desktop） | PASS | LOCAL desktop 6 规格 29/29（`run-71ynHZcf`）；Chrome+Firefox LOCAL 矩阵 8/8（`run-HgQKeyrl`）；SESSION desktop 3 规格 6/6（`run-J52rzPw5`）；SESSION Chrome+Firefox 矩阵 10/10（`run-4PoKVoKd`）；Edge 按负责人确认跳过。 |
| 视觉还原度/布局 | PASS | 独立探针（Chrome+Firefox×1440×850/1120×850）空态 108/108、有数据态 92/92：`/revenue` 空态 scroller 320px≥320、有数据 9 条 323px、panel 480px/min 480px、分页零重叠、矮视口浏览器纵向滚动且下滑后分页/表体可见可操作、滚轮可滚、无横向溢出、KPI 6/筛选顺序无回退；`/projects` 367px 不变；其余 5 列表视口锁定；地图双浏览器 34 标签/5 callout/0 重叠/海南 4 环/2 个非重叠静态轮廓读数稳定。 |
| 交付合规（offline） | PASS | `format:check`、`build` exit 0（仅既有 Vite 包体警告）；离线零公网 CDN 扫描 `NO_REMOTE_URL_IN_HTML_CSS`/`NO_REMOTE_SCRIPT_OR_LINK`；7 个 node 脚本 9/9 通过（`logs/frontend-gates-r7.log`、`logs/frontend-node-r7.log`、`logs/offline-scan-r7.log`）。 |

## 2. 冻结范围与 5 项修复关闭状态
- **范围核对**：`git diff --stat 9de6750..eaf1740` 仅 6 文件（`05-qa-report.md` + 5 文件：`frontend/src/styles.css`、`frontend/e2e/support/modals.ts`、`production.spec.ts`、`project-ui-layout.spec.ts`、`project-list-viewport.spec.ts`）；`src/`、`src/main/resources/db/migration/` 0 行；V84 sha256 `9cf8a212116299d3eeaa0d1e85ef5e5f9e442e8baeeee52c4ec879d91ca92e65` 与 round3~6 一致；skip/only/fixme 计数 3→3 无新增/删除。
- **(1) `styles.css` — 已关闭**：project/revenue 列表 panel 设 `flex:1 0 auto` 与 `min-height:480px`，scroller 设 `flex:1 1 320px; height:320px; min-height:320px`；`:is(.project-list-page,.revenue-list-page)` 仅 `/projects`、`/revenue` 使用（源码确认无第三页）；探针两浏览器×两视口确认其余 5 张列表 `docH=850=innerH` 仍视口锁定、`/projects` 367px 不变。
- **(2) `support/modals.ts` — 已关闭**：改为从顶层 `dialog[open]` 的 `ElementHandle` 内查询 `.modal-close-button`，轮询非 busy 后点击，弹窗自动卸载/关闭时安全退出并保留最终 `expect(dialogs).toHaveCount(0)`；LOCAL `lifecycle:28` 与 SESSION `logout-resume` 双浏览器均通过。
- **(3) `production.spec.ts` — 已关闭**：L117 先断言 GROUP_REVIEWER 无删除按钮（`toHaveCount(0)`），通过「切换测试账号」切换 `SYSTEM_ADMIN(ids.admin)` 并回到原 URL 后执行删除，保留删除后行消失、提示出现/消失及无横向溢出断言；LOCAL `production:17` 通过（10.0s）。
- **(4) `project-ui-layout.spec.ts` — 已关闭**：主地图 SVG 限定 `.dashboard-map-scroll > svg`，恢复 `nonOverlappingStaticChecked >= 2`；desktop 与 Chrome/Firefox 矩阵均通过（L86 海南 4 环通过）；探针双浏览器确认 2 个非重叠静态轮廓读数稳定。
- **(5) `project-list-viewport.spec.ts` — 已关闭**：`/revenue` 空态与有数据态统一 `>=320` 阈值（移除 120px 分支），保留分页零重叠、浏览器纵向滚动、滚轮滚动、无横向溢出断言；desktop 与 Chrome/Firefox 矩阵通过；探针补充空态 320px/有数据 323px。
- **断言放宽审计**：未放宽或删除权限、审批、审计、金额、覆盖断言；第 6 轮两处弱化（空态 120px 阈值、非重叠静态轮廓 `>=2`→`>=1`）均已恢复为更严格断言。

## 3. 实际执行命令、用例数、浏览器与环境
- 官方 helper（固定隔离端口 18080/15173/18081/13317/19000，当前 HEAD 构建 JAR sha256 `27b3ab983cfd41d000c63a9412a91534aec12abb21cf1a510670adde035dd8a1`，后端源码未变与 round6 同哈希，Doctor 记录 commit=eaf1740）：
  - LOCAL desktop 6 规格：`.agents/skills/verify-ndi-java/helpers/run.sh lifecycle.spec.ts production.spec.ts project-ui-layout.spec.ts project-list-viewport.spec.ts revenue.spec.ts ledger-details-and-anchored-filters.spec.ts --project=desktop` → exit 0，29/29 通过（`run-71ynHZcf`）。
  - Chrome+Firefox LOCAL 矩阵：`NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh project-ui-layout.spec.ts project-list-viewport.spec.ts --project=chrome --project=firefox` → exit 0，8/8 通过（`run-HgQKeyrl`；两浏览器 L86 海南 4 环、L108 主地图 SVG 与 `>=2` 均通过）。
  - SESSION desktop 3 规格：`NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh logout-resume.spec.ts role-permissions.spec.ts revenue-cockpit.spec.ts --project=desktop` → exit 0，6/6 通过（`run-J52rzPw5`）。
  - SESSION Chrome+Firefox 矩阵：`NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh logout-resume.spec.ts role-permissions.spec.ts --project=chrome --project=firefox` → exit 0，10/10 通过（`run-4PoKVoKd`）。
- 独立探针（同隔离端口 SESSION 栈，同 JAR、Flyway V84 success）：`run-probe-stack-r7.sh` + `qa-r7-layout-probe.cjs`（Chrome+Firefox）：空态 108/108 通过（`/revenue` 0 条 scroller 320px、panel 611–613px≥480、分页零重叠、浏览器纵向滚动、下滑后分页/空态可见、注入行后表体滚轮可滚、无横向溢出、KPI 6/筛选顺序无回退、零行时跳转禁用安全）；有数据态 92/92 通过（9 条 scroller 323px≥320、panel 480px、分页可操作）；`/projects` 367px；其余 5 列表视口锁定；空态阶段地图静态双浏览器通过；截图 26 张、`layout-probe-empty.json`/`layout-probe-data.json`/`layout-probe-summary-r7.txt`。
- 浏览器：Chrome/Firefox 实跑；Edge 本机未安装按负责人确认跳过（不列缺陷）。环境 Node 22.24.0、Java 21；结束后 `docker compose -f docker/compose.e2e.yml ps -a -q` 为空、18080/18081/15173/13317/19000 无监听（`logs/cleanup-check-r7.txt`）。

## 4. 缺陷清单（P0/P1/P2）
- **P0**：无。
- **P1**：无（第 6 轮 P1-2 三项测试脚本/夹具缺陷与 P1-布局 `/revenue` 空态均已关闭）。
- **P2**：无阻断；第 6 轮非重叠静态轮廓计数弱化已恢复 `>=2`；澳门静态轮廓中心穿透命中广东交互 path 沿用负责人裁决产品不改，探针仍记录 `广东省994 万元`。
- **观察项/未覆盖（非缺陷，不阻断）**：Edge 按负责人确认跳过；按 diff 风险定点复测，未重跑全量 30 规格、`LIVE_MAP` 与全量 `./mvnw -q verify`（后端/迁移 0 改动，分别沿用 round4/round6/round2 证据，全量回归交 GitHub CI）；未做生产部署、未 push/合入/清理 Worktree。

## 5. AC-01～11 与 P1-1/P1-3/P2-1/P2-2 回归
- **AC-01/02/03/04/05/06/08/11**：本轮产品代码 0 改动，维持 PASS（沿用 round4/6 实跑与 API 证据；本轮 SESSION `revenue-cockpit` 与 LOCAL `lifecycle`/`revenue`/`production` 冒烟通过）。
- **AC-07**：`/projects` 4 指标卡+4 阶段卡、`/revenue` 6 指标卡/筛选/表格顺序与数值无回退（探针几何+KPI 断言通过）；指标卡权限与列表/导出 Scope 沿用 round4/5 API 证据。
- **AC-09**：本轮正式关闭——`project-ui-layout` desktop+Chrome+Firefox 全过（L86 海南 4 环、L108 主地图 SVG、`>=2`），探针双浏览器 34 标签/5 callout/0 重叠/3 个 `.is-static` 属性与不激活/2 个非重叠轮廓读数不变。
- **AC-10**：本轮实跑 `lifecycle`（五类导入深链接单一浮窗与关闭回列表）、`ledger-details-and-anchored-filters`（7 用例）、`revenue`（11 用例）、`production`（4 用例）、`project-list-viewport`（七列表）与 SESSION `logout-resume`（Chrome+Firefox 矩阵）全过，维持 PASS。
- **P1-1/P1-3/P2-1/P2-2 回归**：P1-1 由 `lifecycle:152`、`ledger-details` 与 `import-route-modal`/`modal-cancel-boundary` node 测试复验；P1-3 沿用 round4/5 13 类 IT 与本轮 `./mvnw -q test` 52 类/142 通过；P2-1/P2-2 沿用 round4/5 证据，本轮前端构建/探针无回归。

## 6. 机械门禁
- `bash scripts/check-high-risk.sh` → 原样单行见顶部，exit 0；`bash scripts/check-doc-budget.sh docs/spec/features/2026-12-cockpit-ledger-ux-upgrade` 通过；`git diff --check` 通过；`cd frontend && npm run format:check && npm run build` exit 0；离线零公网 CDN 扫描通过；7 个 node 脚本 exit 0（`logs/mechanical-gates-r7.log`、`logs/frontend-gates-r7.log`、`logs/frontend-node-r7.log`、`logs/offline-scan-r7.log`）。

## 7. 高危迁移影响与回滚建议确认
- 本轮 `9de6750..eaf1740`、round6 `4f3fec5..9de6750` 及前几轮的 `src/`、`db/migration` 均 0 行改动，V84 sha256 与 round3~6 一致；HIGH_RISK 命中为既有 `03-schema.sql`/V84 与 e2e/tests 路径含 `filter`/`session` 的正则误报，无新增生产权限或迁移风险。
- 沿用首轮/2 轮 V84 影响与回滚建议：V84 新增 `co_creation_benchmark NOT NULL DEFAULT FALSE`、停用旧 41 项并新增 P01～P09、存量 `industry_code` 归 P09、历史快照不回刷；权限键 `capability.gewu:edit`→`capability.gewu_devices:edit`、全国聚合例外与排产 Scope 保持。回滚建议：发布前全量逻辑备份；DB 优先恢复备份（或手工恢复旧字典 enabled/项目原 `industry_code`、DROP 新列并核对 Flyway history）；权限回退恢复 GewuArchiveService 权限键并撤销聚合例外；历史快照无需回滚。

## 8. 证据路径与未覆盖项（主仓库，不入 Git）
- 根目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round7/`（`logs/` 全部 helper/门禁/探针日志、`screenshots/` 26 张 `r7-layout-*.png` 与 `r7-map-static-*.png`、`layout-probe-empty.json`、`layout-probe-data.json`、`layout-probe-summary-r7.txt`、`e2e-summary-r7.txt`、`scripts/`）；round6 报告留档 `../05-qa-report-round6.md`。
- 官方 helper 运行目录（`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/`）：`run-71ynHZcf`、`run-HgQKeyrl`、`run-J52rzPw5`、`run-4PoKVoKd`。
- 未覆盖项：Edge（负责人确认跳过）；LIVE_MAP（沿用 round4 真实边界 2/2）；全量 `./mvnw -q verify`（后端/迁移 0 改动，沿用 round2 259 IT）；全量 30 规格（按 diff 风险定点复测，其余未改动且已通过项沿用前轮证据，全量回归交 GitHub CI）；未做生产部署、未 push/合入/清理 Worktree；未改动业务/前端/测试/样式/迁移源码（仅本地提交本报告）。
