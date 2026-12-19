# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-antd-core-ledgers`
- **是否涉及界面改动**：是（纯前端 Ant Design 6 底座与核心台账重构，零后端 Java/SQL/OpenAPI/数据库/权限接口契约改动；**跳过 UI 阶段直交 Developer `ndi-developer`**）
- **分支与依赖**：分支 `feat/2026-12-antd-core-ledgers`（基于 `main`）；仅批准执行一次 `cd frontend && npm install antd@^6 @ant-design/icons`（Vite 本地打包、零 CDN、零商业字体文件）
- **总指导思想与全量归属**：以 Ant Design 6 官方设计语言为母版，让现有业务适配 Ant Design（遵循 `frontend-react-standards` Antd-First 总原则与 8 类全场景范式、联通红 Token `#D61F26`、`tabular-nums`、Antd 6 新 API 避坑）；通用 B 端【直接替代】，仅项目阶段分布概览【轻度适配】。全量 207 文件归属：包 1(80) + 包 2(58) + 包 3(54) + 保留不动(15: `shared/api/` 2、`shared/util/` 2、`shared/assets/` 11) = 207；本包负责包 1 的 80 文件 + `shared/api/uploadToPresignedUrl` 增量封装。

## A. 界面与交互改动清单
- **端别与路由**：
  - 仅面向 PC 桌面端，兼容 `1440×1000`、`1440×850`、`1280×720` 三视口及 Chrome / Firefox 双浏览器。
  - 覆盖应用外壳与三大核心台账路由：`/projects`、`/projects/new`、`/projects/:id`、`/revenue`、`/revenue/new`、`/revenue/:id`、`/revenue/organizations`、`/scheduling`、`/scheduling/new`、`/scheduling/:id`（保留 `/external/gewu/` 外部格物占位与全站路由深链接分发）。
- **改动明细（4 个垂直切片 `SLICE-01` ~ `SLICE-04`）**：
  - **`SLICE-01`（底座、外壳与过渡隔离）**：
    1. 安装 `antd@^6 @ant-design/icons`；`main.tsx` 挂载唯一 `<ConfigProvider locale={zhCN}>`（联通红 `#D61F26`、`colorLink: '#D61F26'`、`colorBgLayout: '#F5F6F8'`、`colorBgContainer: '#FFFFFF'`、`colorBorderSecondary: '#EAECEF'`、`borderRadius: 6`、`fontSize: 13`）+ `<App>`，新增 `index.css`（系统无衬线字体栈 + `tabular-nums`）。
    2. 拆解 `App.tsx`（1134 行）为 Antd `Layout` + 浅色白底联通红侧栏 `Menu`（`itemSelectedBg: '#FFF1F0'`、`itemSelectedColor: '#D61F26'`）+ `routes.tsx` + `theme.ts`；清退 `shell.css` 中 3 处 `100vh` 锁屏，保留 `CockpitLink`、`GewuUnavailablePage` 与既有顶栏/路由守卫。
    3. 共享下沉（**仅限三项**）：将原 `features/projects/types.ts` 公共类型、`notificationEvents.ts` 抽至 `shared/`，新增 `shared/api/uploadToPresignedUrl` 统一承接 MinIO 预签名直传（消除裸 `fetch(`）；**不动**驾驶舱间跨引用（`mapGeometry.ts`、`CockpitRegions.tsx`、`scheduling-cockpit/assets/*.svg` 等留包 3）。
    4. 过渡兼容：对 `styles.css` 做作用域隔离，防止全局标签选择器污染 Antd 6 组件，同时**保障包 2/3 未迁移页面正常可用**；本包**不删除 `styles.css`、不删除 `CockpitBoard.tsx`、不卸载 `@tanstack/react-table`**（统一留包 3 收口）。
  - **`SLICE-02`（通用薄壳与列配置表格）**：
    1. 在 `shared/ui/` 沉淀通用薄壳：`LedgerPageShell`（整页自然纵滚、无内部表纵滚、零整页横滚）、`FilterForm`（4 列紧凑折叠、首行 ≤ 4 项、多余展开、「查询/重置」同行右对齐、`DatePicker.RangePicker`）、`TableActionCell`（`fixed: 'right'`，最多 2 按钮 + `...` `Dropdown`）、`DetailDrawer`（固定 Header/Footer + Body 唯一纵滚）、`AppModal`。
    2. 拆解 `ListNationalKpis.tsx`（375 行）切换为 `Statistic` + `tabular-nums` + `white-space: nowrap`（去彩色渐变与大面积投影）；空态/加载/提示/确认统一走 `Empty`、`Spin`/`Skeleton`、`App.useApp()`、`Popconfirm`/`Modal.confirm`；清退本包旧手写控件与 5 份旧 CSS（保留 `CockpitBoard.tsx` 至包 3）。
    3. 改造并拆解 `shared/list-columns/PersonalizedTable.tsx`（500 行）切换为 Antd 6 `Table size="small"`（`scroll={{ x: 'max-content' }}`）+ `Popover`/`Checkbox` 列配置，清退 `listColumns.css` 锁屏，并**保持对包 2/3 未迁移列表页的 Props 与渲染兼容**。
  - **`SLICE-03`（核心三大台账域重构与巨石拆解）**：
    1. `features/projects/`（21 文件）：拆解 `ProjectsPage`（782 行）、`CreateProjectPage`（729 行）、`ProjectDetailPage`（442 行）为独立页与子组件；台账/新建/详情/附件【直接替代】为 Antd 6，项目阶段分布概览【轻度适配】；淘汰 8 处原生 `date/month`、1 处原生 `file`、3 处 `window.confirm` 及 `ProjectDocuments.tsx` 裸 `fetch(`（切 `Upload.Dragger` + `uploadToPresignedUrl`）。
    2. `features/revenue/`（10 文件）：拆解 `RevenuePages`（713 行）、`RevenueDetailPage`（499 行）为列表/新建/详情/组织归属独立页，删除 `revenue.css`，消除跨 `approvals`/`projects` 内部引用。
    3. `features/production/`（5 文件）：拆解 `ProductionPages`（631 行）为列表/新建/详情独立页，淘汰 `PlanForm.tsx` 原生 `month`，删除 `production.css`。
    4. 契约与规范：完整保留全部既有 `data-testid` 契约；严格采用 Antd 6 新 API（`styles`、`destroyOnHidden`、`size`、`variant`、`orientation`、`title`），控制台零废弃 API 警告；拆分后本包所有重构 `.tsx ≤ 350` 行（原则 ≤ 300 行）。
  - **`SLICE-04`（E2E 工具沉淀、双浏览器三视口验收与机械门禁）**：
    1. 沉淀 `frontend/e2e/antd-helpers.ts` 供包 1/2/3 复用；同步外壳与项目/计收/排产域 E2E（优先 `getByTestId` 与语义角色，不耦合脆弱 CSS 类名）。
    2. 在 Chrome + Firefox 下对 `1440×1000`、`1440×850`、`1280×720` 三视口执行布局健康巡检（零整页横滚、分页/抽屉/弹窗底栏可达可点、操作列零裁切、Firefox 弹层交互正常），并对包 2/3 未迁移代表页面做可用性冒烟。
    3. 通过 `cd frontend && npm run format:check && npm run build` 及**包 1 负责目录范围的 4 项机械自检**。

## B. 功能与业务逻辑清单
- **状态机与规则**：
  - 项目、计收、排产既有业务状态机、筛选/排序/分页/批量软删/阶段推进/重大变更/认定/来源变更/组织归属映射与后端接口契约 100% 保持不变（零后端改动）。
  - `shared/api/uploadToPresignedUrl` 保持既有 MinIO 预签名直传与 SHA-256 校验逻辑；`PersonalizedTable` 列显隐与排序持久化接口不变；`styles.css` 隔离与 `PersonalizedTable` 改造不得破坏包 2/3 未迁移页面的筛选、表格、弹窗与表单功能。
- **权限与校验**：
  - 完整保留 `SESSION` / `LOCAL_ACTOR` 认证模式、`permission_snapshot` 菜单与按钮显隐、`LOCKED_ADMIN_PAGES` 路由守卫、`firstAccessibleRoute` 回退及 `AUTH_CSRF_INVALID` 自动刷新重试机制。
  - 保留既有表单字段校验、唯一性与版本号冲突提示；所有提交/删除/导出按钮具备 loading/disabled 防重提交状态，危险操作统一采用 `Popconfirm` 或 `Modal.confirm`。

## C. 业务验收标准（AC）
- [ ] `AC-01`（底座与主题）：`frontend/package.json` 仅新增 `antd@^6` 与 `@ant-design/icons`（零 CDN、零商业字体）；根部挂载唯一 `<ConfigProvider locale={zhCN}>`（联通红 `#D61F26` Token）与 `<App>`；`App.tsx` 完成拆解且 `shell.css` 3 处 `100vh` 锁屏已清退，`CockpitLink`/`GewuUnavailablePage` 与权限守卫行为不变。
- [ ] `AC-02`（共享下沉边界）：原 `projects/types.ts` 公共类型、`notificationEvents.ts` 与 `shared/api/uploadToPresignedUrl` 已下沉至 `shared/`；未触碰驾驶舱间跨引用（`mapGeometry.ts`、`CockpitRegions.tsx`、`scheduling-cockpit/assets/*.svg` 等）。
- [ ] `AC-03`（过渡兼容红线）：`styles.css` 已做隔离防污染 Antd 6 且未删除；`shared/ui/CockpitBoard.tsx` 未删除；`@tanstack/react-table` 未卸载；包 2（能力/审批/导入/系统管理）与包 3（驾驶舱）代表页面冒烟打开与基础交互正常。
- [ ] `AC-04`（通用薄壳与列配置表）：`shared/ui/` 沉淀 `LedgerPageShell`、`FilterForm`、`TableActionCell`、`DetailDrawer`、`AppModal`；`ListNationalKpis.tsx` 拆解并切换为 `Statistic` + `tabular-nums`；`PersonalizedTable.tsx` 拆解并切换 Antd 6 `Table size="small"` + `Popover`/`Checkbox` 列配置，清退 `listColumns.css` 锁屏且兼容包 2/3 未迁移列表页；本包旧手写控件与 5 份旧 CSS 已清退。
- [ ] `AC-05`（项目管理域）：`ProjectsPage`/`CreateProjectPage`/`ProjectDetailPage` 完成拆解；台账/新建/详情/附件切 Antd 6（阶段分布概览轻度适配）；淘汰 8 处原生 `date/month`、1 处原生 `file`、3 处 `window.confirm` 与 `ProjectDocuments.tsx` 裸 `fetch(`（改 `Upload.Dragger` + `uploadToPresignedUrl`）。
- [ ] `AC-06`（计收管理域）：`RevenuePages`/`RevenueDetailPage` 拆解为列表/新建/详情/组织归属独立页；删除 `revenue.css`；消除跨 `approvals`/`projects` 内部引用；既有计收业务与权限行为不变。
- [ ] `AC-07`（排产管理域）：`ProductionPages` 拆解为列表/新建/详情独立页；淘汰 `PlanForm.tsx` 原生 `month`；删除 `production.css`；既有排产业务与权限行为不变。
- [ ] `AC-08`（Antd 6 新 API 与定位契约）：全部既有 `data-testid` 契约保留不变；严格使用 Antd 6 新 API（`styles`/`destroyOnHidden`/`size`/`variant`/`orientation`/`title`），运行时控制台零 Antd 废弃 API 警告。
- [ ] `AC-09`（E2E 沉淀与双浏览器三视口健康度）：沉淀 `frontend/e2e/antd-helpers.ts`；外壳及项目/计收/排产域 E2E 全通；Chrome + Firefox 在 `1440×1000`、`1440×850`、`1280×720` 下均满足零整页横滚、底栏与分页可达、操作列零裁切、Firefox 弹层交互正常。
- [ ] `AC-10`（构建与 4 项机械门禁）：`cd frontend && npm run format:check && npm run build` 通过；**包 1 负责目录范围内**满足：① 重构 `.tsx ≤ 350` 行；② 零原生 `type="date"`/`type="file"`/`window.confirm`/锁屏；③ 零跨 feature 引用与裸 `fetch(`；④ 被替代旧文件已清理且未提前删 `styles.css`/`CockpitBoard.tsx`/卸载 `@tanstack/react-table`。

## D. 本期不做（Out of Scope）
- 零后端 Java 代码、SQL、Flyway 迁移、OpenAPI 接口或权限矩阵契约改动。
- 不改造包 2（`capabilities`/`approvals`/`imports`/`auth`/`admin` 等 58 文件）与包 3（4 大站内驾驶舱等 54 文件）页面，不抽离驾驶舱间跨引用（留包 3 处理）。
- 不安装 `echarts`（留包 3），不新增除 `antd@^6 @ant-design/icons` 外的任何 npm 依赖，不引入公网 CDN 或商业字体文件。
- 不删除 `styles.css`、`shared/ui/CockpitBoard.tsx`，不卸载 `@tanstack/react-table`（统一留包 3 收口）。
- 不做移动端小屏适配；人工闸门 1 通过前不修改业务代码、不执行 `npm install`、不提交或推送 Git。
