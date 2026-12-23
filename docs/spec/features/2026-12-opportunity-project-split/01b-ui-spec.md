# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线与执行模式
- **特性 Worktree / 分支**：`feat/2026-12-opportunity-project-split`（基线 `fbbac28`，严格隔离计收页与计收表）
- **所选执行模式**：**模式 A（真实前端工程直改表现层 + 新增模块独立本地 mock 适配层）**。全部 6 个路由复用真实 `AppShell`、`theme.ts` 与 `src/shared/ui/` 公共组件，零改动现有真实业务 API。
- **实机预览地址**：`http://127.0.0.1:5174`（真实 Vite 开发服务常驻运行，配合外置无侵入桩 `preview-api-stub.py@18089` 承接登录态与权限目录）。
- **2×2 视觉证据拼图（外置不入 Git，长边 ≤ 1440px）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-opportunity-project-split/ui-preview/`
  - `grid-01-ledgers-1920x1080.png`、`grid-02-ledgers-1440x850.png`、`grid-03-approvals-perms-dual.png`、`grid-04-overlays-1280x720.png`
  - 自检结论：`1920×1080` / `1440×850` 全 6 路由 12/12 零横向溢出、0 JS 报错、0 外链请求；`1280×720` 抽屉/弹窗无截断无重叠；按钮主次严格遵循「仅查询实心红，新建/导入红描边，导出灰描边」。

## 2. Gate 2 返工精修要点（5 项结构与一致性收口）
1. **商机管理完整继承原「项目管理」全部能力**：列表页保留顶部 4 格 KPI 与可展开 4 产品阶段分布、全量筛选、完整列（含编号/归属/客户/阶段/类别/签约主体/预计总金额/负责人/所属月份/行业/标杆/本页合计）及左侧多选批量删除；详情抽屉完整保留 4 Tab（`概览与进展`、`商机资料`、`审批与意见`、`审计记录`）及负责人、主档全貌、三化分项金额、进展时间线、阶段里程碑；增量叠加更名、去 `待计收` 补 `已签约（旧）`、新增静态选填 `行业版产品`（9 项）、标杆只读胶囊、`转正式项目` 入口与 `已关联正式项目` 区块。
2. **正式项目新增「签约项目来源省分」字段**：除「签约项目来源组织」与「签约计收归属省分」外，补齐「签约项目来源省分」（对应计收条目的省分字段），同步覆盖 `/projects` 新建/编辑表单、防双算对比弹窗、详情抽屉、列表列、导出列及商机转正式项目弹窗。**请 `@Developer` 同步将该字段落库（`source_province`）并回补至 PRD**。
3. **侧边栏菜单归并**：取消「商机管理」「标杆管理」独立一级栏目，统一收口到「项目管理」一级栏目下，二级菜单顺序严格为：`项目列表`、`商机列表`、`标杆项目分配`。
4. **取消列表名称标红与点击进详情**：`/projects`「统一项目名称」与 `/opportunities`「商机名称」均恢复默认黑色正文文本、不可点击，统一仅通过右侧操作列「详情」按钮打开详情抽屉（保留 `location.search`）。
5. **工具栏「保存的视图」回归全站左侧布局**：`/projects` 与 `/opportunities` 严格复用 `TableToolbar` 既定布局，「保存的视图 / 保存视图 / 删除视图 / 刷新列表」紧跟条数统计置于工具栏左侧，列设置与阶段切换置于右侧。

## 3. 冻结样式的前端文件与独立 mock 适配层清单
- **公共壳与权限配置**：`frontend/src/shared/ui/{KpiStrip,LedgerPageShell}.tsx`、`frontend/src/shared/auth/permissions.ts`。
- **路由与导航**：`frontend/src/app/{App,ModuleNavigation,adminRoutes,lazyPages,pageTitle,routes}.tsx|ts`（`/projects` 默认首页、`/opportunities`、`/benchmarks`、`/admin/digital-product-mappings`）。
- **正式项目台账**：`frontend/src/features/formal-projects/{FormalProjectsPage,FormalProjectDetailPage,FormalProjectCreatePage,FormalProjectImportPage}.tsx`，mock 适配层 `formalProjectsMockApi.ts`。
- **商机管理**：`frontend/src/features/opportunities/{OpportunitiesPage,OpportunityDetailPage,OpportunityCreatePage,OpportunityImportPage,ConvertToFormalProjectModal}.tsx`，mock 适配层 `opportunitiesMockApi.ts`。
- **标杆与映射**：`frontend/src/features/benchmarks/{BenchmarksPage,benchmarksMockApi}.ts(x)`、`frontend/src/features/digital-mappings/{DigitalProductMappingsPage,digitalMappingsMockApi}.ts(x)`。
- **审批第 6 组**：`frontend/src/features/approvals/{ApprovalsPage,FormalProjectApprovalsPanel,formalProjectApprovalsMockApi}.ts(x)`。

## 4. 界面倒逼的后端数据与接口诉求（供 `@Architect` / `@Developer` 替换 `TODO(API)` / `TODO(DEV)`）
- **正式项目（`/projects`）**：`GET /national-kpis`（当年全国有效汇总，仅验查看权）；`GET/POST /formal-projects`（三归属字段：`sourceOrg` + `sourceProvince`【需入库并回补 PRD】+ `province/city`、互斥编号 `refType(CONTRACT/BIZ)+refNo`、多来源名称与 `PATCH /:id/unified-name` 锁定、防双算查重覆盖不累加）；批量导入暂存待审批次表与批量软删锁定（`GROUP_REVIEWER` / `SYSTEM_ADMIN` 免审直通）。
- **商机（`/opportunities`）**：继承原项目管理全套接口（含全国汇总、进展、里程碑、资料、审批、审计、批量删除）；移除 `待计收` 并补 `已签约（旧）`，默认查 `方案交流/招投标`；新增选填静态枚举 `industryProduct`（9 项，转项目不继承）；关闭标杆写入；`POST /:id/convert-to-project` 支持 1 商机多合同。
- **标杆与映射（`/benchmarks`、`/admin/digital-product-mappings`）**：标杆统一收口单/批量分配与审计；映射字典维护至 `格物工业互联网平台` / `工业大数据平台` 的唯一映射、启停与审计。
- **审批第 6 组与权限（`/approvals`、`/admin/permissions`）**：单条 Diff 与导入/软删批次单审批（导入通过瞬间重检唯一性，同项目限 1 笔待审）；同步新权限键至角色权限矩阵后端目录。
