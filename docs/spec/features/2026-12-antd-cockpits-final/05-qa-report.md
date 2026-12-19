# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（首轮返修后独立黑盒复测）
- **冻结 HEAD**：`d8c8353f6a110cbfa01503e0402fc2f82e7e9f9f`
- **验收结论**：**【验收不通过】**（原 P0 Logo 遮挡与 P1 `DEF-02`/`DEF-04` 已关闭，但仍存 3 项未闭环 P1：`DEF-01` 残余、`DEF-03`、`DEF-05`）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/map-stage-filter.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/workbench/DashboardFilters.tsx, DEPS:frontend/package.json`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-cockpits-final/qa-artifacts/`
- **可复用脚本**：`qa-artifacts/qa_static_audit.mjs`、`qa-artifacts/r2_cockpits_matrix_audit.mjs`

## 1. 二轮分项验证矩阵（实测 / 沿用 / 未验）
| 验证维度 | 类型 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :---: | :--- |
| 静态清零与构建单测（四扫描 / 离线零 CDN / `format:check && build` / `ledger-height`） | 实测 | PASS | `r2_static_audit_result.json` 零回归（仅 3 处历史空目录无 SVG）；构建与单测 exit 0 |
| 双浏览器 × 三视口 × 双主题视觉矩阵（Chrome + Firefox × `1440×1000`/`1440×850`/`1280×720`） | 实测 | PASS | 30/30 全绿（`Failures: 0`），`BrandLogo` 尺寸恢复正常、深色无白卡、零 Antd 废弃警告；证据 `verify-ndi-java/run-sDyhciIo`、`qa-artifacts/r2-screenshots/` |
| `LOCAL_ACTOR` 12 项核心与公共代表规格（Chrome 独立分库） | 实测 | FAIL | 31 passed / 8 failed（证据 `verify-ndi-java/run-UjujxOQW`）：`wangwu-cockpit`、`recent-activities`、`scheduling-cockpit`、`revenue-cockpit`、`pack1/2-antd-health`、`module-dashboards` 全通过；8 项失败归因于 `DEF-01` 残余、`DEF-03`、`DEF-05` |
| `LOCAL_ACTOR` 12 项核心与公共代表规格（Firefox 独立分库） | 实测 | FAIL | 31 passed / 8 failed（证据 `verify-ndi-java/run-jUTesNLa`）：独立分库消除首轮同库串扰，通过/失败清单与 Chrome 完全对称 |
| `SESSION` 4 项鉴权与驾驶舱规格（Chrome + Firefox 独立分库交叉验证） | 实测 | PASS | Chrome 6/6（`verify-ndi-java/run-4h3oiyc2`）、Firefox 6/6（`verify-ndi-java/run-1vFo1Ofl`）全通过，覆盖 `logout-resume`、`scheduling-cockpit`、`revenue-cockpit`、`column-order` |
| 未改动域首轮已通过规格（其余 8 份首轮双浏览器全绿 E2E） | 沿用 | PASS | 本轮 diff 仅涉及 6 个前端源码文件与 8 个 E2E 文件，沿用首轮 `verify-ndi-java/run-UdljcE7p` 证据 |

- **未验项说明**：纯前端零后端改动，未跑全量后端 `*IT`；Edge 浏览器未纳入（PRD 要求 Chrome + Firefox）；`01b-ui-spec.md` 与 `ui-preview/` 因跳过 UI 阶段不存在（N/A）。

## 2. 首轮缺陷逐条闭环与 AC-01 至 AC-08 结论
| 缺陷 / AC | 二轮状态 | 复测依据 |
| :--- | :---: | :--- |
| `DEF-01`（原 P0→残余 P1） | 未闭环 | `BrandLogo` 尺寸与主内容遮挡已彻底修复（视觉矩阵 30/30 通过），但 `gewu-cockpit-link.spec.ts:51` 双浏览器仍失败（弹窗被阻后侧栏提示将链接挤出裁切区） |
| `DEF-02`（P1） | 已关闭 | 万悟驾驶舱改用 `components.ExpandIcon`，视觉矩阵、`wangwu-cockpit`、`pack2-antd-health` 零废弃警告 |
| `DEF-03`（P1） | 未闭环 | `recent-activities` 双浏览器已通过；但 `workbench.spec.ts:90` 双浏览器仍失败（Drawer `aria-labelledby` 覆盖 `aria-label="项目详情"`） |
| `DEF-04`（P1） | 已关闭 | `scheduling-cockpit`、`revenue-cockpit`、`wangwu-cockpit`、`module-dashboards` 双浏览器独立分库全通过 |
| `DEF-05`（P1） | 未闭环 | `session/logout-resume` 双浏览器已通过；但 `antd-helpers:477`、`antd-overlays:16`、`revenue:79/158`、`design-changes`（3 条）双浏览器仍失败 |
| AC-01 / 02 / 03 / 05 / 06 / 07 | PASS | 依赖离线合规、双主题与 Logo 视觉、31 省防重叠、大文件拆解、旧资产清零与 4 项静态扫描全部通过 |
| AC-04 / AC-08 | FAIL | 受未闭环缺陷 `DEF-01`（残余）、`DEF-03`、`DEF-05` 阻断，双浏览器回归未清零 |

## 3. 当前未关闭缺陷清单（3 项 P1 阻断合入）
- **`DEF-01` [P1] `[视觉/布局残余]` 侧栏格物入口触发弹窗拦截提示后，原入口链接被固定高度菜单项裁切出视口**
  - **复现**：Chrome/Firefox 执行 `gewu-cockpit-link.spec.ts:51`（`window.open = () => null` 点击格物入口后校验 `toBeInViewport()`）。
  - **预期 vs 实际**：预期提示展示不影响侧栏入口可见性；实际「浏览器阻止了新标签页。」内联渲染在固定高度 Antd Menu 项内，将 `<a href="/external/gewu/">格物能力指标驾驶舱</a>` 顶出可见区（`viewport ratio 0`）。
  - **证据**：`verify-ndi-java/run-UjujxOQW`、`run-jUTesNLa`（`gewu-cockpit-link-.../test-failed-1.png`）。
- **`DEF-03` [P1] `[前端语义缺陷]` `DetailDrawer` 的 `aria-label="项目详情"` 被 Antd 6 Drawer 自带 `aria-labelledby` 覆盖**
  - **复现**：Chrome/Firefox 执行 `workbench.spec.ts:90`。
  - **预期 vs 实际**：预期 `getByRole('dialog', { name: '项目详情', exact: true })` 命中项目详情抽屉；实际无障碍树中 dialog 名称被 `aria-labelledby` 解析为项目标题（如 `动态-... 方案交流 NDI-...`），致元素未找到超时。
  - **证据**：`verify-ndi-java/run-UjujxOQW`、`run-jUTesNLa`（`workbench-.../error-context.md`）。
- **`DEF-05` [P1] `[测试助手与 E2E 回归未清零]` 关闭弹窗助手 `elementHandle()` 超时，且 `revenue` / `design-changes` 定位残余**
  - **复现**：Chrome/Firefox 执行 `antd-overlays.spec.ts:16`、`revenue.spec.ts:79,158`、`design-changes.spec.ts:14,79,169`。
  - **预期 vs 实际**：预期全部通过；实际 ① `antd-helpers.ts:477` `layer.elementHandle()` 在退出动画/locator handler 拦截下阻塞 10s 超时（致 `antd-overlays:16` 双浏览器与 `revenue:79` Chrome 失败）；② `revenue:158` 仍断言旧 `table.personalized-table`（双浏览器），`revenue:79` Firefox 报 `heading '当前生效认定'` 未找到；③ `design-changes` 3 条分别在地图 `/^广东省/`、`配置人员` 按钮、`table[name='项目清单']` 超时。
  - **证据**：`verify-ndi-java/run-UjujxOQW`、`run-jUTesNLa`。

## 4. 本轮已关闭历史缺陷
- **`DEF-01`（原 P0 主干部分）**：全站侧栏 `BrandLogo` 尺寸溢出与主内容遮挡已彻底修复（残余弹窗拦截态菜单裁切降级为 P1 留单跟踪）。
- **`DEF-02`（P1）**：万悟驾驶舱 `expandable.expandIcon` 废弃警告已清零。
- **`DEF-04`（P1）**：排产年份选择、图表唯一 `img` 语义、计收 sticky 滚动与万悟刷新按钮交互全部闭环。
