# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-antd-cockpits-final`
- **是否涉及界面改动**：是（纯前端改造，零后端改动；负责人已明确审批**跳过 UI 阶段直交 Developer**）
- **基准与依赖审批**：基于 `main`（包 2 已合入）切出 `feat/2026-12-antd-cockpits-final`；批准本地执行一次 `cd frontend && npm install echarts`（Apache-2.0，Vite 本地打包，提交 `package.json` 与 `package-lock.json`）；卸载 `@tanstack/react-table`；中国地图沿用既有合规 `mapGeometry.ts` 资产。

## A. 界面与交互改动清单
- **端别与路由**：PC 桌面端（`1440×1000` / `1440×850` / `1280×720`，Chrome + Firefox）
  - 4 个站内驾驶舱重构：`/workbench`（项目管理驾驶舱）、`/workbench/scheduling`（排产驾驶舱）、`/workbench/revenue`（计收驾驶舱）、`/workbench/wangwu`（万悟驾驶舱）
  - 保留 `/external/gewu/` 外部格物驾驶舱入口与不可用占位页
  - 全站收口清理：`frontend/src/styles.css`、`frontend/src/main.tsx`、`frontend/src/shared/` 及 `frontend/package.json`
- **视觉与交互总纲（Antd-First + Apache ECharts【轻度适配】）**：
  1. **商用 BI 浅色默认 + 双主题一键切换**：4 个站内驾驶舱默认采用浅灰底（`#F5F6F8`）+ 纯白 1px 细边框 Antd `Card`，彻底去除“黑底白卡”与粉红圆装饰图标；页面右上角提供 `Segmented` 一键切换「浅色办公 / 深色大屏」，同步切换驾驶舱容器主题与 ECharts 配色方案（深色大屏态容器与卡片统一深色系，严禁黑底贴白卡）。
  2. **顶部通栏指标条**：采用 Antd `Statistic` + `Card`/`Row`/`Col` 通栏指标条，金额与计数强制 `tabular-nums` + `white-space: nowrap` 防折行，移除全部装饰性 SVG 背景与圆形图标。
  3. **ECharts 可视化与 31 省柱图防重叠**：中国地图（复用既有合规 GeoJSON，港澳台轮廓静默非交互）、月度/阶段趋势图、31 省柱图统一迁移至 Apache ECharts；31 省柱图配置 `dataZoom`（内/外缩放滑块）与完整 `tooltip`，彻底解决省名标签重叠与窄屏裁切；图表容器经 `ResizeObserver` 响应窗口与侧栏折叠变化。
  4. **底部明细表**：统一改为 Antd `Table`（`size="small"`、`scroll={{ x: 'max-content' }}`、关键维度列左侧固定、整页自然纵滚无 `100vh` 锁屏）。
  5. **空态/加载/报错**：统一使用 Antd `Empty`、`Spin`/`Skeleton`、`Alert` 与 `App.useApp()` 提示；严格遵守 Antd 6 新 API 规范（`styles`、`destroyOnHidden`、`orientation`、`title` 等）零控制台废弃警告。
- **三垂直切片实施规划**：
  - **切片 1（ECharts 底座、跨引用抽离与 `/workbench` 改造）**：安装 `echarts`；建设 `src/shared/cockpit/` 公共底座（主题上下文/切换器、ECharts 容器 Hook、合规中国地图 GeoJSON 与通用地图组件、驾驶舱共用只读查询 API）；重构 `features/workbench/`（20 文件），强制拆解 `ProjectMapCard.tsx`(466)、`DashboardRegionPanel.tsx`(392)、`AdvancedWorkbench.tsx`(376) 至 ≤ 350 行（原则 ≤ 300 行）；删除 `dashboard.css`。
  - **切片 2（排产、计收、万悟三大独立驾驶舱改造与装饰资产清零）**：基于 `src/shared/cockpit/` 重构 `features/scheduling-cockpit/`（19 文件）、`features/revenue-cockpit/`（9 文件）、`features/wangwu-cockpit/`（5 文件），强制拆解 `WangwuCockpit.tsx`(366) 至 ≤ 350 行（原则 ≤ 300 行）；保留 `/external/gewu/` 占位页；彻底删除 `scheduling-cockpit.css`、`revenue-cockpit.css`、`wangwu-cockpit.css`、`shared/ui/CockpitBoard.tsx` 及 15 个驾驶舱装饰 SVG。
  - **切片 3（全站旧 CSS/手写组件/废弃依赖清零与双浏览器终验）**：彻底删除 55.8KB `frontend/src/styles.css`（3138 行）并在 `main.tsx` 移除引用，仅保留 `frontend/src/index.css`（≤ 50 行极薄 reset）及必要的 Antd 外壳样式（核验 `app/shell.css` 零锁屏/零旧类名依赖）；删除无引用 `shared/ui/LedgerListPage.tsx` 与 `shared/assets/list-kpis/*.svg`（11 个）；替换 `shared/list-columns/preferences.ts` 中唯一的 `@tanstack/react-table` 类型引用并卸载该依赖；执行全站 4 项机械扫描、离线零 CDN 扫描与 Chrome + Firefox 三视口 E2E 终验。

## B. 功能与业务逻辑清单
- **接口与状态机不变**：零后端 Java/SQL/OpenAPI 改动；4 个站内驾驶舱完整保留既有接口调用、筛选条件（月份/区间/省分/行业/阶段等）、地图省分联动下钻、工作台历史快照/归因/最近动态与刷新能力。
- **全国汇总与权限边界不变**：
  - 计收驾驶舱 `nationalProvinces` 维持固定全国 31 省；排产驾驶舱维持账号组织 Scope，年度省分列表按计收金额降序补零并展示省市自治区全称。
  - 保留既有路由守卫与菜单权限（含 `cockpit.gewu:view` 对 `/external/gewu/` 的校验），不改变 `LOCAL_ACTOR`/`SESSION` 认证与 CSRF 重试机制。
- **架构解耦规则**：
  - 切断全部跨 feature 引用（`revenue-cockpit`→`scheduling-cockpit`、`scheduling-cockpit`/`wangwu-cockpit`→`workbench/mapGeometry`、各驾驶舱→`projects/api`）及 `shared/ui/CockpitBoard.tsx`→`features/` 反向引用，严格符合 `app -> features -> shared` 单向依赖。
- **E2E 定位契约**：重构驾驶舱须保留或延续既有核心 `data-testid`，复用 `frontend/e2e/antd-helpers.ts`，严禁引入绑定易碎 CSS 类名或强耦合像素的断言。

## C. 业务验收标准（AC）
- [ ] `AC-01`：**依赖与离线合规**：`frontend/package.json` 与 `package-lock.json` 已安装 `echarts` 且彻底移除 `@tanstack/react-table`；全站扫描零公网 CDN、零商业字体文件、零外部脚本，中国地图沿用既有合规 `mapGeometry` 资产且港澳台轮廓静默非交互。
- [ ] `AC-02`：**双主题与商用 BI 视觉**：4 个站内驾驶舱（`/workbench`、`/workbench/scheduling`、`/workbench/revenue`、`/workbench/wangwu`）默认呈浅灰底 + 纯白细边 Antd `Card`，彻底消除黑底白卡与粉红圆图标；右上角 `Segmented` 可一键切换「浅色办公 / 深色大屏」并同步切换 ECharts 主题，无黑底贴白卡异常。
- [ ] `AC-03`：**核心组件与 31 省防重叠**：4 个驾驶舱顶部均为通栏 Antd `Statistic` 指标条（数字 `tabular-nums` 不折行）；31 省柱图具备 `dataZoom` 与完整 Tooltip，在 `1280×720` / `1440×850` / `1440×1000` 下标签无重叠裁切；底部明细均为 Antd 紧凑固定列 `Table`。
- [ ] `AC-04`：**业务与权限等价**：4 个站内驾驶舱全部筛选、地图下钻、趋势/归因/动态切换与数据展示与改造前等价；计收全国 31 省、排产账号 Scope 与 `/external/gewu/` 外部占位页及权限守卫无回退。
- [ ] `AC-05`：**大文件强制拆解达标**：`ProjectMapCard.tsx`、`DashboardRegionPanel.tsx`、`AdvancedWorkbench.tsx`、`WangwuCockpit.tsx` 拆解后及全站所有重构 `.tsx` 文件均 ≤ 350 行（原则 ≤ 300 行），无多页塞一文件现象。
- [ ] `AC-06`：**旧 CSS 与废弃资产彻底清零**：`frontend/src/styles.css`、`dashboard.css`、`scheduling-cockpit.css`、`revenue-cockpit.css`、`wangwu-cockpit.css`、`shared/ui/CockpitBoard.tsx`、`shared/ui/LedgerListPage.tsx`、15 个驾驶舱装饰 SVG 及 11 个无引用 `shared/assets/list-kpis/*.svg` 已全部删除；`frontend/src/index.css` 保持 ≤ 50 行极薄 reset。
- [ ] `AC-07`：**全站 4 项机械自检清零**：面向全量 `frontend/src/` 执行扫描全部通过：① 重构 `.tsx` 均 ≤ 350 行；② 全站零原生 `type="date"` / `type="file"`、零 `window.confirm` / `window.alert`、零 `100vh` + `overflow: hidden` 锁屏；③ 全站零 `features/<A>` 跨引 `features/<B>`、零 `shared` 反向引用 `features`、零页面内裸 `fetch(`；④ 全站零遗留旧 CSS / 手写旧控件 / `@tanstack/react-table`。
- [ ] `AC-08`：**构建与双浏览器三视口终验**：`cd frontend && npm run format:check && npm run build` 零错误通过；复用 `frontend/e2e/antd-helpers.ts`，完成 Chrome + Firefox 在 `1440×1000`、`1440×850`、`1280×720` 三视口下的驾驶舱与全站回归 E2E，确认零整页横向滚动（`scrollWidth <= clientWidth`）、零控制台未捕获报错与 Antd 6 废弃警告。

## D. 本期不做（Out of Scope）
- 不修改任何后端 Java 代码、数据库表结构（DDL）、OpenAPI 接口契约或权限矩阵默认配置。
- 不改造外部格物系统本身（仅保留 `/external/gewu/` 入口与不可用占位页）。
- 不新增移动端小屏适配，不引入除 `echarts` 外的任何其他 npm 依赖或在线字体/CDN 资源。
- 不调整非驾驶舱业务模块的功能逻辑（仅在切片 3 删 `styles.css` 后回归验证其样式零破损）。
