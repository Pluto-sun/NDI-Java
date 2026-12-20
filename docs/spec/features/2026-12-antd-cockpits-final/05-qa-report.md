# 测试验收报告（05-qa-report）

- **测试轮次**：第 5 轮（定向返修后独立黑盒复测）
- **冻结 HEAD**：`d190e2467f50669e348829b7a546ac30f7d3575f`
- **验收结论**：**【验收通过】**（P0/P1 清零：`DEF-05`、`DEF-06`（含快速查询核查）、`DEF-07` 全部闭环；双浏览器单批 11 规格 32/32 全绿，三视口双主题与无拦截真实 31 省地图 38/38 全绿，双浏览器真实 `SESSION` 6/6 全绿，AC-01～AC-08 全通过）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/map-stage-filter.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/features/workbench/DashboardFilters.tsx, AUTH/SEC:frontend/src/shared/ui/FilterForm.tsx, DEPS:frontend/package.json`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-cockpits-final/qa-artifacts/`（及各次独立运行目录 `verify-ndi-java/run-*`）
- **可复用脚本**：`qa-artifacts/qa_static_audit.mjs`、`qa-artifacts/r5_cockpits_matrix_and_live_map_audit.mjs`、`qa-artifacts/r5_quick_query_probe.mjs`

## 1. 五轮分项验证矩阵（实测 / 沿用 / 未验）
| 验证维度 | 类型 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :---: | :--- |
| 静态清零与构建单测（四扫描 / 离线零 CDN / `format:check && build` / `*.unit.mts`） | 实测 | PASS | `r5_static_audit_result.json` 零回归（`echarts ^6.1.0`、零 TanStack、零公网资源、零超 350 行改动 TSX）；构建 exit 0（`r5-logs/frontend-build-unit.log`）；前端单测 8/8 PASS |
| `LOCAL_ACTOR` 11 规格 32 项单批复测（Chrome 独立分库） | 实测 | PASS | 32 passed / 0 failed（`verify-ndi-java/run-Fx8bsVp5`、`r5-logs/chrome-11specs.log`） |
| `LOCAL_ACTOR` 11 规格 32 项单批复测（Firefox 独立分库） | 实测 | PASS | 32 passed / 0 failed（`verify-ndi-java/run-Knk4b4LI`、`r5-logs/firefox-11specs.log`） |
| `DEF-06` 快速查询专项探针（Chrome + Firefox，输入后直接点查询） | 实测 | PASS | 10/10 场景全通过（冷启动直点、连续极速 fill/键入直点×3、重置后直点，URL 与 `/api/v1/projects` 均 0 丢参；`verify-ndi-java/run-krJr2SZK`、`r5_quick_query_probe_result.json`） |
| 双浏览器 × 三视口 × 双主题视觉矩阵 + Portal + 无拦截真实 31 省地图（`NDI_E2E_LIVE_MAP=1`） | 实测 | PASS | 38/38 全绿（`Failures: 0`）：`1440×1000`/`1440×850`/`1280×720` 四驾驶舱双主题、侧栏可达与真实 31 省地图均通过；证据 `verify-ndi-java/run-DusSoq4v`、`r5-screenshots/`、`r5_cockpits_matrix_result.json` |
| `SESSION` 4 项鉴权与驾驶舱核心规格（Chrome + Firefox 独立分库） | 实测 | PASS | Chrome 6/6（`verify-ndi-java/run-1c8P8hDg`）、Firefox 6/6（`verify-ndi-java/run-Icb3Ics1`）全通过，无回归 |
| 未改动域前轮全绿规格（`wangwu-cockpit`、`scheduling-cockpit`、`revenue-cockpit`、`pack2-antd-health`、`module-dashboards` 及首轮其余 8 份） | 沿用 | PASS | 本轮 diff 仅涉及 3 份前端源码与 4 份 E2E 文件，沿用二轮 `run-UjujxOQW`/`run-jUTesNLa` 及首轮 `run-UdljcE7p` 证据 |

- **未验项说明**：纯前端零 Java 变更，未跑全量后端 `*IT`；Edge 未纳入（PRD 要求 Chrome + Firefox）；`01b-ui-spec.md` 与 `ui-preview/` 因跳过 UI 阶段不存在（N/A）。

## 2. 缺陷闭环状态与 AC-01 至 AC-08 汇总
| 缺陷 / AC | 五轮状态 | 复测依据 |
| :--- | :---: | :--- |
| `DEF-05`（P1） | 已闭环（PASS） | 公共 `antd-helpers.ts` 兼容 Antd 6 单/多选与关联浮层；`antd-overlays`（4/4）、`revenue`（12/12，含审批页签与抽屉）、`gewu-cockpit-link`、`ProjectPeoplePanel` 等 11 规格 32 项双浏览器单批全绿 |
| `DEF-06`（P1） | 已闭环（PASS） | `design-changes` 21 条分页第二页精确 1 条、详情往返、刷新与 A/B 账号隔离及重置清缓存双浏览器全绿；专项探针实测输入后直接点查询（冷启动/热态/重置后）双浏览器 10/10 场景 0 丢参 |
| `DEF-07`（P1） | 已闭环（PASS） | `lifecycle` 解除阻断后双浏览器全绿；提取 Chrome/Firefox `local-actor-timeline`（`r5-logs/{chrome,firefox}-local-actor-timeline.json`），均记录 252 事件、0 个 401、5 次 `drawer-ready`（BIDDING/SIGNED/COLLECTION/SIGNED/COLLECTION） |
| AC-01～AC-08 | ALL PASS | 离线零 CDN 与依赖合规（AC-01）、双主题视觉与三视口布局（AC-02）、无拦截真实 31 省地图（AC-03）、双浏览器功能与 SESSION 回归全绿（AC-04/08）、大文件拆解与旧资产清零及四扫描（AC-05/06/07）全部达标 |

## 3. 残余及新发缺陷清单
- **P0/P1 清零**，无残余或新发阻断缺陷。
