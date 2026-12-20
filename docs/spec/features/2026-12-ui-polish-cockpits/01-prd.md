# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-ui-polish-cockpits`
- **是否涉及界面改动**：是（**强制保留 `@UI` 轻量母版确认，严禁跳过 UI**；须先产出 `01b-ui-spec.md` 与「外壳 + 5 个驾驶舱 16:9 一屏预览图」经负责人确认）
- **变更范围声明**：**纯前端零后端改动**；不涉及后端接口、数据库表结构（DDL）或业务状态机变更；严格遵守 `DELIVERY_MODE=offline`（零公网 CDN）。

## A. 界面与交互改动清单
- **端别与路由**：
  - 纯 PC 桌面端（16:9 基准 `1920×1080`；矮屏兼容 `1440×850`、`1280×720`）。
  - 覆盖全局应用外壳（`frontend/src/app/{App.tsx,AppHeader.tsx,ModuleNavigation.tsx,shell.css}`）、登录/本地选人页（`/`、`/login`）及 5 大驾驶舱：项目管理 `/workbench`、工业三化计收 `/workbench/revenue`、工业三化排产 `/workbench/scheduling`、万悟能力指标 `/workbench/wangwu`、格物能力指标 `/external/gewu/`（外部反代降级态 `GewuUnavailablePage` 兼容）。
- **改动明细**：
  1. **固定左侧 Sider（独立滚轴 + 可折叠持久化）**：
     - 清理 `frontend/src/app/shell.css` 冗余样式；左侧 Sider 锁定 `height: 100vh` 与独立纵向滚轴，不随右侧主内容区滚动，彻底修复 1080p 下底部「个人中心」与 8 个系统管理入口被裁切问题。
     - 支持一键折叠 `collapsible`，折叠状态持久化至 `localStorage`（刷新页面与切换路由保持）。
  2. **固定吸顶单行 Header 与可点击面包屑**：
     - 顶栏 Header 固定吸顶、高度锁定单行 `≤ 56px`、全视口零折行；升级为可点击层级 `Breadcrumb`。
     - 业务阶段 Tab 与浅/深色切换一律下沉至页面首行工具条，不再占据顶栏高度。
  3. **右侧 Content 独立滚轴与路由级 ErrorBoundary**：
     - 右侧主内容区配置独立纵向滚轴，与左侧 Sider 滚轴彻底分离。
     - 路由级接入 React `ErrorBoundary`：单模块运行时异常时在内容区局部展示 Antd `Result` +「重试」按钮，保留外壳导航可用，防止整站白屏。
  4. **公共组件收敛与死代码清理**：
     - 抽离 `frontend/src/shared/ui/AuthSplitShell.tsx`，消除 `features/auth/LoginPage.tsx` 与 `features/local-auth/ActorPicker.tsx` 双栏壳拷贝。
     - 统一全站 7 处项目阶段中文映射与 Tag 色值至 `frontend/src/shared/projects/stageMeta.ts`。
     - 删除 `frontend/src/features/workbench/` 下 7 个不可达旧驾驶舱死代码文件（1,100+ 行：`AdvancedWorkbench.tsx`、`ProjectMapCard.tsx`、`MapRegionList.tsx`、`RecentActivitiesCard.tsx`、`AttributionWorkbenchPanel.tsx`、`SnapshotPanel.tsx`、`MetricBars.tsx`）。
     - 改写引用路径直指 `shared/` 并删除 7 个 2 行 re-export 垫片文件（`features/projects/{api.ts,types.ts,inactivityApi.ts,majorChangeFields.ts,openDocument.ts,ProjectInactivityAuditPanel.tsx}`、`features/revenue/format.ts`）。
  5. **统一驾驶舱底座、图表主题与地图/套娃净化**：
     - 合并 `shared/cockpit/Cockpit.tsx` 与 `Panels.tsx` 重构为 `frontend/src/shared/cockpit/CockpitShell.tsx`（支持 `embedded` / `standalone` 模式，内置 16:9 BI 网格骨架）。
     - 收敛统一 `EChartCard` 与 `shared/cockpit/charts/theme.ts`（联通红 `#D61F26` + 商务蓝/青灰固定色板，统一浅/深双主题样式，消除 `/workbench` 深色模式与白底侧栏/顶栏的视觉割裂）。
     - 净化 `frontend/src/shared/cockpit/RegionMap.tsx`（L202-222）：将底部 31 省 + 3 南海诸岛可见裸文本/按钮改为 `sr-only` 视觉隐藏（保留无障碍与键盘语义而不污染版面）。
     - 清零排产驾驶舱（3 处）与万悟驾驶舱（4 处）`Card 套 Card`；清零万悟驾驶舱左上角可见红色裸锚点（`跳至客户用量分析` 改为 `sr-only` 或移除）。
  6. **5 大驾驶舱 1920×1080（16:9）一屏总览 BI 网格重构**：
     - 4 个 SPA 驾驶舱在 `1920×1080` 下实现一屏总览拟合（消除 2059px～3267px 竖排溢出）；`/external/gewu/` 降级态兼容新外壳布局；`1440×850` / `1280×720` 矮屏由右侧 Content 自然纵向滚动，无内容截断或重叠。
     - **项目管理驾驶舱（`/workbench`）一页三栏大屏**（与排产、计收拉齐）：
       - 顶部：1 行工具条（阶段 Tab / 月份筛选 / 浅深色切换 / 全屏等）+ 4 张核心 KPI 卡；
       - 主体按 **左 7 / 中 10 / 右 7**（24 栅格）一屏同显全部 **6 大模块**：
         - **左栏（7）**：上「阶段分布概览」（切单阶段时原地切换项目/产品环形分布）+ 下「趋势分析」；
         - **中栏（10）**：「区域经营分布中国地图」（三化类别/产品/指标维度筛选收进卡片头）；
         - **右栏（7）**：上「省分分布排行」+ 下「近期项目变动情况」（内部轻滚动，点击行直接拉出项目详情抽屉）。
  7. **CockpitShell 统一交互能力**：
     - 一键全屏演示（Fullscreen API，进入/退出可逆且图表自动 resize）；
     - 图表一键导出高清 PNG（基于 ECharts `getDataURL`，背景适配当前主题）；
     - 点击下钻：支持地图省份与核心柱图点击下钻，携带对应筛选参数跳转至目标台账列表页。

## B. 功能与业务逻辑清单
- **状态机与规则**：
  - 纯前端重构，**不涉及任何后端接口、数据库表结构或业务状态机变更**，完整复用既有驾驶舱与台账查询接口。
  - 侧栏折叠态写入 `localStorage` 并跨会话生效；驾驶舱浅/深双主题状态覆盖容器、卡片、图表与嵌入态视觉协调；全屏切换及窗口缩放触发 ECharts 自适应重绘。
  - 点击地图省份或核心柱图下钻时，将选中维度（省分、阶段、月份区间等）编码为目标台账页既有查询参数跳转，复用台账既有筛选与详情抽屉深链接机制。
- **权限与校验**：
  - 完整沿用既有 `PermissionContext`、菜单/路由守卫、组织数据 Scope、`LOCAL_ACTOR` / `SESSION` 双认证模式及 `/external/gewu/` 的 `cockpit.gewu:view` 校验，不新增或放宽任何权限键。
  - 严格遵守离线交付红线（`DELIVERY_MODE=offline`）：零公网 CDN/外部字体/远程脚本，所有图表、导出与全屏均基于本地打包依赖与浏览器原生 API。
- **下游门禁与流转顺序**：
  - 强制执行：`@BA` 冻结 `01-prd.md` → `@UI` 产出 `01b-ui-spec.md` 与「外壳 + 5 个驾驶舱 16:9 一屏预览图」（落盘 `.orca-artifacts/2026-12-ui-polish-cockpits/ui-preview/`）经负责人确认 → `@Developer` 编码 → `@QA` 验收。

## C. 业务验收标准（AC）
- [ ] `AC-01`（固定 Sider 独立滚轴与折叠持久化）：`1920×1080` 下右侧主内容区滚动时左侧 Sider 固定不动、具备独立纵向滚轴且底部「个人中心」与 8 个系统管理菜单全部可达无裁切；一键折叠后刷新或切页仍保持折叠态。
- [ ] `AC-02`（吸顶单行 Header 与可点击面包屑）：全站路由在 `1920×1080`、`1440×850`、`1280×720` 下顶栏固定吸顶、高度 `≤ 56px`、零折行；面包屑支持点击层级跳转；业务阶段 Tab 与浅/深色切换下沉至页面首行工具条。
- [ ] `AC-03`（右侧独立滚轴与路由级 ErrorBoundary）：右侧 Content 独立纵滚且与 Sider 滚轴分离；单模块触发运行时异常时局部展示 Antd `Result` 与「重试」按钮，侧栏/顶栏可正常切走，无整站白屏。
- [ ] `AC-04`（公共组件收敛与死代码清理）：`LoginPage` 与 `ActorPicker` 复用 `AuthSplitShell.tsx`；全站 7 处阶段映射收敛至 `stageMeta.ts`；`features/workbench/` 7 个死代码文件与 7 个 2 行 re-export 垫片全部删除且无悬空引用。
- [ ] `AC-05`（统一 CockpitShell 与双主题协调）：4 个 SPA 驾驶舱统一接入 `CockpitShell.tsx`（`embedded`/`standalone`）、`EChartCard` 与 `charts/theme.ts`（联通红 `#D61F26` + 商务蓝/青灰固定色板）；浅/深双主题切换一致，彻底消除 `/workbench` 深色模式与白底外壳的视觉割裂。
- [ ] `AC-06`（地图净化与套娃/裸锚点清零）：`RegionMap.tsx` 底部 31 省 + 3 南海诸岛文本视觉隐藏（`sr-only` 保留无障碍语义）；排产驾驶舱（3 处）与万悟驾驶舱（4 处）`Card 套 Card` 清零；万悟驾驶舱左上角红色裸锚点视觉清零。
- [ ] `AC-07`（5 大驾驶舱 1920×1080 一屏总览）：4 个 SPA 驾驶舱在 `1920×1080` 浅/深双主题下均实现一屏总览拟合（无 2000px+ 竖排溢出）；`/external/gewu/` 降级页在新外壳下居中适配、无侧栏撑高溢出。
- [ ] `AC-08`（项目管理驾驶舱 `/workbench` 一页三栏大屏）：顶部 1 行工具条 + 4 张核心 KPI 卡；主体按左 7 / 中 10 / 右 7（24 栅格）一屏同显 6 大模块——左栏上「阶段分布概览（切单阶段原地切换项目/产品环形分布）」+ 下「趋势分析」，中栏「区域经营分布中国地图（类别/产品/指标筛选收进卡片头）」，右栏上「省分分布排行」+ 下「近期项目变动情况（内部轻滚动，点击行拉出项目详情抽屉）」。
- [ ] `AC-09`（一键全屏与高清 PNG 导出）：4 个 SPA 驾驶舱支持 Fullscreen API 一键全屏演示与退出，切换后图表自动 resize 无裁切；核心 `EChartCard` 支持 `getDataURL` 一键导出高清 PNG 且背景色匹配当前主题。
- [ ] `AC-10`（点击下钻跳转）：地图省份与核心柱图支持点击下钻，携带筛选参数跳转至对应台账列表页并生效过滤，且严格遵守既有权限与组织 Scope。
- [ ] `AC-11`（矮屏自然纵滚与 QA 证据留存）：`1440×850` 与 `1280×720` 下 5 大驾驶舱由右侧主区自然纵滚、无截断重叠；`@QA` 验收覆盖上述全量交互项并留存 **5 大驾驶舱浅/深双主题截图**至 `.orca-artifacts/2026-12-ui-polish-cockpits/qa-artifacts/`。
- [ ] `AC-12`（工程与离线门禁）：零后端改动，前端通过 `npm run format:check && npm run build`，离线门禁零公网资源告警。

## D. 本期不做（Out of Scope）
- 不涉及任何后端代码、接口契约、Flyway DDL、权限矩阵或业务状态机修改。
- 不含台账列表首屏瘦身（`/projects` 迷你表折叠等）、详情抽屉去灰底 `DetailDescriptions`、新增/编辑/导入弹窗去卡片嵌套与吸底 Footer 改造（归属后续精修包）。
- 不含 `shared/ui/Modal.tsx`、`Select.tsx`、`LedgerRouteModal.tsx` 等台账表单过渡壳的全站下线。
- 不做移动端/小屏（`< 1280px`）适配，不修改外部格物驾驶舱反代上游服务源码。
