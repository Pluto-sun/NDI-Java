# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-revenue-region-scope/`
- **最高层测试接缝**：`RevenueIT`（覆盖 `V4` 迁移与历史回填、省/市/接口人/全国角色读写隔离、导入预检、审批/消息/驾驶舱及全国汇总例外）与无 Spring 纯 JUnit 单测（`ProvinceCityMatcherTest`、`RevenueAccessScopeTest`）。
- **高危复核点**：
  1. Flyway `V4__revenue_region_scope.sql` DDL（`city_id`、`recognized_province_id` STORED 生成列、两张复合索引）与幂等历史回填，严禁 `CREATE TRIGGER`。
  2. `RevenueAccessService.Access` 四类角色（全国/接口人/省级/地市）多角色并集授权及缺失 `provinceId`/`cityId` 恒 `FALSE` 防穿透。
  3. `RevenueMapper.readScope` 零 JSON 提取、零 `LIKE` 扫描，覆盖台账/详情/导出/审批单/待办/消息/`readableIds`/驾驶舱本域明细；省级跨省认定归属记录只读不可编辑/删除。
  4. 地市角色新增/导入/编辑来源本市兜底（不改原始 `source_fields` 文本）与跨省/具体组织/异市拦截（导入预检返回可修正错误提示而非 403）。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单

| 切片编号 | 依赖 | 覆盖 AC | 涉及表与代码模块 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-01`, `AC-02` | 表：`revenue_entry`（`V4__revenue_region_scope.sql`：新增 `city_id`、`recognized_province_id` STORED 生成列、`ix_revenue_province_city_active`、`ix_revenue_recognized_province_active` 及幂等历史回填） | 空库与历史数据迁移幂等；生成列与 `recognition->>'$.integratedProvinceId'` 一致；无 `CREATE TRIGGER` | `[v]` |
| `SLICE-02` | 无 | `AC-02` | 包：`com.pluto.ndi.organization.service`（公共工具 `ProvinceCityMatcher` + `OrganizationDirectory.matchEnabledCityId` + `OrganizationService` 实现） | 一级精确/简称、二级剥离省名与组织前后缀、三级省内唯一包含；省本部/具体组织/歧义/异省/空值返回空；通过 Modulith 架构测试 | `[v]` |
| `SLICE-03` | `SLICE-01`, `SLICE-02` | `AC-03`, `AC-04`, `AC-05`, `AC-06`, `AC-07`, `AC-08` | 模块：`revenue`（`RevenueAccessService`、`RevenueFields`、`Revenue`、`RevenueMapper`、`RevenueSourceMapper`、`RevenueService`、`RevenueSourceService`、`RevenueAnnualOverviewService`、`RevenueSchedulingReport`） | 四类角色读隔离与多角色并集；写校验与地市兜底；导入预检友好报错；编辑/认定变更实时同步 `city_id`/`recognized_province_id`；全国汇总例外不变 | `[v]` |
| `SLICE-04` | `SLICE-01`, `SLICE-02`, `SLICE-03` | `AC-01`~`AC-08` | 测试：`ProvinceCityMatcherTest`、`RevenueAccessScopeTest`、`RevenueIT`（`@Nested` 聚合 `RegionScope` 与 `RegionScopeMigration`）、`scripts/test_registry.py` | 定向单测 + `ApplicationArchitectureTest` + 文档预算检查通过；`RevenueIT` 交由收尾验证统一执行 | `[v]` |

## 4. 测试覆盖映射

| AC | 纯 JUnit 单测 | 集成测试（`RevenueIT` `@Nested`） |
| :--- | :--- | :--- |
| `AC-01` | `ApplicationArchitectureTest`（禁触发器/模块边界） | `RegionScopeMigration`（V3→V4 迁移、索引、STORED 列一致性、幂等） |
| `AC-02` | `ProvinceCityMatcherTest`、`RevenueFieldsTest` | `RegionScopeMigration`（历史回填）+ `RegionScope`（新增/导入/编辑落库） |
| `AC-03` | `RevenueAccessScopeTest` | `RegionScope`（地市列表/详情/导出/审批/消息/403 越权拦截） |
| `AC-04` | `RevenueAccessScopeTest` | `RegionScope`（地市留空与自由文本兜底、异省/具体组织/异市拦截、导入预检提示、删改原记录校验） |
| `AC-05` | `RevenueAccessScopeTest` | `RegionScope`（省级三类可见并集、跨省认定归属只读不可编辑/删除） |
| `AC-06` | `RevenueAccessScopeTest` | `RegionScope`（全国/接口人范围不变、多角色并集） |
| `AC-07` | `RevenueNationalSummaryTest` | `RegionScope`（省/市访问 `national-summary` 与驾驶舱 `nationalProvinces`） |
| `AC-08` | `RevenueAccessScopeTest` | `RegionScope`（编辑地市与变更认定归属省后实时生效） |
