# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：`/Users/alexander/orca/workspaces/NDI-Java/2026-12-cockpit-upgrade`（`feat/2026-12-cockpit-upgrade`）
- **实时预览地址**：`http://127.0.0.1:5174`（覆盖 `/workbench`、`/workbench/revenue`、`/workbench/scheduling`、`/workbench/wangwu`）
- **定稿截图路径（本地归档，不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-upgrade/ui-preview/`
  - `01-workbench-1920.png`、`02-workbench-1440x850.png`（商机驾驶舱 1920×1080 & 1440×850）
  - `03-revenue-all-1920.png`、`04-revenue-product-and-province-1920.png`、`05-revenue-1440x850.png`（计收驾驶舱全量/5G工业专网+省分下拉/1440×850）
  - `06-scheduling-1920.png`（排产驾驶舱 1920×1080）、`07-wangwu-1920.png`（万悟驾驶舱 1920×1080）

## 2. 冻结样式的前端文件清单（已改源码）
- `frontend/src/shared/cockpit/CockpitShell.tsx`：移除左上角「返回工作台」按钮（`ndi-ck-back-btn`），右上角新增 `CockpitProvinceSelector`（`data-testid="cockpit-province-scope-select"` / `cockpit-province-scope-locked`）。
- `frontend/src/shared/cockpit/useProvinceScope.ts`：新增 4 舱共用省分视角状态 Hook（含 `// TODO(DEV)` 联调占位）。
- `frontend/src/shared/cockpit/provinces.ts`：导出 31 省标准名单 `MAINLAND_PROVINCES`。
- `frontend/src/shared/cockpit/cockpitDark.css`：优化顶栏三列栅格与 `≤1680px` 紧凑间距，新增 `.ndi-ck-province-select`、`.ndi-ck-province-locked` 与 `.ndi-ck-pill-group.is-compact` 暗黑样式。
- `frontend/src/features/workbench/WorkbenchPage.tsx`：接入 `useCockpitProvinceScope` 与顶栏省分视角选择器。
- `frontend/src/features/revenue-cockpit/RevenueCockpit.tsx`：接入顶栏省分视角选择器，仅在「全国各省计收金额」`TechPanel` 右上角新增 5 项产品维度单选切换控件（`data-testid="revenue-national-product-switch"`）。
- `frontend/src/features/revenue-cockpit/NationalRevenueBarChart.tsx`：支持按 `ALL / NET5G / GEWU / BIG_DATA / WANGWU` 降序重排柱条、单省过滤与 4 大类+合计暗黑 Tooltip（保留万元千分位 2 位小数及点击下钻）。
- `frontend/src/features/revenue-cockpit/annualOverview.ts`：在 `Region` 扩展可选 `products?: ProductRevenueBreakdown` 类型契约。
- `frontend/src/features/scheduling-cockpit/SchedulingCockpit.tsx`：接入 `useCockpitProvinceScope` 与顶栏省分视角选择器。
- `frontend/src/features/wangwu-cockpit/WangwuCockpit.tsx`：接入 `useCockpitProvinceScope` 与顶栏省分视角选择器。

## 3. 布局栅格、复用组件与暗黑主题 Token
- **顶栏布局（`CockpitScreen` / `.ndi-ck-header`）**：固定高度 `58px`，三列 Grid `minmax(190px, 1fr) auto minmax(260px, 1fr)`（商机页 `minmax(175px, 1fr) auto minmax(max-content, 1fr)`）；左侧仅保留品牌标识，右侧按「业务控件 → 省分视角（宽 `132px`，`≤1680px` 商机页 `130px` 防截断）→ 切换大屏 → 全屏」单行排布，1920×1080 与 1440×850 均无折行/溢出。
- **计收卡片头部（`TechPanel`）**：仅「全国各省计收金额」卡片 `extra` 嵌入紧凑单选胶囊组（`.ndi-ck-pill-group.is-compact`，高 `22px`、`11.5px`），与导出 PNG 按钮及精简注释「万元 · 31 省 / 当前省分」同行右对齐。
- **复用公共组件与 Token**：复用 `CockpitScreen`、`CockpitSelect`、`TechPanel`、`CategoryChart`、`DARK_TOOLTIP_STYLE`、`DARK_AXIS_COMMON`；沿用暗黑科技青主色 `--ck-cyan: #00E5FF`、边框 `rgba(56, 189, 248, 0.38)`、深海蓝玻璃底 `rgba(11, 30, 61, 0.88)`，100% 离线零 CDN。

## 4. 界面倒逼的后端数据与接口诉求（`// TODO(DEV)` 清单）
- **新增/变更查询入参（4 舱接口）**：
  - 商机 `/api/v1/projects/workbench/dashboard` 及 `activities`、计收 `/api/v1/revenue/entries/annual-overview`、排产 `/api/v1/production/cockpit/overview`、万悟 `/api/v1/capability/wangwu-cockpit` 均新增可选 `province` 查询参数；未传按现行默认范围，传入非法或越权省分返回 400/403。
- **新增/变更出参字段与枚举**：
  - 4 舱接口返回当前账号在该舱权限下的 `authorizedProvinces: string[]`（用于多省/全国账号下拉选项与单省/地市锁定判定）。
  - 计收接口 `nationalProvinces[].products` 新增 4 大类产品计收明细（`net5g` / `gewu` / `bigData` / `wangwu`，单位万元，按 `FormalRevenueSyncCalculator.resolveProductBucket` 规则聚合；历史空分类仅计入 `total.total`）。
- **待 `@Developer` 补齐的前端 `// TODO(DEV)` 点位**：
  - `useProvinceScope.ts`：接入后端返回的 `authorizedProvinces` 与本省名称。
  - `WorkbenchPage.tsx` / `RevenueCockpit.tsx` / `SchedulingCockpit.tsx` / `WangwuCockpit.tsx`：将 `selectedProvince` 透传给各自查询接口，并确保手动刷新与 30 分钟 `useCockpitRefresh` 自动刷新保持当前所选省分。
  - `NationalRevenueBarChart.tsx` & `annualOverview.ts`：对接后端返回的 `region.products.{net5g,gewu,bigData,wangwu}` 替换临时兜底取值。
