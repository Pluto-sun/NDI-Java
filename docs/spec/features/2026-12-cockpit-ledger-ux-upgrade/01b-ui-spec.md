# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：`/Users/alexander/orca/workspaces/NDI-Java/2026-12-cockpit-ledger-ux-upgrade` · `feat/2026-12-cockpit-ledger-ux-upgrade`
- **定稿确认方式**：负责人经本地实时预览（`http://127.0.0.1:5174/`）微调并确认定稿；预览服务已停止且端口 5174 已释放；未要求额外留存终稿截图。

## 2. 冻结样式的前端文件清单（全栈仅替换 `// TODO(API):` 与 `MOCK_DATA`）
- `frontend/src/app/App.tsx`、`ModuleNavigation.tsx`、`pageTitle.ts`、`shell.css`、`frontend/src/styles.css`：业务列表全宽布局；移除左侧「项目创建」；排产驾驶舱统一更名「工业三化排产驾驶舱」；全业务台账详情/新增/导入路由接入居中浮窗。
- `frontend/src/shared/ui/LedgerRouteModal.tsx`、`Modal.tsx`、`frontend/src/shared/list-columns/PersonalizedTable.tsx`：居中深色遮罩浮窗容器（底层渲染列表支持深链接与关闭回退）、紧凑弹窗与表格排版。
- `frontend/src/shared/ui/CockpitBoard.tsx`、`frontend/src/features/wangwu-cockpit/wangwu-cockpit.css`：跳转式驾驶舱按视口宽度等比缩放铺满并支持纵向滚动；万悟驾驶舱深色细滚动条与防遮挡内边距。
- `frontend/src/features/workbench/mapGeometry.ts`、`mapLabels.ts`、`DashboardRegionPanel.tsx`、`WorkbenchPage.tsx`、`dashboard.css`：三驾驶舱地图补齐南海诸岛九段线及港澳台静默轮廓；`/workbench` 下线「高级分析」入口与面板。
- `frontend/src/features/revenue-cockpit/RevenueCockpit.tsx`、`NationalRevenueBarChart.tsx`、`RevenueTrend.tsx`、`revenue-cockpit.css`：计收驾驶舱右侧下方替换为「全国各省计收金额」31 省红渐变柱状图，左侧地图缩窄适配。
- `frontend/src/features/scheduling-cockpit/SchedulingCockpit.tsx`、`CockpitRegions.tsx`、`ProvinceComboChart.tsx`、`scheduling-cockpit.css`：排产驾驶舱顶部改为单一年份下拉、中右改为「省分排产计收 TOP 10」、底部合并为通栏 31 省「各省排产与计收」双柱+兑现率折线图。
- `frontend/src/shared/ui/ListNationalKpis.tsx`、`list-national-kpis.css`、`frontend/src/features/projects/ProjectsPage.tsx`、`frontend/src/features/revenue/RevenuePages.tsx`、`frontend/src/features/production/ProductionPages.tsx`：三列表页顶部新增当年全国指标卡（项目 4 卡+阶段分布概览，计收/排产各 6 卡）。
- `frontend/src/features/projects/projectIndustryOptions.ts`、`types.ts`、`api.ts`、`CreateProjectPage.tsx`、`ProjectProfileForm.tsx`、`ProjectDetailPage.tsx`、`ProjectHistory.tsx`、`ProjectPeoplePanel.tsx`：项目新增「是否共创标杆」（默认否）与新 9 项标准行业（默认其他），适配浮窗紧凑布局。
- `frontend/src/features/capabilities/GewuDeployments.tsx`、`GewuDevicesPage.tsx`、`AgentReviewPages.tsx`、`IntelligencePages.tsx`、`frontend/src/features/revenue/RevenueDetailPage.tsx`、`frontend/src/features/approvals/ApprovalsPage.tsx`：格物「上传压缩包」迁至 `/capability/gewu-devices`（权控 `capability.gewu_devices:edit`）及各台账浮窗适配。
- `frontend/e2e/dashboard.spec.ts`、`workbench-refresh.spec.ts`：同步对齐下线高级分析后的前端用例。

## 3. 界面倒逼的后端数据与接口诉求
- **2026-12-16 负责人口径裁决**：沿用现有省分映射，无省分归属金额仅计入全国总额，31 省合计可小于全国总额；排产驾驶舱保留账号组织 Scope，仅 `national-summary` 与计收 `nationalProvinces` 豁免组织 Scope。
- **新增/变更查询入参**：
  - `GET /api/v1/projects`：新增 `coCreationBenchmark`（`true`/`false`）筛选参数；`industryCode` 仅匹配新 9 项标准行业。
  - `GET /api/v1/production/cockpit/overview`：支持单参数 `year=YYYY`（等价 `YYYY-01`~`YYYY-12`）。
- **新增/变更出参字段与枚举**：
  - 项目新建/普通编辑/列表/详情/导入/导出：新增必填布尔字段 `coCreationBenchmark`（默认 `false`，普通编辑直接生效不走重大变更审批）；`reference-data` 仅下发新 9 项行业枚举（能源、化工、电子、轻工、矿山、汽车、装备、钢铁、其他，默认其他），停用旧 41 项且存量回填为其他。
  - `GET /api/v1/revenue/cockpit/annual-overview`：补充 `nationalProvinces`（固定当年全国 31 省计收汇总，不受账号组织范围裁剪）。
  - `GET /api/v1/production/cockpit/overview`：返回除港澳台外完整 31 省列表（无数据省按 0 补齐），TOP 10 与 31 省明细均按累计计收降序。
  - 列表页当年全国汇总接口：`GET /api/v1/projects/national-summary`（校验 `projects:view`）、`GET /api/v1/revenue/national-summary`（校验 `revenue:view`）、`GET /api/v1/production/national-summary`（校验 `production:view`），均固定返回当年全国全量有效数据，不随账号组织范围或列表筛选条件变化。
- **新增按钮与交互动作**：
  - 格物压缩包归档接口 `/api/v1/capability/gewu-archives/*` 权限校验由 `capability.gewu:edit` 对齐调整为 `capability.gewu_devices:edit`。
  - `/projects` 列表页顶部新增「项目导入」「新建项目」动作按钮（原左侧导航「项目创建」已移除）。
