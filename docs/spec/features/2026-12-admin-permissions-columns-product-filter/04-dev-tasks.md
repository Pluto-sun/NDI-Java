# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-admin-permissions-columns-product-filter/`
- **增量设计契约**：`02-design.md`（V99 迁移、接口切权、`defaultHiddenFields`、11 表列/排序映射、`products` 筛选）
- **最高层测试接缝**：
  - 权限与迁移：`RolePermissionMigrationIT` / `FormalProjectIT` + `/admin/permissions` 与 `/projects/{merges,governance}` 路由守卫
  - 列配置、排序与筛选：`ListColumnConfigurationServiceTest` / 各域 `*IT` + `/admin/list-columns`、`/projects`、`/benchmarks` 及 `PersonalizedTable` 表头排序与导出链路

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 拆层建议 | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-01`, `AC-02`, `AC-03`; `listFormalMerges`, `previewFormalMerge`, `submitFormalMerge`, `rollbackFormalMerge`, `getGovernanceOverview`, `governanceMutations` | **重切片**：拆「后端层 → 前端层」2 个串行短 Worker | `[v]` |
| `SLICE-02` | 无 | `AC-04`; `readListColumns`, `manageListColumns`, 10 台账导出接口 | **重切片**：拆「后端层 → 前端层」2 个串行短 Worker | `[v]` |
| `SLICE-03` | `SLICE-02` | `AC-05`; `listFormalProjects`, `listBenchmarks`, `listAgentReviews`, `listGewuDevices` 及余下 7 表列表排序 | **重切片**：拆「后端层 → 前端层」2 个串行短 Worker | `[v]` |
| `SLICE-04` | `SLICE-02` | `AC-06`; `listFormalProjects`, `exportFormalProjects` | **轻量切片**：单全栈短 Worker 闭环 | `[ ]` |

## 4. 切片明细（涉及文件、契约要点与目标验证命令）

### `SLICE-01`：角色权限全站补齐、V99 幂等迁移与防漏配门禁（后端层 → 前端层）
- **后端层涉及文件**：
  - `src/main/resources/db/migration/V99__formal_merges_and_governance_permissions.sql`
  - `src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java`
  - `src/main/java/com/pluto/ndi/identity/service/ApprovalPolicyService.java`（`formalMergePolicy` 切 `projects.merges:edit`）
  - `src/main/java/com/pluto/ndi/formal/service/{FormalMergeService,FormalHistoryService,FormalGovernanceService}.java`
- **前端层涉及文件**：
  - `frontend/src/shared/auth/permissions.ts`、`frontend/src/features/admin/PermissionMatrix.tsx`
  - `frontend/src/app/{ModuleNavigation,routes,adminRoutes}.tsx`
  - `frontend/src/features/formal-projects/{FormalProjectsPage,FormalProjectMergesPage,RevenueGovernancePage}.tsx`
- **增量契约要点**：见 `02-design.md §1–§2`（4 新权限码、V99 幂等无触发器回填与审计、`resolve` 去 `:view` 回退、`/admin/reminder-recipients` 改 `fallbackRoute`、10 锁定系统页说明区、前后端菜单/权限码防漏配单测）。
- **目标验证命令**：
  - 后端：`./mvnw -q -Dtest=RolePermissionMigrationIT,FormalPermissionMigrationIT,FormalProjectIT test`（含新建权限码校验单测）
  - 前端：`node --test frontend/tests/navigation.test.mjs frontend/tests/merge-governance.test.mjs frontend/tests/permission-coverage.test.mjs && (cd frontend && npm run format:check && npm run build)`

### `SLICE-02`：11 张台账全量字段补齐、默认折叠语义与导出白名单同源（后端层 → 前端层）
- **后端层涉及文件**：
  - `src/main/java/com/pluto/ndi/administration/domain/ListColumnCatalog.java`
  - `src/main/java/com/pluto/ndi/administration/service/ListColumnConfigurationService.java`
  - `src/main/java/com/pluto/ndi/formal/{mapper/FormalMapper,service/FormalExport}.java`
  - `src/main/java/com/pluto/ndi/projects/{domain/ProjectExportField,mapper/BenchmarkMapper,dto/Allocation}.java`
  - `src/main/java/com/pluto/ndi/revenue/controller/RevenueController.java`、`src/main/java/com/pluto/ndi/production/controller/ProductionPlanController.java`
  - `src/main/java/com/pluto/ndi/capabilities/{GewuDeploymentController,IntelligenceController,device/service/GewuDeviceLedgerService,device/controller/GewuDeviceLedgerController}.java`
- **前端层涉及文件**：
  - `frontend/src/shared/list-columns/{api,columnState,preferences,useTableColumnPreferences,ColumnSettingsPopover}.ts(x)`
  - `frontend/src/features/admin/ListColumnAdministrationPage.tsx`
  - 11 表前端列定义：`FormalProjectsPage.tsx`、`ProjectColumns.tsx`、`RevenueColumns.tsx`、`ProductionColumns.tsx`、`BenchmarksPage.tsx`、`GewuDeployments.tsx`、`GewuDevicesPage.tsx`、`RecordList.tsx`、`ReviewList.tsx`
- **增量契约要点**：见 `02-design.md §3`（`defaultHiddenFields` 静态目录返回、导出仅剔除管理员 `hiddenFields`、`hiddenCustomized` 保护老缓存首屏、`/admin/list-columns` 展示「默认折叠」Tag 与说明 Tooltip）。
- **目标验证命令**：
  - 后端：`./mvnw -q -Dtest=ListColumnConfigurationServiceTest,ExportColumnSelectorTest,FormalExportTest test`
  - 前端：`node --test frontend/tests/formal-projects.test.mjs frontend/tests/capability-ledger.test.mjs && (cd frontend && npm run format:check && npm run build)`

### `SLICE-03`：全站 11 张台账服务端白名单排序与表头点击交互（后端层 → 前端层）
- **后端层涉及文件**：
  - `src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java`
  - `src/main/java/com/pluto/ndi/formal/{controller/FormalController,service/FormalService,mapper/FormalMapper}.java`
  - `src/main/java/com/pluto/ndi/projects/{controller/AllocationController,service/BenchmarkService,mapper/BenchmarkMapper,service/ProjectService}.java`
  - `src/main/java/com/pluto/ndi/capabilities/{review/controller/AgentReviewController,review/service/AgentReviewService,device/controller/GewuDeviceLedgerController,device/service/GewuDeviceLedgerService}.java`
- **前端层涉及文件**：
  - `frontend/src/shared/list-columns/{PersonalizedTable,ListSortingControl,useTableHeaderSort}.ts(x)`
  - `frontend/src/features/formal-projects/{FormalProjectsPage,api}.ts(x)`、`frontend/src/features/benchmarks/{BenchmarksPage,api}.ts(x)`
  - `frontend/src/features/capabilities/{GewuDevicesPage,ReviewList}.tsx`、`frontend/src/features/admin/ListColumnAdministrationPage.tsx`
- **增量契约要点**：见 `02-design.md §3`（除 4A 例外列外全量白名单排序、4 表补接 `ListSorting`、`PROJECTS` 4 类产品金额 Criteria 标量子查询排序、Antd 表头 `sorter: true` + `sortOrder` 受控与 URL/`ListSortingControl` 双向同步、换序重置 `page=0`、不可排序列置灰附原因 Tooltip）。
- **目标验证命令**：
  - 后端：`./mvnw -q -Dtest=ListColumnConfigurationServiceTest,FormalProjectIT,GewuDevicesAndAgentReviewsIT,RevenueIT,ProductionPlanIT test`
  - 前端：`node --test frontend/tests/formal-projects.test.mjs frontend/tests/benchmark-provinces.test.mjs && (cd frontend && npm run format:check && npm run build)`

### `SLICE-04`：正式项目「所属产品」四类多选筛选与导出透传（单全栈短 Worker）
- **涉及文件**：
  - 后端：`src/main/java/com/pluto/ndi/formal/{dto/FormalData,controller/FormalController,service/FormalService,mapper/FormalMapper}.java`
  - 前端：`frontend/src/features/formal-projects/{FormalProjectsPage,types,api}.ts(x)`
- **增量契约要点**：见 `02-design.md §4`（`products` 白名单 `NET5G`/`GEWU`/`BIG_DATA`/`WANGWU` 非法 400、多选 OR 命中签约额或净计收额 > 0、与其余筛选 AND、`FilterForm` 多选下拉 + `LEDGER_RULES` + 命名视图 + 导出透传）。
- **目标验证命令**：
  - 后端：`./mvnw -q -Dtest=FormalRulesTest,FormalProjectIT test`
  - 前端：`node --test frontend/tests/formal-projects.test.mjs && (cd frontend && npm run format:check && npm run build)`
