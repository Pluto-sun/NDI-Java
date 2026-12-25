# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-admin-permissions-columns-product-filter`
- **是否涉及界面改动**：否（仅复用现网公共壳 `/admin/permissions`、`/admin/list-columns`、`FilterForm`、`PersonalizedTable` 及 Antd 原生表头排序，无新增页面与大排版改造；Gate 1 已拍板跳过 UI 阶段直转 `ndi-developer`）
- **状态**：已锁定（Gate 1 确认 1A / 2A / 3A / 4A / 5A）

## A. 界面与交互改动清单
- **端别与路由**：PC 桌面端
  - `/admin/permissions`（角色权限配置页）
  - `/admin/list-columns`（列表列配置页签）
  - `/projects`（正式项目列表页）及全站 11 张业务台账表头排序交互
  - `/projects/merges`（合并记录页）、`/projects/governance`（异常计收治理页）导航与路由守卫
- **改动明细**：
  1. **角色权限矩阵补齐（`/admin/permissions`）**：
     - 在「项目管理（正式项目台账）」分组下新增「合并记录（`/projects/merges`）」与「异常计收治理（`/projects/governance`）」两行独立权限配置，复用现有 `PermissionMatrix` 勾选与 `view` 联动逻辑。
     - 保留并强化「仅系统管理员专属页（锁定，不可向其他角色开放）」说明区，完整列出 10 个纯系统配置页（含审批规则、列表列配置、历史快照、组织归属省份等）。
     - 侧边栏 `ModuleNavigation`、路由守卫 `routes.tsx` 及页内发起合并/撤销/异常治理按钮改为消费新权限码；`/admin/reminder-recipients` 无权回退路径统一为 `fallbackRoute`。
  2. **列表列配置与表头服务端排序（`/admin/list-columns` + 11 张台账）**：
     - `/admin/list-columns` 展示 11 张台账补齐后的全量业务字段，放开各表所有合规字段的「允许排序」开关（无法排序的例外列置灰并附 Tooltip 说明原因）。
     - 在 `/admin/list-columns` 字段列表中为「默认折叠列」附带清晰的辅助标签（如 `默认折叠` Tag）及说明 Tooltip，明确区分「默认折叠（首屏不默认展示，用户可在表格列设置自行勾选开启，默认保留导出可选）」与「全局隐藏（管理员禁用，全员列表不可见且导出强制剔除）」。
     - `PersonalizedTable` 及 `/projects`、`/benchmarks` 表格接入 Antd 原生列头排序（`sorter: true` + `sortOrder` 受控），仅对管理员开启 `sortableFields` 的列启用点击表头排序（升序/降序/恢复默认循环），与 URL `sortField` / `sortDirection` 及现有 `ListSortingControl` 双向同步，切换排序重置 `page=0`。
  3. **正式项目「所属产品」筛选（`/projects`）**：
     - 在顶部 `FilterForm` 增加多选下拉「所属产品」，固定四项：`专网`、`格物`、`大数据`、`万悟`（支持清空与多选）。
     - 筛选条件纳入 URL 查询参数（`products`）、`LEDGER_RULES` 校验、命名视图持久化，并在导出时透传。

## B. 功能与业务逻辑清单
- **1. 角色权限全站覆盖与防漏配（1A）**：
  - 后端 `RolePermissionKey` 新增 4 个可配置权限码：`projects.merges:view`、`projects.merges:edit`、`projects.governance:view`、`projects.governance:edit`（操作键强依赖同域 `:view`）。
  - 后端鉴权切源：`FormalMergeController/Service` 读接口（列表/详情/预览）改验 `projects.merges:view`，写接口（发起合并/撤销合并）改验 `projects.merges:edit`（继续叠加既有组织 Scope 与 `ApprovalPolicyService` 审批策略）；`FormalGovernanceController/Service` 计数/列表改验 `projects.governance:view`，治理补正/重算/确认归属改验 `projects.governance:edit`，全量历史计收回填重跑维持 `SYSTEM_ADMIN` 专属。
  - Flyway 迁移（`V99`）幂等回填：按现网等价权限为存量角色回填 `identity_role_permission_default` 与 `identity_role_permission_grant`（具备活跃 `projects:view` → 回填 `projects.merges:view` + `projects.governance:view`；具备活跃 `projects:edit` → 回填 `projects.merges:edit` + `projects.governance:edit`），不覆盖已显式撤权记录，并写入 `system_audit_event`。
  - 机械防漏配校验：新增前后端自动化单测，强制校验侧边栏全部业务菜单路由均归属 `PERMISSION_MODULE_GROUPS` 或 `LOCKED_ADMIN_PAGES`（`/account` 除外），且前后端可配置权限码集合完全一致。
- **2. 11 张台账全量字段补齐、默认折叠与服务端排序（2A / 3A / 4A）**：
  - `ListColumnCatalog` 补齐 11 张台账缺失业务字段并与导出白名单（`ExportColumnSelector` / `ProjectExportField`）保持同源映射，同时在目录层区分 `defaultHiddenFields`（默认折叠，用户可在个人列设置自行勾选开启、默认保留导出可选）与管理员 `hiddenFields`（全局隐藏，禁止展示与导出）：
    - `FORMAL_PROJECTS`：补齐编号状态（`bizNoFallback`）、客户所属行业、负责人、应用场景、签约主体、签约日期、5G/格物/工业大数据/万悟 4 签约分列、归属冲突、自动建项、更新时间（新增冷门/明细列归入默认折叠）。
    - `PROJECTS`（商机）：补齐项目编号、4 类产品金额、省分负责人、地市客户经理、产品单位支撑专家、创建时间、更新时间（新增列归入默认折叠）。
    - `REVENUE`（计收）：全量补齐 `RevenueFields` 剩余 19 个明细字段（月账期、系统分类、业务号码/项目编号、产品线/名称、项目经理 ID/姓名、合同名称、审签日期、自然客户 ID/名称、产品编码/名称、一至四级行业、是否工业、税率、认定项目状态；均归入默认折叠）。
    - `PRODUCTION`（排产）：维持现有 4 类产品聚合列并补齐「更新时间」（默认折叠），不拆分 6 个下单/计收明细列。
    - `BENCHMARKS`、`GEWU`、`GEWU_DEVICE`、`WANGWU`、`AGENTS_LIVE`、`AGENTS_DEVELOPMENT`、`AGENT_REVIEWS`：补齐各自缺失的 `updatedAt`（更新时间）及 `智能体功能简述`（默认折叠）。
  - 服务端白名单排序：全面补齐 `ListSortFields` 映射，`FormalMapper`、`BenchmarkService`、`AgentReview` 及其余 8 张台账全部接入 `ListSorting` 统一白名单解析（严禁客户端传入 SQL 表达式；空值统一排后，尾部追加主键稳定排序；配置撤销后旧链接自动降级默认排序）。
  - 不可排序例外清单（4A）：仅排除操作列/勾选列、多值标签列（商机/排产三化类别）、复合聚合展示列（正式项目「四类产品(万)」合并列、商机 `owners`/`supportExperts`）及长文本/代码列（应用场景、产品简介、备注、智能体功能简述、评审说明、物模型 TDL）；其余常规字段全部放开管理员排序开关。
- **3. 正式项目「所属产品」四类筛选（5A）**：
  - `FormalController` 列表与导出接口新增多值参数 `products`（白名单枚举：`NET5G`、`GEWU`、`BIG_DATA`、`WANGWU`，非法值返回 400）。
  - `FormalMapper` 查询条件：多选为 OR 语义，命中任一所选产品即返回；单产品判定基于 `formal_project` 已实时同步的预聚合列，满足「对应产品签约额 > 0 OR 净计收额 > 0」（`COALESCE(p.<col>, 0) > 0 OR COALESCE(p.revenue_<col>, 0) > 0`），并与现有组织 Scope、关键词、年份、省分、状态等条件取 AND 叠加。

## C. 业务验收标准（AC）
- [ ] `AC-01`：`/admin/permissions` 完整覆盖全站 21 个业务页（含新增「合并记录」「异常计收治理」）及 10 个锁定系统管理员页清单；单测验证菜单路由与前后端权限码零遗漏。
- [ ] `AC-02`：关闭某角色 `projects.merges:view` 或 `projects.governance:view` 后，侧边栏入口隐藏、直访路由被拦截、对应后端读/写接口返回 403；仅开 `:view` 不开 `:edit` 时只读可见且写操作被拒。
- [ ] `AC-03`：Flyway 迁移执行后，存量角色自动获得等价 `projects.merges:*` 与 `projects.governance:*` 权限，老账号升级不丢菜单；重复执行幂等且有审计记录。
- [ ] `AC-04`：`/admin/list-columns` 展示 11 张台账补齐后的全量字段，并以清晰标签/说明区分「默认折叠」与「全局隐藏」；默认折叠列首次不挤爆首屏且用户可自行勾选开启与导出，全局隐藏列全员不可见且导出剔除。
- [ ] `AC-05`：11 张台账（含正式项目、标杆分配、智能体评审、格物明细、计收等）除例外列外全部可在 `/admin/list-columns` 开关排序；前端点击已放开列的表头走服务端分页排序，URL 参数同步，未放开列或非法 `sortField` 无法注入或排序。
- [ ] `AC-06`：`/projects` 顶部「所属产品」支持多选 `专网/格物/大数据/万悟`，单选与多选（OR 语义）均正确命中「对应产品签约额 > 0 OR 净计收额 > 0」的正式项目，且分页总数、刷新回显与导出结果一致。

## D. 本期不做（Out of Scope）
- 不改造审批流引擎与 `/admin/approval-policies` 规则配置结构。
- 不调整 `/benchmarks` 无导入导出的既有定位，不新增新的业务台账页面。
- 不对非本次涉及的驾驶舱大屏增加新图表或新筛选项；不将 10 个 `LOCKED_ADMIN_PAGES` 系统管理页放开给非 `SYSTEM_ADMIN` 角色。
