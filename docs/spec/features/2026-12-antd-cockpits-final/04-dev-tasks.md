# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-antd-cockpits-final/`
- **最高层测试接缝（理想 1 个）**：PC 从侧栏进驾驶舱，筛选后下钻，核对请求与明细，再切主题、折叠侧栏并刷新。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 前端文件边界（相对 frontend） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 43a4594 | AC-01、AC-02、AC-03、AC-04、AC-05、AC-06、AC-07、AC-08 | package 两文件、src/shared/cockpit/、src/features/workbench/、旧地图调用点、对应 e2e | 项目筛选→地图→历史与刷新，其他三页仍可构建 | [ ] |
| `SLICE-02` | 01 构建通过 | AC-01、AC-02、AC-03、AC-04、AC-05、AC-06、AC-07、AC-08 | src/features/{scheduling,revenue,wangwu}-cockpit/、src/shared/{cockpit/,ui/CockpitBoard.tsx}、对应 e2e | 同账号对照全国与组织范围，万悟四卡只读展示、格物守卫 | [ ] |
| `SLICE-03` | 02 构建通过 | AC-01、AC-05、AC-06、AC-07、AC-08，回归 AC-02～04 | src/main.tsx、全局与外壳 CSS、src/shared/、package 两文件、全站 e2e | 台账列宽持久化、跨页样式、四扫描及离线检查 | [ ] |

按 01-prd.md A～D 实施，已批跳过 UI 阶段。无新增 operationId，不动 Java、SQL、OpenAPI、权限、认证及 CSRF 重试。
单写者顺序提交，每片同步清理失效引用、更新受影响断言，在 frontend 执行 `npm run format:check && npm run build`，通过再交下一片。以下源码路径相对 frontend/src。

### SLICE-01　以 /workbench 验证共享底座
- 实施时仅本片执行一次 `cd frontend && npm install echarts`，提交 package.json 与 package-lock.json，Vite 本地打包，不加其他依赖。
- shared/cockpit/ 提供局部 ConfigProvider、右上 Segmented 和图表 Hook。默认浅色办公，深色大屏同步容器、Card、表格及图表，切换保留筛选，解绑事件、销毁旧实例，ResizeObserver 随侧栏变化 resize，卸载断开。
- features/projects/api.ts 仅转导 shared/projects/api.ts。共享只读查询封装直接复用后者的 projectsApi，保留工作台专用 dashboardApi.ts 与封装客户端。
- 将 workbench/mapGeometry.ts 移入共享目录，同步改 CockpitRegions.tsx、万悟 mapBoundaries.ts、WangwuMap.tsx 等地图和查询导入。暂保留旧绘图导出至 02，避免断链。
- 从 mapBoundary 解析原 GeoJSON，按边界码注册 ECharts 地图，保留南海诸岛；港澳台按 NON_INTERACTIVE_ADCODES 禁高亮、提示、选择与下钻，事件入口再拦截。快速切省丢弃过期响应。
- ProjectMapCard 抽地图与指标读数，DashboardRegionPanel 分离边界加载和区域列表，AdvancedWorkbench 分离快照查询与趋势视图。月度、阶段趋势改 ECharts，删除 dashboard.css 和导入，不恢复已下线入口。
- 四页共用通栏 Statistic（等宽数字不换行）、紧凑 Table（左固定维度、横滚限表内）、Empty、Spin、Alert、App.useApp()。使用 Antd 6 API，整页自然纵滚。
- 最小接缝用固定边界与筛选输入核对区域交互、请求参数和旧响应丢弃。同步 dashboard、workbench*、map-*、attribution-workbench、recent-activities 等规格，覆盖月份区间、省市、行业、阶段、历史快照及管理员导入、归因、动态和刷新。

### SLICE-02　迁移三个消费者并删除旧底座
- /workbench/scheduling 将 CockpitRegions、CockpitChart、ProvinceComboChart 接共享地图与趋势组件。/workbench/revenue 的 RevenueCockpit 直接用共享地图，迁移 RevenueTrend、NationalRevenueBarChart、RevenueTables。
- 省柱图共用 inside + slider dataZoom 和完整 tooltip。用缺省、零值、乱序样本核对 overview.ts 与 annualOverview.ts 输出，排产按账号 Scope、年度计收额降序补零及全称，计收取 nationalProvinces 全国 31 省，不以明细 Scope 裁剪。
- /workbench/wangwu 拆 WangwuCockpit 为查询编排、指标卡、趋势与明细，WangwuMap 接共享地图，保留四卡只读展示与原查询（依据 PRD B、AC-04 及 43a4594 的 WangwuCockpit.tsx:296–309），不新增卡片跳转。清掉旧 mapBoundaries 和不再使用的几何转换。
- 三页均接 01 主题与组件。先断开计收、万悟对排产组件与图标的依赖，再删三份 *-cockpit.css、15 个装饰 SVG 和反向导入排产 CSS 的 shared/ui/CockpitBoard.tsx。
- 同步 module-dashboards、三页 *-cockpit 及 session 下排产/计收规格。用 gewu-cockpit-link 核对 cockpit.gewu:view 有权入口、无权拦截及不可用占位，保留 /external/gewu/ 外部系统原状。

### SLICE-03　全站清理与交验
- 核对剩余选择器消费者，必要样式转 Antd token 或局部 styles。main.tsx 去引用并删 styles.css，index.css 仅 reset ≤50 行，核对 app/shell.css 无旧类依赖和锁屏。删 shared/ui/LedgerListPage.tsx 与 shared/assets/list-kpis/ 下 11 个 SVG。
- shared/list-columns/preferences.ts 以 Record<string, number> 替换 ColumnSizingState，验证旧缓存有效宽度与非法值过滤、拖列刷新。零引用后在 frontend 执行 `npm uninstall @tanstack/react-table`，同步提交并复查清单与锁文件。
- 对全量 frontend/src 执行四项扫描，按命中回查并在本片闭合，不改变其他模块业务。
  1. 统计 TSX 行数，四个指定文件及全部重构 TSX ≤350 行，原则 ≤300 行，一页一文件。
  2. 查原生 date/file 输入、window.confirm/alert 和 100vh 配合 overflow:hidden 的锁屏规则，均为零。
  3. 解析相对路径、别名、转导和动态导入，跨 feature、shared 反引 features、页面裸 fetch 均为零。
  4. 按 AC-06 删除清单查文件与引用，核对旧 CSS、手写旧控件和 TanStack 表格依赖零残留。
- 另扫 frontend 入口、源码、静态资产和构建产物的资源地址、字体与脚本，核对零公网 CDN、商业字体和外部脚本。
- 全查 frontend/e2e，包括 design-*、布局、导航及 pack1/2 健康规格。各片保留核心 data-testid，旧 CSS、SVG path 与缩放像素断言改用角色、可见读数、联动明细和请求结果，保留 31 省可交互与三地静默等价覆盖，不跳过用例。
- 独立 QA 复用 e2e/antd-helpers.ts 的导航、筛选和 attachAntdConsoleGuard，隔离环境跑 Chrome、Firefox 各 1440×1000、1440×850、1280×720，覆盖四页双主题及全站回归，含 SESSION 冒烟。
- 检查缩放前后标签与提示、末行可达、侧栏收折、空态及失败重试，断言整页 scrollWidth <= clientWidth、零未捕获错误和 Antd 废弃警告。证据仅存主仓 .orca-artifacts/2026-12-antd-cockpits-final/qa-artifacts/。
