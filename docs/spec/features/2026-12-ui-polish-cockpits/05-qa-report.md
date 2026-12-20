# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结 SHA `d1051d8b919289c0e8d9e8641657d8fad69e1c82`）
- **验收结论**：**待修复（不通过）**
- **高危初筛回执**：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/shared/ui/AuthSplitShell.tsx`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-cockpits/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 前端单测（shell+drill 3/3、chart-export、map-fixture、shell-recovery）与 `format:check`/`build` 全过；`static-checks.log` |
| 端到端 E2E（PC：Chrome/Firefox） | FAIL | LOCAL_ACTOR 定向 E2E 10/30 通过（`cockpit-polish` 0/6、`workbench` 因 Antd 6 告警失败）；SESSION `logout-resume` 2/6；`e2e-local-matrix.log`、`e2e-session-matrix.log` |
| 视觉与交互黑盒（1920/1440/1280） | FAIL | 4 屏 16:9 暗黑舞台、主壳双滚轴/折叠持久化/Header/ErrorBoundary/项目无下钻与 `roam:false`/3x PNG 导出均通过；但三屏下钻未触发且两屏报 Antd 6 `console.error`；`probe-summary.json`、`screenshots/`、`png-exports/` |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 扫描 `frontend/index.html` 与 `frontend/src/` 零公网 CDN、零外部字体、零硬编码调试地址 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **QA-01（P1，`[前端逻辑缺陷]`，公共：计收/排产/万悟下钻，AC-10）**：
  - 复现：Chrome/Firefox `1440×850` 打开 `/workbench/revenue`、`/workbench/scheduling`、`/workbench/wangwu`，未造数（`cockpit-polish.spec.ts` 0/6）及通过正式 API 为广东省造排产与万悟数据后，点击地图广东省 `[111.5, 23]`（`elementFromPoint` 命中外层 `DIV.ndi-ck-panel-body`）或点击计收柱图「广东省」按钮均未跳转；且 `RegionMap.tsx:400` 依赖 `region.row`、`RevenueCockpit.tsx:164` 过滤 `!r.hasRevenue`，零数据省份点击无响应/无提示。
  - 预期 vs 实际：预期携带省分 UUID 与年度 12 个 `month` 跳转目标台账并生效过滤（越权提示拦截）；实际停留在原驾驶舱页未触发导航。
- **QA-02（P1，`[前端逻辑缺陷]`，多页：`/workbench` 与 `/workbench/wangwu`，零 console error）**：
  - 复现：Chrome/Firefox 任意视口进入 `/workbench` 稳定输出 `Warning: [antd: Drawer] 'width' is deprecated. Please use 'size' instead.`（直接导致 `workbench.spec.ts` 断言失败）；进入 `/workbench/wangwu` 稳定输出 `Warning: [antd: Table] 'expandable.expandIcon' is deprecated. Please use 'components.ExpandIcon' instead.`。
  - 预期 vs 实际：预期零 `console.error` 与零 Antd 6 废弃警告；实际两屏均稳定报错。
- **QA-03（P1，`[前端逻辑缺陷]`，多页：定向 E2E 断言未完全同步封板 DOM/KPI）**：
  - 复现：Chrome/Firefox 跑受影响定向 E2E：`revenue-cockpit`（新 KPI 带单位 `13个` 不匹配旧断言 `13`、趋势焦点 tooltip 缺失）、`scheduling-cockpit`（智能金额格式不匹配 `12.89` 且跨浏览器造数唯一键 409 冲突）、`wangwu-cockpit`（独立窗口入口与 `sr-only` 地图按钮定位超时）、`session/logout-resume`（SESSION 登录与 403/404 回退 `/workbench` 正常，但旧断言 `region[name="经营总览"]` 失效）。
  - 预期 vs 实际：预期受影响定向 E2E 在 Chrome & Firefox 全绿；实际 20/30（LOCAL_ACTOR）与 4/6（SESSION）失败。

## 3. 已执行与未执行用例清单
- **已执行（PASS）**：静态单测与构建；离线 CDN 合规扫描；`pack1-antd-health.spec.ts`（Chrome/Firefox 4/4）；综合黑盒探针（Chrome/Firefox × `1920×1080`/`1440×850`/`1280×720`）：独立暗黑 16:9 舞台与浅色主壳、表格区纵滚不压扁、项目管理地图 `roam:false` 且无下钻、4 屏 `TechPanel` 3x PNG 真实下载（PNG 魔数有效、宽 `1194–2106px`）、一键全屏、固定 Sider 底部「个人中心」可达、折叠持久化（`localStorage['ndi.sidebar.collapsed']="true"`）、Header 高度 `52px ≤ 56px` 与平台标题回退、ErrorBoundary 真实异常捕获/重试/切路由恢复、`reporter` 无权与范围外省分拦截。
- **已执行（FAIL）**：`cockpit-polish.spec.ts`（0/6）、`workbench.spec.ts`（0/2）、`revenue-cockpit.spec.ts`（2/6）、`scheduling-cockpit.spec.ts`（2/4）、`wangwu-cockpit.spec.ts`（2/6）、`attribution-workbench.spec.ts`（0/2）、`session/logout-resume.spec.ts`（2/6）。
- **未执行（按边界豁免）**：无参全量 `*IT` 与全量 E2E、Edge 浏览器矩阵（无 Edge）、3 份历史冲突 E2E（见第 4 节）。

## 4. 历史契约差异与后端能力边界专项分析
| 差异项 | 关联 AC | 源码 / 测试锚点 | 用户影响 | 等价覆盖建议 |
| :--- | :--- | :--- | :--- | :--- |
| `IntelligenceController` 能力边界 | AC-10（零后端改动） | `src/main/java/com/pluto/ndi/capabilities/IntelligenceController.java#L47-L60`（`list` 仅支持 `provinceId/reviewer/place/progress`）；`frontend/src/shared/cockpit/ledgerDrill.ts` | 万悟仅地图支持按 `provinceId` 下钻；状态/环节柱图与客户排行无法按该维度过滤 | 不伪造无效 URL；保持地图省分下钻为本期边界，状态/环节/客户过滤另立后端增量需求 |
| `workbench-history.spec.ts` | AC-05/07/08 | `frontend/e2e/workbench-history.spec.ts`（`mountAnalysis` 后断言已删「高级经营分析」与 `snapshot-kpi`） | 旧高级分析页已由封板 16:9 暗黑大屏替代 | 历史月报统计逻辑由后端 `*IT` 守卫，前端由 `workbench.spec.ts` 替代并在后续切片退役旧规格 |
| `map-stage-filter.spec.ts` | AC-08 | `frontend/e2e/map-stage-filter.spec.ts`（断言已删 `项目区域分布` 地图阶段多选与 `map-regions`） | 地图阶段多选与底部省分列表已净化/替换 | 由 `workbench.spec.ts` 阶段切换与卡片头筛选断言等价覆盖 |
| `map-attribution-range.spec.ts`（含 `attribution-workbench.spec.ts`） | AC-10 封板 | `frontend/e2e/map-attribution-range.spec.ts`（断言地图下钻至「地市统计」）；`attribution-workbench.spec.ts`（断言旧「经营总览」） | 人工闸门 2 已明确取消项目管理地图下钻 | 严禁恢复项目下钻；由 `workbench.spec.ts` 覆盖地图 `roam:false` 与不下钻，后端归属区间由 `*IT` 守卫 |

## 5. 证据与可复用脚本路径
- 综合黑盒探针脚本与摘要：`qa-artifacts/qa-cockpit-probe.mjs`、`qa-artifacts/probe-summary.json`
- 日志：`qa-artifacts/static-checks.log`、`qa-artifacts/e2e-local-matrix.log`、`qa-artifacts/e2e-session-matrix.log`
- 截图与导出 PNG：`qa-artifacts/screenshots/`（5 大驾驶舱及 `/projects` 跨视口截图）、`qa-artifacts/png-exports/`（4 屏 Chrome/Firefox 3x PNG）
- 隔离底座 Trace：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/{run-CeeJkDZk,run-QCuqnk7Z,run-0tgU8ee4,run-nNpBV0mp}/`

## 6. 本轮已关闭历史缺陷（每条 1 行）
- （无，本需求首轮独立黑盒验收）
