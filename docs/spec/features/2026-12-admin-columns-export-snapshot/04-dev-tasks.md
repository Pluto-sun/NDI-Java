# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-admin-columns-export-snapshot/`（`01-prd.md`、`01b-ui-spec.md`）
- **基线与迁移连续性**：`HEAD`（`55ad230`）与 `main` 同步无落后，双方最新 Flyway 迁移均为 `V94__unified_approval_policy.sql`；编码前**无需合并 `main`**，增量迁移从 `V95` 顺序递增。
- **最高层测试接缝**：
  - 后端：`GET/PUT /api/v1/admin/list-columns`、`GET/PUT /api/v1/admin/import-templates/{templateKey}`、10 处导出接口（`fields` 参数）、`POST /api/v1/admin/historical-snapshots/imports/{id}/confirm`（覆盖强确认）。
  - 前端：PC 端 `/admin/list-columns`（双 Tab）、全站 10 个导出台账页弹窗、`/admin/historical-snapshots/import` 覆盖预警强确认、4 页顶部万元 KPI 及 `1440×850` 矮屏验收。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 增量迁移与增量接口契约（复用优先）
- **增量 Flyway 迁移（仅 2 份）**：
  - `V95__list_column_hidden_fields.sql`：复用 `list_column_configuration`，新增 `hidden_fields JSON NULL`（校验 `JSON_TYPE = 'ARRAY'`）。
  - `V96__import_template_configuration.sql`：新建 `import_template_configuration(template_key VARCHAR(48) PK, fields_json JSON NOT NULL, version BIGINT NOT NULL DEFAULT 0, updated_by BINARY(16) NULL, updated_at TIMESTAMP NOT NULL)`。
- **增量接口契约（带 `operationId`）**：
  - `opGetAdminListColumns` (`GET /api/v1/admin/list-columns`)、`opSaveAdminListColumns` (`PUT /api/v1/admin/list-columns/{list}`)、`opResetAdminListColumns` (`POST /api/v1/admin/list-columns/{list}/reset-default`)、`opGetListColumns` (`GET /api/v1/list-columns/{list}`)：补齐 `FORMAL_PROJECTS`/`BENCHMARKS`（共 11 表），增补 `hiddenFields[]`/`lockedFields[]`/`version`，写入 `system_audit_event`。
  - `opListAdminImportTemplates` (`GET /api/v1/admin/import-templates`)、`opGetAdminImportTemplate` / `opSaveAdminImportTemplate` (`GET/PUT /api/v1/admin/import-templates/{templateKey}`)、`opResetAdminImportTemplate` (`POST /api/v1/admin/import-templates/{templateKey}/reset-default`)、`opGetActiveImportTemplate` (`GET /api/v1/import-templates/{templateKey}`，须在 `SecurityConfig` 显式鉴权放行并按导入权校验)：覆盖 11 套模板字段启用/隐藏、顺序与自定义备注，写入 `system_audit_event`。
  - `opExportFilteredCsv`（8 处既有 CSV 导出）、`opExportFormalProjects` (`GET /api/v1/formal-projects/export`)、`opSubmitProjectExport` (`POST /api/v1/projects/exports` & `/opportunities/exports`)：新增/增强可选 `fields` 选列与按序裁剪，校验白名单及全局隐藏列，非法字段返回 `ProblemDetail(400)`，缺省兼容全量列。
  - `opPreviewHistoricalSnapshot`（预检响应增 `realSnapshotConflicts[]`：月份/条数/总金额）、`opConfirmHistoricalSnapshot` (`POST /api/v1/admin/historical-snapshots/imports/{id}/confirm` 增 `overwriteConfirmed`/`overwriteMonths[]`)：强校验 `SYSTEM_ADMIN` 与显式确认，单事务加锁原子替换真实快照并同步驾驶舱趋势读模型，写入 `system_audit_event`。

## 4. 垂直切片清单（同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 拆层标记 | 涉及迁移、后端与前端文件（替换 TODO） | 测试与受影响旧 E2E 清单 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-01`, `AC-02`; `opGetAdminListColumns`, `opSaveAdminListColumns`, `opResetAdminListColumns`, `opGetListColumns` | **重切片**（① 后端层 → ② 前端与静态 E2E 层） | **迁移**：`V95`。<br>**后端**：`ListColumnCatalog`（补 `FORMAL_PROJECTS`/`BENCHMARKS` 与锁定列）、`ListColumnConfiguration{Mapper,Service,Controller}`。<br>**前端**：移除 `listColumnMockAdapter.ts` 补齐逻辑；替换 `ListColumnAdministrationPage.tsx`、`FormalProjectsPage.tsx`、`BenchmarksPage.tsx` 及 `shared/list-columns/{api,useTableColumnPreferences}.ts` 全部 `TODO`，落地两层解耦优先级。 | **后端**：`ListColumnConfiguration*Test/IT`（权限、锁定列禁隐藏、版本乐观锁）。<br>**旧 E2E**：`list-columns.spec.ts`、`session/column-order.spec.ts`、`formal-project-single.spec.ts`、`benchmark-mappings.spec.ts`。 | `[ ]` |
| `SLICE-02` | `SLICE-01` | `AC-03`, `AC-04`; `opListAdminImportTemplates`, `opGetAdminImportTemplate`, `opSaveAdminImportTemplate`, `opResetAdminImportTemplate`, `opGetActiveImportTemplate` | **重切片**（① 后端层 → ② 前端与静态 E2E 层） | **迁移**：`V96`。<br>**后端**：`SecurityConfig`（高危：放行 `/api/v1/import-templates/**`）；`administration/` 新增 `ImportTemplate*`；`ExcelWorkbook` 实现三色表头+第 2 行冻结说明行+色标图例，且 `read()` 自动跳过说明行兼容旧模板；11 套模板导出接入。<br>**前端**：移除 `importTemplateMockAdapter.ts`；替换 `ImportTemplateConfigTab.tsx`、`FormalProjectImportPage.tsx`、`HistoricalSnapshotWizard.tsx` 及 `shared/imports/` `TODO`。 | **后端**：单测（三色表头、第 2 行跳过、旧模板兼容、必填锁定）+ 模板配置 IT。<br>**旧 E2E**：`import-projects.spec.ts`、`import-revenue-device-dec07.spec.ts`、`formal-project-batch.spec.ts`、`historical-snapshots.spec.ts`。 | `[ ]` |
| `SLICE-03` | `SLICE-01` | `AC-05`, `AC-06`; `opExportFilteredCsv`, `opExportFormalProjects`, `opSubmitProjectExport` | **重切片**（① 后端层 → ② 前端与静态 E2E 层） | **迁移**：无。<br>**后端**：`shared/excel/` 抽离 `ExportColumnSelector`（白名单 + `hiddenFields` 联动 + 按序裁剪）；接入 `FilteredCsvExport` 及 8 个 CSV 控制器、`FormalController`/`FormalService`、`ProjectExportService`。<br>**前端**：替换 `shared/ui/CsvExportButton.tsx` 与 `FormalProjectsPage.tsx` `TODO(DEV)` 透传 `selectedFields`；核验 10 页 `ColumnExportModal` 与 `ProjectExportModal` 联动。 | **后端**：`ExportColumnSelectorTest` + 导出裁剪 IT（非法/隐藏字段 `400`、未传兼容、Scope 校验）。<br>**旧 E2E**：`export-fields.spec.ts`、`session/project-export-download.spec.ts`、`monthly-token-failure-export.spec.ts`、`formal-project-single.spec.ts`、`revenue.spec.ts`、`production.spec.ts`。 | `[ ]` |
| `SLICE-04` | `SLICE-02` | `AC-07`, `AC-08`, `AC-09`, `AC-10`; `opPreviewHistoricalSnapshot`, `opConfirmHistoricalSnapshot` | **常规切片**（单短 Worker） | **迁移**：无（复用 `project_monthly_snapshot*`/`project_trend_import_*`）。<br>**后端**：`ImportControllerBase`/`ImportModels`、`HistoricalSnapshotImport{Controller,}`、`ProjectMonthlySnapshotRepository`、`ProjectTrendImportMapper`、`ProjectDashboardService`（原子覆盖真实快照并刷新驾驶舱趋势+审计）。<br>**前端**：替换 `shared/imports/types.ts`、`HistoricalSnapshotWizard.tsx` `TODO`；复核 4 页顶部 `formatWan` KPI 精度。 | **后端**：单测/IT（预警摘要、未确认 `400`、非管理员 `403`、原子替换与驾驶舱趋势刷新+审计）。<br>**旧 E2E**：`historical-snapshots.spec.ts`、`workbench-history.spec.ts`、`project-list-summary.spec.ts`、`revenue-list-design.spec.ts`、`production.spec.ts`、`formal-project-single.spec.ts`（含 `1440×850` 矮屏与离线构建复核）。 | `[ ]` |

## 5. 高危路径与验收提醒
- **高危变更**：`SLICE-02` 涉及 `SecurityConfig.java` 新增 `/api/v1/import-templates/**` 鉴权规则及 `V95`/`V96` Flyway 迁移，须按高危路径审批。
- **不改业务表核心状态机**：仅新增列配置与模板配置增量表/列；`/benchmarks` 不加导出/导入；商机保持异步导出，其余台账保持同步导出；列表行内明细精度不变。
