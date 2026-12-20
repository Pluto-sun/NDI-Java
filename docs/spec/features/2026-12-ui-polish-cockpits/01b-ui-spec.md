# 视觉定稿与实装交接单（01b-ui-spec）

## 1. 确认基线与负责人拍板定稿契约
- **Worktree / 分支**：`feat/2026-12-ui-polish-cockpits`（模式 A 生产代码实装 + `http://127.0.0.1:5174` 实机预览；`DELIVERY_MODE=offline` 零公网 CDN / 外部字体 / WebGL）
- **全局基准与第三轮最终收口定稿约束**：
  1. **四大驾驶舱统一锁定 `16:9` 固定比例画布（零 `transform: scale()`）**：外层视口容器 `.ndi-ck-viewport` 固定 `width: 100vw; height: 100vh; overflow: auto`，内层大屏舞台 `.ndi-cockpit-dark` 严格锁定 `width: max(100vw, calc(100vh * 16 / 9)); height: max(100vh, calc(100vw * 9 / 16))`，杜绝异形屏/缩窗乱版，且避免 ECharts Tooltip 或 Antd 弹窗坐标偏移；配合 `ResizeObserver` 与 `window.resize` 自适应重绘。
  2. **全站暗黑 Ant Design `<Select>` / `<Dropdown>` 与极细滚动条**：彻底清除驾驶舱原生 `<select>`，统一封装 `CockpitSelect` 并通过 `classNames={{ popup: { root: 'ndi-ck-select-popup' } }}`（顶栏切换大屏配 `ndi-ck-dropdown-popup`）呈现深海蓝玻璃态面板（`#0B1E3D` 背景 + `1px` 淡青微光边框 + 悬浮/选中高亮），绝不污染主业务浅色外壳；全局所有滚动容器统一 `5px` 半透明科技青极细滚动条与透明轨道。
  3. **金额智能单位换算（`shared/cockpit/moneyFormat.ts`）**：计收与排产驾驶舱统一复用 `formatSmartMoney`——未满 1 亿元（`< 10000` 万）统一显示 `XXX.XX 万元`（废弃「千万元」），达到或超过 1 亿元（`≥ 10000` 万）自动换算显示 `XX.XX 亿元`。
  4. **独立全屏暗黑壳、字号阶梯与省域动态热力中国地图**：4 屏统一接入 `CockpitScreen`（取消浅/深切换，零 Card 套 Card）；KPI 数值 4 卡 `26~28px` / 6 卡 `24px`（`tabular-nums`），面板标题 `15.5px`，正文 `≥13px`；中国地图移除 `effectScatter` 散点回归纯粹 Choropleth 省域热力填充，固定 `roam: false` + 过滤纬度 `< 18°` 南海散点 + 右下角内联 SVG 南海诸岛小框 + 按接口真实最大值动态计算的 `visualMap`（0 值 `#0B1F3F`，正向从 `#123A70 → #1D6FD8 → #00B8FF → #F59E0B` 渐变）。

## 2. 暗黑大屏底座与四屏定稿布局清单
- **公共底座（`frontend/src/shared/cockpit/`）**：`cockpitDark.css`、`CockpitShell.tsx`（含 `CockpitScreen`/`CockpitSelect`/`TechPanel`/`KpiGrid`/`RankBarList`）、`moneyFormat.ts`、`RegionMap.tsx`、`Chart.tsx`（`provinceAxis` 移除 `dataZoom` 全量 31 省无滚动）、`Cockpit.tsx`、`Panels.tsx`、`echarts.ts`。
- **主业务外壳**：`frontend/src/app/App.tsx`、`frontend/src/app/shell.css`。
- **项目管理（`/workbench`）**：`features/workbench/{WorkbenchPage,StageTables,StageDistributionOverview,DashboardDonut,StageTrendChart,DashboardActivities}.tsx`——地图与趋势区全部下拉框切换为暗黑 `CockpitSelect`；单阶段「阶段分布概览」双环形图放大半径（`62%–88%`）、环心直显总项目数与分类总金额大数字、底部采用紧凑暗黑胶囊图例行纵向撑满消除留白；右列全量展示全部省分排行。
- **万悟能力指标（`/workbench/wangwu`）**：`features/wangwu-cockpit/{WangwuCockpit,WangwuMap,WangwuPanels}.tsx`——3 列 2 行非对称网格（`7fr 10fr 7fr` / `1.15fr 1fr`）：右侧排行跨行通底，底表仅跨左+中列且底边齐平，「展开智能体」列固定最右。
- **工业三化排产（`/workbench/scheduling`）**：`features/scheduling-cockpit/{SchedulingCockpit,CockpitRegions,CockpitChart}.tsx`——顶部金额 KPI 与左侧三化子卡复用 `formatSmartMoney`；年份选择器切换为暗黑 `CockpitSelect`；左侧三化子卡采用三段式布局（发光图标+横向胶囊兑现率 / 排产+计收+差额三槽 / 双轨对比条+占全国计收占比）纵向均匀撑满；右上 TOP10 采用均分全高布局消除留白且省分列不折行；底部 31 省组合图图例顶部居中且加大 `grid.bottom` 防止 X 轴省名裁切。
- **工业三化计收（`/workbench/revenue`）**：`features/revenue-cockpit/{RevenueCockpit,RevenueTrend,NationalRevenueBarChart,RevenueTables}.tsx`——顶部金额 KPI 全面切换为智能万/亿格式化；左下 TOP 10 采用弹性均分完整展示第 1～10 名；右下 31 省明细表与万悟底表统一移除 `scroll.y`，由外层 `.ndi-ck-table-fill` 承担纵滚并配纯 CSS `sticky` 固定表头。

## 3. 留给 `@ndi-developer` 补齐清单（`// TODO(DEV)`）
1. **死代码与垫片清理**：删除 `features/workbench/` 7 个旧死代码文件及 7 个 2 行 re-export 垫片；抽离 `AuthSplitShell.tsx`、`stageMeta.ts`；补齐侧栏折叠持久化与路由级 `ErrorBoundary`。
2. **跨页下钻与图表高清 PNG 导出**：按需补齐台账列表跳转参数（计收/排产/万悟）与 `TechPanel` ECharts `getDataURL` 高清 PNG 导出按钮。
3. **单测与 E2E 回归**：更新 Playwright E2E 断言以适配独立全屏 `/workbench`、固定 `16:9` 比例壳、暗黑 Antd `Select` 与固定 `roam: false` 地图，并通过 `npm run format:check && npm run build` 与 `run-project-e2e.sh`。

## 4. 负责人 item59 测试裁决（首轮返修续作）
- 严格保留封板暗黑视觉与16:9固定舞台，不做视觉回退；地图下钻以项目既有全国离线GeoJSON为准，相关E2E不再使用不兼容裁剪放大的三省合成夹具，不从公网加载。
- 1920×1080严丝合缝零滚轴；非16:9按比例单向滚动为预期。测试须保留舞台比例、滚动方向和起止边缘完整可达性，不以滚动后的负坐标直接判断越界。
- 底部34省裸文本按钮永久移除；授权移除强依赖该按钮的万悟旧地图键盘断言，替换为地图真实绘制与无裸按钮检查，旧跳转链接同样已不在封板DOM，替换为现存客户表格的真实键盘展开/收起，保留其它可访问性断言。此裁决不回写首轮历史QA结论。
