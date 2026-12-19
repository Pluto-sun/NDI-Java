# 测试验收报告（05-qa-report）

- **测试轮次**：第 3 轮（二轮返修后独立黑盒复测）
- **冻结 HEAD**：`e9e076506eac4264ad261a093ede774bbb324053`
- **验收结论**：**【验收不通过】**（P0 清零，`DEF-01` 产品布局、`DEF-03` 及无拦截真实 31 省地图均已通过，但仍存 3 项 P1：`DEF-05` 残余、`DEF-06` 列表草稿丢失回归、`DEF-07` Firefox `lifecycle` 主链路失败）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/map-stage-filter.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/workbench/DashboardFilters.tsx, DEPS:frontend/package.json`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-cockpits-final/qa-artifacts/`
- **可复用脚本**：`qa-artifacts/qa_static_audit.mjs`、`qa-artifacts/r3_cockpits_matrix_and_live_map_audit.mjs`

## 1. 三轮分项验证矩阵（实测 / 沿用 / 未验）
| 验证维度 | 类型 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :---: | :--- |
| 静态清零与构建单测（四扫描 / 离线零 CDN / `format:check && build` / `*.unit.mts`） | 实测 | PASS | `r3_static_audit_result.json` 零回归；构建 exit 0；前端单测 8/8 PASS |
| 双浏览器 × 三视口 × 双主题视觉矩阵 + DEF-01 Portal + 无拦截真实中国 31 省地图（`NDI_E2E_LIVE_MAP=1`） | 实测 | PASS | 38/38 全绿（`Failures: 0`）：四驾驶舱双主题、DEF-01 三视口菜单可达、真实 31 省地图（34 省级命名/缩放/点击联动/港澳台静默）均无退化；证据 `verify-ndi-java/run-ylYnGj11`、`qa-artifacts/r3-screenshots/` |
| `LOCAL_ACTOR` 11 项核心与共享助手代表规格（Chrome 独立分库） | 实测 | FAIL | 25 passed / 4 failed（证据 `verify-ndi-java/run-S8mb8RRH`）：`antd-overlays`、`workbench`、`recent-activities`、`attribution-workbench`、`design-changes:14`、`revenue:164`、`lifecycle`、`pack1-antd-health`、`read-only-documents`、`revenue-category-and-month-filter` 全通过；4 项失败归因 `DEF-05`、`DEF-06` |
| `LOCAL_ACTOR` 11 项核心与共享助手代表规格（Firefox 独立分库） | 实测 | FAIL | 24 passed / 5 failed（证据 `verify-ndi-java/run-xkVVruJJ`）：失败覆盖 `DEF-05`（3 处）、`DEF-06`、`DEF-07` |
| `SESSION` 4 项鉴权与驾驶舱规格（Chrome + Firefox 独立分库） | 实测 | PASS | Chrome 6/6（`verify-ndi-java/run-XOngMWao`）、Firefox 6/6（`verify-ndi-java/run-KnRkQ8oj`）全通过 |
| 未改动域前轮全绿规格（`wangwu-cockpit`、`scheduling-cockpit`、`revenue-cockpit`、`pack2-antd-health`、`module-dashboards` 及首轮其余 8 份） | 沿用 | PASS | 本轮 diff 仅涉及 5 个前端源码与 6 个 E2E 文件，沿用二轮 `run-UjujxOQW`/`run-jUTesNLa` 及首轮 `run-UdljcE7p` 证据 |

- **未验项说明**：纯前端零后端改动，未跑全量后端 `*IT`；Edge 浏览器未纳入（PRD 要求 Chrome + Firefox）；`01b-ui-spec.md` 与 `ui-preview/` 因跳过 UI 阶段不存在（N/A）。

## 2. 缺陷闭环、真实地图核验与 AC-01 至 AC-08 结论
| 缺陷 / AC | 三轮状态 | 复测依据 |
| :--- | :---: | :--- |
| `DEF-01`（原残余 P1） | 产品已关闭 | `CockpitLink` Portal 提示修复生效，Chrome/Firefox × 三视口（`1440×1000`/`1440×850`/`1280×720`）侧栏菜单零裁切（6/6 PASS），`gewu-cockpit-link:51` 已通过；该 spec 第 56 行旧菜单名断言归入 `DEF-05` |
| `DEF-03`（P1） | 已关闭 | `DetailDrawer` 显式 `aria-label="项目详情"` 生效，`workbench` 与 `recent-activities` 双浏览器全通过 |
| `DEF-05`（P1） | 未闭环 | 关闭助手 `antd-overlays`、地图合成三省 `design-changes:14` 与 `revenue:164` 已通过；但暴露 4 处残余（见下） |
| 无拦截真实中国 31 省地图 | PASS | `NDI_E2E_LIVE_MAP=1` 下无前端 route 拦截，Chrome/Firefox 均拉取 35 特征/34 省级命名，渲染/缩放/广东联动/港澳台静默/双主题正常 |
| AC-01 / 02 / 03 / 05 / 06 / 07 | PASS | 依赖离线合规、双主题与 Logo 视觉、真实 31 省地图、大文件拆解、旧资产清零与 4 项静态扫描全通过 |
| AC-04 / AC-08 | FAIL | 受 `DEF-05`、`DEF-06`、`DEF-07` 阻断，双浏览器回归未清零 |

## 3. 当前未关闭与新发缺陷清单（3 项 P1 阻断合入）
- **`DEF-05` [P1] `[测试助手与 E2E/无障碍细节未清零]` 4 处定位/无障碍残余阻断双浏览器全绿**
  - **复现与实际**：① `antd-helpers.ts:186` `selectAntdOption` 按 `ArrowDown` 后轮询 `aria-activedescendant` 仍停留在 `*_list_0` 超时，致 Chrome `design-changes:127` 与 `revenue:104` 失败；② `ProjectPeoplePanel` 仅给 `TeamOutlined` 加了 `aria-hidden`，同文件 `PlusOutlined` 未加致按钮可访问名为 `"plus 添加负责人"`，Firefox `design-changes:145` 超时；③ `RevenueDetailPage` 将 `当前生效认定` 改为 Card `title` 内 `span[role=heading]`，致 `revenue:109` 的 `.locator('..')` 指向 `.ant-card-head-title` 而非整卡，Firefox 断言 `尚无生效认定` 失败；④ `gewu-cockpit-link:56` 双浏览器仍断言旧侧栏名 `排产驾驶舱`（实际为 `工业三化排产驾驶舱`）。
  - **证据**：`verify-ndi-java/run-S8mb8RRH`、`run-xkVVruJJ`。
- **`DEF-06` [P1] `[前端状态回归]` 项目列表进入详情后返回，未查询输入草稿丢失**
  - **复现**：Chrome/Firefox 执行 `design-changes.spec.ts:170`（`列表详情往返保留已应用条件、第二页及未查询输入草稿`），第 216 行失败。
  - **预期 vs 实际**：预期返回列表后 `项目名称` 筛选框保留未查询草稿 `${prefix}-未查询`；实际收到已应用值 `${prefix}`。
  - **证据**：`verify-ndi-java/run-S8mb8RRH`、`run-xkVVruJJ`。
- **`DEF-07` [P1] `[Firefox 主链路失败]` `lifecycle` 推进阶段时项目详情抽屉不可见**
  - **复现**：Firefox 执行 `lifecycle.spec.ts:37`（`advance()` 第 86 行，`getByTestId('project-detail-drawer')` 超时不可见；Chrome 同用例通过）。
  - **证据**：`verify-ndi-java/run-xkVVruJJ`。
