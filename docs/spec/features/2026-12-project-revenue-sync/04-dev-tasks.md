# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-project-revenue-sync/`（引用 `01-prd.md` `AC-01`~`AC-12`、`02-openapi.yaml` `operationId`、`03-schema.sql` `V92`）
- **最高层测试接缝**：
  - 后端域级集测：`ApplicationMySqlIT` 域内 `*IT`（覆盖计收认定/编辑/导入/软删/`delete-filtered` → 正式项目同步/归属冲突/历史回填 → 计收驾驶舱切源）
  - 端到端链路：PC `/revenue` → `/projects` → `/workbench` & `/workbench/revenue` & `/workbench/scheduling`（`scripts/run-project-e2e.sh`）
- **Spring Modulith 边界**：`formal` 须通过 `@NamedInterface` 暴露计收同步入口（供 `revenue` 调用）与格物签约/计收只读报表（供 `RevenueAnnualOverviewService` 替换旧 `GewuContractReport`），严禁跨模块直连内部 Mapper。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（同 Worktree 串行执行；重切片拆 后端层 → 前端/E2E 层控单 Worker ≤ 40 事件）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与关键源码（后端 / 前端） | 自测要点与存量断言同步 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01a` | 无 | `AC-02`~`AC-07`, `AC-09` | 表：`V92__formal_project_revenue_sync.sql`（`formal_project`、`revenue_entry`、`formal_revenue_backfill_run`）；后端：`formal/service/FormalRevenueSyncCalculator`（纯逻辑） | 纯 JUnit `*Test`：15 位 `BigDecimal` 零截断换算、四类映射+关键词兜底、状态矩阵（含无签约额/负向冲销/净零留档）、名称锁定与归属冲突判定 | `[v]` |
| `SLICE-01b` | `SLICE-01a` | `AC-02`~`AC-10`, `triggerFormalRevenueBackfill`, `getLatestFormalRevenueBackfill` | 后端：`formal/service/`（`@NamedInterface` 同步服务、启动一次性幂等回填、`FormalService`、`FormalBatchService`、`ConversionLedger`）、`formal/mapper/FormalMapper.java`、`formal/controller/FormalBackfillController.java` | 继承 `ApplicationMySqlIT` 域集测：自动建项（`contract_amount=NULL`、`province_id` 非空）、先建项后人工/导入/商机转签合并补全、历史回填启动幂等+管理员重跑及清查清单 | `[v]` |
| `SLICE-02a` | `SLICE-01b` | `AC-01`, `AC-02`, `AC-07`, `AC-08`, `createRevenueEntry`, `updateRevenueSource`, `deleteFilteredRevenueEntries` | 后端：`revenue/util/RevenueFields.java`、`revenue/service/RevenueService.java`、`RevenueImportService.java`、`RevenueSourceService.java`、`RevenueDeletionService.java`、`revenue/mapper/RevenueMapper.java` | 域集测：网络化空业务号拦截；新增直认/审批/改来源/导入/软删/`delete-filtered` 全路径同事务同步、改编号双边重算、纯自动建项条数归零自动软删 | `[v]` |
| `SLICE-02b` | `SLICE-02a` | `AC-01` | 前端：`features/revenue/RevenueFieldsForm.tsx`、`ImportRevenuePage.tsx`、`RevenueSourceForm.tsx` | 网络化业务号码必填星标与内联提示、导入预检错误展示、`data-testid` 补齐；`npm run format:check && npm run build` | `[ ]` |
| `SLICE-03a` | `SLICE-01b` | `AC-03`, `AC-05`, `AC-07`, `AC-09`, `listFormalProjects`, `getFormalProjectDetail` | 后端：`formal/mapper/FormalMapper.java`、`formal/service/FormalService.java`、`formal/dto/FormalData.java`、`Products.java`（处理无签约额 `null` 及 `计收完成` 软删校验） | 域集测：列表/详情返回 `attributionConflict`、`autoCreated`、`linkedRevenueSummary`、`completionRate=null`；`revenue_status='计收完成'` 不可软删 | `[ ]` |
| `SLICE-03b` | `SLICE-03a` | `AC-03`, `AC-07`, `AC-09`, `listFormalProjects`, `getFormalProjectDetail` | 前端：`features/formal-projects/types.ts`、`api.ts`、`FormalProjectsPage.tsx`、`FormalProjectDetailPage.tsx`、`FormalProjectCreatePage.tsx` | 归属冲突 `StatusTag`、新五态枚举与筛选项、无签约额待计收/完成率 `—`、详情有效计收明细汇总；同步 `formal-project-single.spec.ts` / `formal-project-batch.spec.ts` | `[ ]` |
| `SLICE-04a` | `SLICE-01b` | `AC-11`, `getRevenueAnnualOverview` | 后端：`formal/service/FormalGewuReport`（`@NamedInterface`）、`revenue/service/RevenueAnnualOverviewService.java`（切源至 `formal_project` 当年签约且 `gewu>0`） | 域集测：验证格物签约额、已计收额、差距及冲突均源自 `formal_project` 且遵循组织 Scope | `[ ]` |
| `SLICE-04b` | `SLICE-04a` | `AC-11`, `AC-12` | 前端：`shared/cockpit/moneyFormat.ts`、`CockpitShell.tsx`、`shared/projects/stageMeta.ts`、`shared/auth/permissions.ts`、`app/ModuleNavigation.tsx`、`app/pageTitle.ts`、`features/workbench/*`、`features/revenue-cockpit/*`、`features/scheduling-cockpit/*` | 统一万元（2 位小数+千分位，禁切亿元，确认 `wangwu-cockpit` Token 未改动）；`/workbench` 更名「商机驾驶舱」与五阶段同步；同步存量 E2E 断言（见第 4 节） | `[ ]` |

## 4. 需同步的存量 E2E / 单测断言与高风险清单
- **存量 E2E 断言同步范围（`SLICE-04b`）**：
  - 驾驶舱更名「项目管理驾驶舱」→「商机驾驶舱」：`dashboard.spec.ts`、`module-navigation.spec.ts`、`revenue-cockpit.spec.ts`、`pack1-antd-health.spec.ts`、`batch-delete-and-topbar.spec.ts`
  - 金额单位去除「亿元」统一「万元」：`scheduling-cockpit.spec.ts`、`revenue-cockpit.spec.ts`、`cockpit.unit.mts`、`revenue-precision.unit.mts`
- **存量正式项目断言同步（`SLICE-03b`）**：`formal-project-single.spec.ts`、`formal-project-batch.spec.ts`（状态枚举 `'计收中'`→`'部分计收'`、`'已完成'`→`'计收完成'`）
- **高风险与回归点**：`V92` DDL 变更（删除 V87 匿名约束 `formal_project_chk_2` 须在 MySQL 8.4 集测验真）；`delete-filtered` 物理删前须先捕获受影响 `(sync_ref_type, sync_ref_no)` 集合再同事务重算；`Products` 构造器对 `null` 的默认归零逻辑需在无签约额行区分 `products = null`。
