# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立黑盒首次终验）
- **冻结 HEAD**：`1d34fbe26f5dbaf22810ebe0ef4f7968df832692`
- **验收结论**：**【验收不通过】**（存在 1 项 P0 视觉阻断与 4 项 P1 缺陷）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/map-stage-filter.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/workbench/DashboardFilters.tsx, DEPS:frontend/package.json`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-cockpits-final/qa-artifacts/`
- **可复用脚本**：`qa-artifacts/qa_static_audit.mjs`、`qa-artifacts/qa_cockpits_matrix_audit.mjs`

## 1. 四层验证矩阵与浏览器 × 视口覆盖
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 静态清零与交付合规（`offline` 零 CDN / 四扫描 / 构建） | PASS | `format:check && build`、`ledger-height.test.mjs` 通过；`qa_static_audit_result.json` 零残留（3 处空目录无 SVG） |
| 双浏览器 × 三视口视觉与双主题矩阵（Chrome + Firefox × `1440×1000`/`1440×850`/`1280×720`） | FAIL | 30 项矩阵检查中 4 驾驶舱双主题切换、ECharts 渲染、万悟四卡只读、无整页横滚通过；但全站侧栏 Logo 溢出（`DEF-01`）且 `/workbench/wangwu` 全 6 组合报 Antd 6 废弃错误（`DEF-02`）；证据 `verify-ndi-java/run-AoZPEJCv` 与 `qa-artifacts/screenshots/` |
| `LOCAL_ACTOR` 核心与驾驶舱 E2E（20 规格 × Chrome/Firefox） | FAIL | 68 通过 / 32 失败（证据 `verify-ndi-java/run-UdljcE7p`）；剔除同库二次写入导致的 5 条 Firefox 串扰后，余 27 条失败归因于 `DEF-01`~`DEF-05` |
| `SESSION` 鉴权与驾驶舱/列偏好 E2E（Chromium `1440×850`） | FAIL | 5 通过 / 1 失败（证据 `verify-ndi-java/run-3OrVY2QX`）：`column-order`、`revenue-cockpit`、`scheduling-cockpit` 通过；`logout-resume` 第 1 条失败于 `DEF-05` |

- **未验项说明**：本次纯前端零后端改动，按任务未跑全量后端 `*IT`；Edge 浏览器未纳入本轮（PRD 要求 Chrome + Firefox）；`SESSION` 模式仅在 Chromium desktop 跑完 4 个核心规格，待 P0/P1 修复后复测补齐 Firefox 交叉验证；`01b-ui-spec.md` 与 `ui-preview/` 因跳过 UI 阶段不存在（N/A）。

## 2. AC-01 至 AC-08 逐条结论
| AC | 结论 | 依据 |
| :--- | :---: | :--- |
| AC-01 依赖与离线合规 | PASS | `echarts@^6.1.0` 已装，`@tanstack/react-table` 已从 pkg/lock 清除；离线零 CDN/商业字体 |
| AC-02 双主题与商用 BI 视觉 | FAIL | 4 驾驶舱浅/深色切换无黑底白卡，但 `DEF-01` 侧栏 Logo 失控覆盖工作台顶部与筛选区 |
| AC-03 核心组件与 31 省防重叠 | PASS | 顶部 `Statistic`、ECharts 与 31 省 `dataZoom`、底部紧凑表在三视口渲染完整且无整页横滚 |
| AC-04 业务与权限等价 | FAIL | 受 `DEF-01` 格物入口出视口、`DEF-03` 动态/详情交互及 `DEF-04` 驾驶舱规格失败阻断 |
| AC-05 大文件强制拆解 | PASS | 目标 4 文件为 279/81/120/122 行；全部变更 `.tsx` 均 ≤ 300 行 |
| AC-06 旧 CSS 与废弃资产清零 | PASS | 旧 CSS、旧组件及 26 个 SVG 已清除，`index.css` 29 行，`main.tsx` 无 `styles.css` |
| AC-07 全站 4 项机械扫描 | PASS | 行数、原生控件/锁屏、跨 feature/反引/裸 fetch、旧残留四项全为 0 |
| AC-08 构建与双浏览器终验 | FAIL | 构建通过，但存在 Antd 6 废弃警告（`DEF-02`）与多条 E2E 失败（`DEF-01`/`03`/`04`/`05`） |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **`DEF-01` [P0] `[视觉偏移]` 全站侧栏 `BrandLogo` 失去尺寸约束，巨大未缩放 Logo 溢出覆盖主内容区并将侧栏菜单顶出视口**
  - **复现**：任意账号访问 `/workbench` 或 `/projects`（Chrome/Firefox × 三视口全复现）。
  - **预期 vs 实际**：预期 Logo 规范适配侧栏宽度且菜单首屏可见；实际删 `styles.css` 后 `shared/ui/BrandLogo` SVG 按原始超大尺寸渲染，遮挡工作台筛选栏与内容区，并把侧栏「格物能力指标驾驶舱」顶出视口（直接致 `gewu-cockpit-link.spec.ts` `toBeInViewport()` 失败，ratio=0）。
  - **证据**：`qa-artifacts/screenshots/chrome-1440x1000-workbench-light.png`、`firefox-1440x850-workbench-light.png`、`chrome-1280x720-projects-table.png`。
- **`DEF-02` [P1] `[前端逻辑缺陷]` 万悟驾驶舱明细表使用 Antd 6 已废弃 `expandable.expandIcon`**
  - **复现**：访问 `/workbench/wangwu`（Chrome/Firefox 三视口及 `pack2-antd-health.spec.ts` 全复现）。
  - **预期 vs 实际**：预期零 Antd 6 废弃警告；实际 `WangwuPanels.tsx:68` 触发 `[error] Warning: [antd: Table] expandable.expandIcon is deprecated. Please use components.ExpandIcon instead.`。
  - **证据**：`qa-artifacts/qa_cockpits_matrix_result.json`、`verify-ndi-java/run-UdljcE7p`。
- **`DEF-03` [P1] `[前端逻辑缺陷]` 工作台近期动态与项目详情弹窗交互回归**
  - **复现**：Chrome/Firefox 执行 `recent-activities.spec.ts` 与 `workbench.spec.ts`。
  - **预期 vs 实际**：预期生效项目出现在近期动态，点击打开「项目详情」弹窗显示目标标题；实际两规格均报目标 heading `element(s) not found` 超时。
  - **证据**：`verify-ndi-java/run-UdljcE7p`。
- **`DEF-04` [P1] `[前端逻辑缺陷]` 排产/计收/万悟驾驶舱 E2E 契约与组件交互失配**
  - **复现**：执行 `scheduling-cockpit.spec.ts`、`revenue-cockpit.spec.ts`、`wangwu-cockpit.spec.ts`。
  - **预期 vs 实际**：预期三驾驶舱 E2E 全绿；实际：① 排产 `统计年份` Antd Select `toHaveValue('2025')` 收到 `""`，且 `getByRole('img')` 同时命中容器与 ECharts `<svg>` 触发 strict mode 冲突；② 计收明细滚动区 `.ant-table-content` 定位超时；③ 万悟 Chrome 下 `刷新数据` 按钮未找到超时。
  - **证据**：`verify-ndi-java/run-UdljcE7p`。
- **`DEF-05` [P1] `[前端逻辑缺陷]` 公共关闭弹窗助手与全站回归 E2E 未同步 Antd 6 变更**
  - **复现**：执行 `session/logout-resume.spec.ts:22`、`revenue.spec.ts`（4 条）及 `design-changes.spec.ts`（3 条）。
  - **预期 vs 实际**：预期全站与 `SESSION` 回归全绿；实际：① `antd-helpers.ts:481` 关闭弹窗点击 `.ant-modal-close` 竞态脱离 DOM 超时（影响 `logout-resume` 与 `revenue:79`）；② `revenue.spec.ts` `tbody tr` 计数未排除 Antd Table 测量行（多 1 行）；③ `design-changes.spec.ts` 残留旧地图按钮、`.project-person-list` 与表单定位器。
  - **证据**：`verify-ndi-java/run-UdljcE7p`、`verify-ndi-java/run-3OrVY2QX`。

## 4. 本轮已关闭历史缺陷
- （无，本轮为首次独立终验）
