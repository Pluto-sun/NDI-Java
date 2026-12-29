# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-formal-region-scope`
- **是否涉及界面改动**：否（无界面改动，确认后直转开发实施，跳过 UI；属**高危路径**：涉及权限数据范围 + Flyway DDL 与历史数据回填）

## A. 界面与交互改动清单
- **端别与路由**：无界面改动（PC `/projects` 列表、详情、导出、合并与异常治理复用现有页面与只读态展示逻辑，后端通过既有 `canEdit` / `canEditNumber` 字段控制按钮可用性）。

## B. 功能与业务逻辑清单
- **写入期来源省/市智能归一化与持久化**：
  - `formal_project` 表顺延当前最新 Flyway 版本号新增 2 个可空 UUID 索引列（`source_province_id`、`source_city_id`）及对应复合二级索引（含 `active_key`），并执行 1 次幂等历史数据回填；全程零数据库触发器、查询侧零文本 `LIKE` 扫描。
  - **来源省分归一化**：复用 `organization` 模块启用省分目录及 `ProvinceCityMatcher.shortProvinceName`，将 `source_province`（支持启用省全称与标准简称）解析为 `source_province_id`；空白、未命中或歧义置 `NULL`。
  - **来源地市归一化**：当 `source_province_id` 命中时，**直接复用** `com.pluto.ndi.organization.service.ProvinceCityMatcher.match`（三级内存规则：全称/简称精确 → 去省名与组织前后缀 → 省内启用地市简称唯一包含），基于 `source_org` 解析 `source_city_id`；省本部、具体组织、未命中或歧义一律置 `NULL`，严禁另写第二套匹配口径。
  - **全写入入口同步刷新**：正式项目新建、编辑、导入、商机转签、计收同步自动建项/回填更新，在落库前统一计算并写入 `source_province_id` 与 `source_city_id`；编辑变更 `source_province` 或 `source_org` 时同事务重算两列；历史回填迁移对存量全量记录按同一规则幂等补齐（重复执行无副作用、不破坏业务字段与版本号）。
- **正式项目省/市区域隔离权限（读/写边界）**：
  - **可见性新 `Scope`（明细列表、详情、导出、异常治理视图、格物报表明细、合并列表/预览与号段查重）**：
    - **全国角色（`NATIONAL`）**：不受省市限制，保持现状。
    - **省级角色（`PROVINCE`）**：`province_id IN (授权省)` OR `source_province_id IN (授权省)`；多角色叠合附带地市时同步并集 `city_id` / `source_city_id`。
    - **地市角色（`CITY`）**：`city_id = 本市` OR `source_city_id = 本市`（计收自动建项即使 `city_id` 为空，只要来源省+来源组织归一化命中本市即可见）。
    - **全国聚合指标例外**：`/api/v1/formal-projects/national-kpis` 保持现状（仅校验 `projects:view`，返回当年全国有效聚合指标）。
  - **写操作权限与只读保护**：
    - 新建、编辑、改号、导入覆盖、单条/批量软删、合并发起/撤销、异常治理写操作与标杆分配，严格维持既有基于归属省/市（`province_id` / `city_id`）的写 `ProjectDataScope` 校验。
    - 仅因来源省/来源地市命中可见、但归属省/市超出当前账号写权限范围的记录（如归属他省但来源于本省，或归属他市但来源于本市）为**只读可见**（详情与列表返回 `canEdit=false`、`canEditNumber=false`，直接调用写接口返回 403）。
    - 纯自动建项（`autoCreated=true` 且无签约额且未人工编辑）被手动新建/导入/转签补录合入时，维持既有仅校验补录后归属范围的规则，不因历史 `city_id` 为空而阻塞。

## C. 业务验收标准（AC）
- [ ] `AC-01`：**复用公共归一化工具**：后端统一调用 `organization.service.ProvinceCityMatcher` 解析 `source_city_id`，无重复地市匹配实现；针对省全称/简称、常见联通组织前后缀、省内简称唯一包含、省本部/具体组织/歧义/空值等场景有纯 JUnit 单测覆盖。
- [ ] `AC-02`：**Flyway 增量迁移与幂等回填**：顺延最新版本号的 Flyway 脚本完成 `source_province_id`、`source_city_id` 两列及复合索引创建与存量数据回填，在隔离 MySQL 容器通过 `ddl-auto=validate` 与完整迁移演练，执行计划命中二级索引且无文本 `LIKE` 扫描。
- [ ] `AC-03`：**全写入入口实时落库**：新建、编辑（含修改来源省/来源组织）、批量导入、商机转签与计收自动建项/回填更新后，`source_province_id` 与 `source_city_id` 均与最新 `source_province`/`source_org` 一致。
- [ ] `AC-04`：**省级角色双口径可见与只读边界**：省级账号在 `/projects` 列表、详情、导出、异常治理视图、格物报表明细与合并查看中，可看到「归属本省」及「归属他省但来源本省」的正式项目；归属他省的来源本省项目标记 `canEdit=false`、`canEditNumber=false`，编辑/改号/删除/合并/治理写接口均返回 403。
- [ ] `AC-05`：**地市角色双口径可见（含自动建项）与只读边界**：地市账号可见「归属本市」及「来源省+来源组织归一化命中本市（含 `city_id` 为空的自动建项）」的正式项目，不可见本省他市及外省无关项目；归属他市但来源本市的项目为只读不可写。
- [ ] `AC-06`：**全国角色与全国聚合例外不变**：全国角色（含系统管理员、集团等）可见范围不变；`/api/v1/formal-projects/national-kpis` 对省/市角色仍返回当年全国有效聚合指标，不受区域 `Scope` 裁剪。
- [ ] `AC-07`：**商机域零回归**：`/opportunities` 商机列表、详情与导出维持既有归属省市隔离规则不变；关联商机展示仍按 `opportunities:view` 既有范围过滤。
- [ ] `AC-08`：**高危安全与回归门禁**：权限与迁移相关变更通过后端单测、`ApplicationMySqlIT` / `SharedMySqlIT` 迁移与权限集测、`verify-gate.sh` 正式项目域回归及 `check-high-risk.sh` 高危复核。

## D. 本期不做（Out of Scope）
- 不调整商机（`/opportunities`）、排产（`/scheduling`）、计收（`/revenue`）与能力指标模块的区域隔离规则。
- 不新增前端筛选控件（如“按来源省/来源地市筛选”）或页面布局改动。
- 不对历史无有效来源省分、省本部、具体组织或存在多地市歧义的文本做人工补录界面（保持 `source_city_id = NULL`）。
