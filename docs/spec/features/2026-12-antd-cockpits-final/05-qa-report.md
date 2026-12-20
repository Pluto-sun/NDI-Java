# 测试验收报告（05-qa-report）

- **测试轮次**：第 4 轮（特批返修后独立黑盒复测）
- **冻结 HEAD**：`0fb5dc7bd9aebff154ec2c99264590579e8dec97`
- **验收结论**：**【验收不通过】**（P0 清零，视觉矩阵、无拦截真实 31 省地图、`SESSION` 与 `gewu-cockpit-link` 均通过；但 `DEF-05` 因 `antd-helpers.ts` 改写引发大面积回归、`DEF-06` 草稿恢复与刷新仍失败、`DEF-07` 被 `DEF-05` 提前阻断未达 `advance()` 阶段，共 3 项 P1 阻断合入）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/map-stage-filter.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/workbench/DashboardFilters.tsx, DEPS:frontend/package.json`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-cockpits-final/qa-artifacts/`
- **可复用脚本**：`qa-artifacts/qa_static_audit.mjs`、`qa-artifacts/r4_cockpits_matrix_and_live_map_audit.mjs`

## 1. 四轮分项验证矩阵（实测 / 沿用 / 未验）
| 验证维度 | 类型 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :---: | :--- |
| 静态清零与构建单测（四扫描 / 离线零 CDN / `format:check && build` / `*.unit.mts`） | 实测 | PASS | `r4_static_audit_result.json` 零回归；构建 exit 0；前端单测 8/8 PASS |
| 双浏览器 × 三视口 × 双主题视觉矩阵 + Portal + 无拦截真实中国 31 省地图（`NDI_E2E_LIVE_MAP=1`） | 实测 | PASS | 38/38 全绿（`Failures: 0`）：四驾驶舱双主题、三视口侧栏可达与真实 31 省地图均无退化；证据 `verify-ndi-java/run-K3XTayNq`、`qa-artifacts/r4-screenshots/`、`qa-artifacts/r4_cockpits_matrix_result.json` |
| `LOCAL_ACTOR` 11 项核心与共享助手代表规格（Chrome 独立分库） | 实测 | FAIL | 15 passed / 17 failed（`verify-ndi-java/run-JK9ME7iX`）：`gewu-cockpit-link`、`antd-overlays:4/18`、`design-changes:15`、`lifecycle:298`、`pack1-antd-health`、`read-only-documents`、`recent-activities`、`revenue-category-and-month-filter` 及 `revenue` 3 例通过；17 项失败归因 `DEF-05`（15 处）与 `DEF-06`（2 处） |
| `LOCAL_ACTOR` 11 项核心与共享助手代表规格（Firefox 独立分库） | 实测 | FAIL | 15 passed / 17 failed（`verify-ndi-java/run-NgfXZgOs`）：与 Chrome 呈现完全一致的 17 项失败，`lifecycle:72` 在创建阶段即被 `DEF-05` 阻断 |
| `SESSION` 4 项鉴权与驾驶舱规格（Chrome + Firefox 独立分库） | 实测 | PASS | Chrome 6/6（`verify-ndi-java/run-V33Vw3ER`）、Firefox 6/6（`verify-ndi-java/run-42jd2lb9`）全通过 |
| 未改动域前轮全绿规格（`wangwu-cockpit`、`scheduling-cockpit`、`revenue-cockpit`、`pack2-antd-health`、`module-dashboards` 及首轮其余 8 份） | 沿用 | PASS | 本轮 diff 仅涉及 2 个前端源码与 6 个 E2E 文件，沿用二轮 `run-UjujxOQW`/`run-jUTesNLa` 及首轮 `run-UdljcE7p` 证据 |

- **未验项说明**：纯前端零后端改动，未跑全量后端 `*IT`；Edge 未纳入（PRD 要求 Chrome + Firefox）；`01b-ui-spec.md` 与 `ui-preview/` 因跳过 UI 阶段不存在（N/A）。

## 2. 缺陷闭环状态与 AC-01 至 AC-08 汇总
| 缺陷 / AC | 四轮状态 | 复测依据 |
| :--- | :---: | :--- |
| `DEF-05`（P1） | 未闭环（回归） | `gewu-cockpit-link` 双浏览器已全绿；但 `antd-helpers.ts:198` 新增 `.ant-select-selection-item` 断言不兼容 Antd 6 单选 DOM，导致 13 条既有/待验用例全线失败，新增 `antd-overlays:38`（`搜索=true/false`）在 `:144` 也双浏览器失败；`ProjectPeoplePanel` 与 `revenue:109` 因前置 Select 失败未能到达断言行 |
| `DEF-06`（P1） | 未闭环 | 双浏览器 `design-changes.spec.ts:174`（第 220 行详情往返）与新增 `design-changes.spec.ts:249`（第 257 行 `reload()` 后）均丢失未查询草稿，实收已应用值 |
| `DEF-07`（P1） | 被阻断（未闭环） | 双浏览器 `lifecycle.spec.ts:72` 在第 130 行创建项目选行业时即被 `antd-helpers.ts:198` 阻断，未能进入 `switchActor`/`advance()` 阶段，无法产出有效阶段推进 `local-actor-timeline` 区分 401 与抽屉挂载问题 |
| AC-01 / 02 / 03 / 05 / 06 / 07 | PASS | 依赖离线合规、双主题与 Logo 视觉、无拦截真实 31 省地图、大文件拆解、旧资产清零与四项静态扫描均通过 |
| AC-04 / AC-08 | FAIL | 受 `DEF-05`、`DEF-06`、`DEF-07` 阻断，双浏览器回归未清零 |

## 3. 残余及新发缺陷清单（3 项 P1 阻断合入）
- **`DEF-05` [P1] `[测试助手回归 / 阻断大面积 E2E]` `antd-helpers.ts` Select 断言不兼容 Antd 6 及新单测失败**
  - **复现与实际**：① `antd-helpers.ts:196-198` 断言 `select.locator('.ant-select-selection-item').filter({ hasText: optionLabel }).toHaveCount(1)`，Antd 6 单选 Select 无此 class，致 Chrome/Firefox 的 `attribution-workbench`、`design-changes:81`、`lifecycle:72`、`revenue`（9 条）、`workbench` 共 13 条用例全线超时（预期 1 实收 0）；② 新增 `antd-overlays.spec.ts:38`（`搜索=true/false`）在 `antd-helpers.ts:144` 报 `aria-expanded` 预期 `"true"` 实收 `"false"` 双浏览器失败。
  - **影响**：阻断 `DEF-05` 残余项（`ProjectPeoplePanel`、`revenue` 卡片）及 `DEF-07` 复测，且导致大量原本通过的回归用例回退。
  - **证据**：`verify-ndi-java/run-JK9ME7iX`、`run-NgfXZgOs`、`qa-artifacts/r4-logs/`。
- **`DEF-06` [P1] `[前端状态缺陷未修复]` 项目列表未查询草稿在详情往返与刷新后仍丢失**
  - **复现与实际**：Chrome/Firefox 执行 `design-changes.spec.ts:174`（第 220 行，预期 `${prefix}-未查询` 实收 `${prefix}`）与 `design-changes.spec.ts:249`（第 257 行 `page.reload()` 后，预期 `账号 A 未查询` 实收 `${prefix}`）均失败；`useProjectQuery.ts` 未在草稿变更时同步写入 `sessionStorage`。
  - **证据**：`verify-ndi-java/run-JK9ME7iX`、`run-NgfXZgOs`。
- **`DEF-07` [P1] `[被 DEF-05 阻断未闭环]` `lifecycle` 推进阶段及 Firefox 401/抽屉定责未完成**
  - **复现与实际**：Chrome/Firefox `lifecycle.spec.ts:72` 均在第 130 行选 `所属行业=装备` 时失败于 `antd-helpers.ts:198`，未触发 `switchActor`/`advance()`，无推进阶段 `local-actor-timeline` 数据；需修复 `DEF-05` 后复跑定责。
  - **证据**：`verify-ndi-java/run-JK9ME7iX`、`run-NgfXZgOs`。
