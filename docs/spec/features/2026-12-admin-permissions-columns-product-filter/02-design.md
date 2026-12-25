# 增量技术设计与契约锚点（02-design）

- **需求代号**：`2026-12-admin-permissions-columns-product-filter`
- **基线依据**：`docs/spec/features/2026-12-admin-permissions-columns-product-filter/01-prd.md`、`docs/spec/baseline/system-map.md`

## 1. 数据库迁移方案（`V99__formal_merges_and_governance_permissions.sql`）
- **版本校验**：`src/main/resources/db/migration/` 最新版本为 `V98__formal_batch_merge.sql`，本迁移取 `V99` 连续编号；**严禁 `CREATE TRIGGER`**。
- **幂等回填策略**（复用 `V91` 临时表模式，保护显式撤权 tombstone）：
  1. `identity_role_permission_default`：对已含 `projects:view` 的角色 `ON DUPLICATE KEY UPDATE` 幂等补齐 `projects.merges:view`、`projects.governance:view`；对已含 `projects:edit` 的角色幂等补齐 `projects.merges:edit`、`projects.governance:edit`。
  2. `identity_role_permission_grant`：建临时表 `v99_formal_subpage_additions`：
     - 角色具备活跃 `projects:view`（`deleted_at IS NULL`）且 `identity_role_permission_grant` 中无同 `(role_code, permission_key)` 任意记录（含已软删 tombstone）→ 写入 `projects.merges:view`、`projects.governance:view`。
     - 角色同时具备活跃 `projects:view` 与活跃 `projects:edit`（`deleted_at IS NULL`）且无同键任意记录 → 写入 `projects.merges:edit`、`projects.governance:edit`。
  3. `system_audit_event`：按 `role_code` 分组将 `v99_formal_subpage_additions` 写入 `event_type='MIGRATED'`、`resource_type='ROLE_PERMISSION_CONFIG'`、`detail=JSON_OBJECT('migration','V99','roleCode',role_code,'addedKeys',JSON_ARRAYAGG(permission_key),'removedKeys',JSON_ARRAY())`；重复执行临时表为空、零重复审计，末尾 `DROP TEMPORARY TABLE`。

## 2. 增量接口与权限契约
| operationId / 端点 | 增量变化 | 鉴权与边界约束 |
| :--- | :--- | :--- |
| `listFormalMerges` `GET /api/v1/formal-projects/merges` | 切权 | 改验 `projects.merges:view`（`FormalHistoryService.list`） |
| `previewFormalMerge` `POST /api/v1/formal-projects/merges/preview` | 切权 | 改验 `projects.merges:view`（原验 `projects:edit`） |
| `submitFormalMerge` `POST /api/v1/formal-projects/merges` | 切权 | 改验 `projects.merges:edit`；`ApprovalPolicyService.formalMergePolicy` 同步切 `projects.merges:edit` |
| `rollbackFormalMerge` `POST /api/v1/formal-projects/merges/{id}/rollback` | 切权 | 改验 `projects.merges:edit`（保留 `SYSTEM_ADMIN`/`GROUP_REVIEWER` 角色限制） |
| `getGovernanceOverview` `GET /api/v1/formal-projects/governance/overview` | 切权 | 改验 `projects.governance:view` |
| `governanceMutations` `POST /api/v1/formal-projects/governance/{attribution-conflict,invalid-biz-no,missing-province,negative-net}/...` | 切权 | 统一强验 `projects.governance:edit`；**移除 `resolve` 原 `:view` 回退分支**；`business`/`province` 叠加原 `revenue:edit` 范围校验；`/backfill` 维持 `SYSTEM_ADMIN` |
| `readListColumns` `GET /api/v1/list-columns/{list}` & `manageListColumns` `GET /api/v1/admin/list-columns` | 响应新增字段 | `Fixed` 与 `Configuration` 新增 `defaultHiddenFields: string[]`（来自 `ListColumnCatalog` 静态目录，无 DB DDL）；`hiddenFields` 语义不变（管理员全局隐藏，导出强剔除） |
| `listFormalProjects` `GET /api/v1/formal-projects` & `exportFormalProjects` `GET /api/v1/formal-projects/export` | 新增查询参数 | 新增 `products`（多值/逗号分隔，白名单 `NET5G`/`GEWU`/`BIG_DATA`/`WANGWU`，非法值 400）；`list` 新增 `sortField`/`sortDirection`；行 DTO 新增 `updatedAt` |
| `listBenchmarks` `GET /api/v1/benchmarks` | 新增排序参数与字段 | 新增 `sortField`/`sortDirection` 接入 `ListSorting`；`BenchmarkMapper.LEDGERS` 补 `updated_at` 并在 `Allocation.Row` 暴露 `updatedAt` |
| `listAgentReviews` `GET /api/v1/capability/agent-reviews` & `listGewuDevices` `GET /api/v1/capability/gewu-devices` | 新增排序参数与字段 | 补接 `sortField`/`sortDirection` + `ListSorting`；`GewuDeviceLedgerService.Row` 补 `updatedAt` |

## 3. 11 张台账新增字段、`defaultHiddenFields` 与排序白名单映射
- **双轨隐藏契约**：
  - `defaultHiddenFields`（目录静态定义，须与 `lockedFields` 互斥）：首屏默认折叠，用户可在 `ColumnSettingsPopover` 勾选开启，**不传入 `ListColumnHiddenProvider.hiddenFields()`，默认保留导出可选**。
  - 前端 `Preferences` 新增 `hiddenCustomized?: boolean`：首次访问、版本递增重置或旧缓存无 `hiddenCustomized` 时，对 `defaultHiddenFields`（非 `fixed`/`locked`）自动折叠，避免新增冷门列挤爆老用户首屏；用户点击「应用」置 `hiddenCustomized: true`。
- **11 张台账目录增量与 4A 不可排序例外**（其余列全部加入 `ListSortFields` 并允许管理员开关排序，统一空值排后 + 主键稳定排序）：
  - `FORMAL_PROJECTS`：新增默认折叠列 `bizNoFallback`、`industry`、`owner`、`scenario`、`signEntity`、`signDate`、`net5g`、`gewu`、`bigData`、`wangwu`、`attributionConflict`、`autoCreated`、`updatedAt`；**不可排序例外**：`fourProducts`（复合聚合）、`scenario`（长文本）；`pendingRevenue` 用 `CASE WHEN net5g..wangwu 全 NULL THEN NULL ELSE COALESCE(4项)-COALESCE(revenue_total,0) END`。
  - `PROJECTS`：新增默认折叠列 `projectCode`、`networkAmount`、`gewuAmount`、`bigDataAmount`、`wangwuAmount`、`provinceLeader`、`cityAccountManager`、`supportExperts`、`createdAt`、`updatedAt`；**不可排序例外**：`category`（多值标签）、`owners`、`supportExperts`（复合人员）；4 类产品金额在 `ProjectService` JPA Criteria 通过 `ProjectCategoryAmountEntity` 标量子查询排序。
  - `REVENUE`：按 `RevenueFields.FIELDS` 补齐 19 个明细字段 + `recognized-project-status`（均入 `defaultHiddenFields`），全量常规列经 `JSON_EXTRACT(e.source_fields,...)` 接入排序；无额外长文本例外。
  - `PRODUCTION`：仅补默认折叠列 `updatedAt`（不拆 6 个明细列）；**不可排序例外**：`category`、`introduction`、`remark`。
  - `BENCHMARKS`：补默认折叠列 `updatedAt`；全列可排序（`kind`/`title`/`ref`/`province_name`/`customer_name`/`benchmark`/`updated_at`）。
  - `GEWU` / `GEWU_DEVICE` / `WANGWU` / `AGENTS_LIVE` / `AGENTS_DEVELOPMENT` / `AGENT_REVIEWS`：`GEWU`/`GEWU_DEVICE` 补 `updated-at`（默认折叠）；`AGENTS_LIVE`/`AGENTS_DEVELOPMENT` 补 `智能体功能简述`（默认折叠）；**不可排序例外**：`GEWU.备注`、`GEWU_DEVICE.物模型 TDL`、`AGENTS_*.智能体功能简述`、`AGENT_REVIEWS.评审说明`；其余全放开。

## 4. 正式项目 `products` 筛选语义
- 参数白名单：`NET5G` / `GEWU` / `BIG_DATA` / `WANGWU`（空忽略，非法值/空串元素抛 400）。
- SQL 条件（多选 OR，与现有条件 AND）：任一选中产品满足 `COALESCE(p.<col>,0)>0 OR COALESCE(p.revenue_<col>,0)>0`（分别映射 `net5g`/`gewu`/`big_data`/`wangwu`）。
- 前端：`LEDGER_RULES.products = ['NET5G','GEWU','BIG_DATA','WANGWU']`（`cleanLedgerQuery` 已原生支持数组规则多值与去重），`formalApi.query()` 按 `params.append('products', v)` 透传至列表与导出。

## 5. 隐蔽边界清单（实施必防）
1. `ApprovalPolicyService.formalMergePolicy` 当前硬编码 `grantingRoleCodes(actor, "projects:edit")`，必须随 `FormalMergeService` 同步切为 `"projects.merges:edit"`，否则仅授 `projects.merges:edit` 时触发审批策略 403。
2. `FormalGovernanceService.resolve` 存在 `GROUP_REVIEWER`/`SYSTEM_ADMIN` 回退至 `projects:view` 的旧逻辑，必须删除以满足 `AC-02`（仅 `:view` 无 `:edit` 写操作必拒）；`business`/`province` 须在入口先验 `projects.governance:edit`。
3. `FormalProjectsPage.tsx` 与 `BenchmarksPage.tsx` 未复用 `PersonalizedTable`，表头排序同步须抽取公共 Hook（如 `useTableHeaderSort`）供三处统一复用，避免 URL / `ListSortingControl` 状态漂移。
4. `FormalData.Filter` 构造函数被 `FormalGovernanceService.overview` 直接调用，新增 `products` 时须提供兼容重载或同步更新调用点。
5. `adminRoutes.tsx` 中 `/admin/reminder-recipients` 硬编码无权跳转 `'/workbench'`，须改为默认 `fallbackRoute`。
