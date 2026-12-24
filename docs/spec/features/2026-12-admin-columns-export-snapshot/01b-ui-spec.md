# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：`feat/2026-12-admin-columns-export-snapshot`（模式 A：直改真实前端表现层）
- **实时预览地址**：`http://127.0.0.1:5174`
- **定稿截图路径（本地归档，不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-columns-export-snapshot/ui-preview/`（基准视口 PC `1920×1080`，矮屏 `1440×850` 自然纵滚）
- **公共组件单一真源收口**：Ant Design 6 联通红浅色主题（`#D61F26` / `#F5F6F8` / `#FFFFFF` / `#EAECEF`），100% 离线合规；统一收口 `src/shared/ui/ColumnSettingsPopover.tsx`（含 `useTableColumnPreferences`）与 `src/shared/ui/ImportWizardModal.tsx`（含内置三色表头图例与自定义备注折叠区的 `ImportUploadPanel`）。
- **全站 11 张台账列设置复用核查**：`/opportunities`、`/revenue`、`/scheduling`、`/capability/gewu`、`/capability/gewu-devices`、`/capability/wangwu`、`/capability/agents-live`、`/capability/agents-development`、`/capability/agent-reviews`（9 页经 `PersonalizedTable`）及 `/projects`、`/benchmarks`（2 页直连公共 `ColumnSettingsPopover`）共 **11/11** 全部统一复用公共列设置组件，全站零残留自建勾选下拉框。
- **三色表头锁定规范（Q3A）**：必填 `#FFF1F0`/`#CF1322`（边框 `#FFA39E`）；条件必填 `#FFF7E6`/`#D46B08`（边框 `#FFD591`）；选填 `#F0F5FF`/`#2F54EB`（边框 `#ADC6FF`）。

## 2. 冻结样式的前端文件清单（全栈仅替换 `// TODO(API):` 与 `// TODO(DEV):`）
- `frontend/src/shared/ui/ColumnSettingsPopover.tsx`、`frontend/src/shared/list-columns/useTableColumnPreferences.ts`、`ColumnSettingsPopover.tsx`：全站公共列设置组件收口（固定列、个人列勾选/拖拽/上下调序、恢复默认、取消/应用）与同源偏好 Hook。
- `frontend/src/features/formal-projects/FormalProjectsPage.tsx`、`frontend/src/features/benchmarks/BenchmarksPage.tsx`：废弃 `/projects` 自建「自定义显示列」简陋下拉框，两页均接入公共 `ColumnSettingsPopover`（`/benchmarks` 不加导出/导入）。
- `frontend/src/shared/ui/ImportWizardModal.tsx`、`frontend/src/shared/imports/ImportUploadPanel.tsx`、`ImportUpload.tsx`、`importWizard.css`：将三色表头图例与自定义字段备注折叠说明区沉淀为 `ImportWizardModal` 公共内置上传能力，全站统一 960px 宽、`calc(100vw - 48px)`、零横滚、单纵滚。
- `frontend/src/features/formal-projects/FormalProjectImportPage.tsx`：废弃自建 880px 简陋弹窗与黄色溢出提示框，迁移至公共 `ImportWizardModal` + `ImportUploadPanel`，完整继承预检、冲突对比覆盖/跳过与审批提交逻辑。
- `frontend/src/features/admin/ListColumnAdministrationPage.tsx`、`ImportTemplateConfigTab.tsx`、`listColumnMockAdapter.ts`、`importTemplateMockAdapter.ts`：双 Tab（11 张台账列配置 + 11 套导入模板字段配置含三色实时预览与色标图例）。
- `frontend/src/shared/ui/ColumnExportModal.tsx`、`CsvExportButton.tsx`、`ProjectExportModal.tsx`、`useProjectExport.ts`、`visibleColumnsStore.ts`：系统级导出选列弹窗统一接入全站 10 个带导出台账页（不含 `/benchmarks`）。
- `frontend/src/features/admin/HistoricalSnapshotsPage.tsx`、`HistoricalSnapshotWizard.tsx`、`shared/imports/{types,context,ImportReview,ImportWizardPage}`：历史快照覆盖预警红色 Banner、必勾确认项与危险二次强确认弹窗。
- `frontend/src/shared/ui/format.ts`、`ProjectNationalKpis.tsx`、`RevenueNationalKpis.tsx`、`SchedulingNationalKpis.tsx`：新增 `formatWan`，4 页顶部金额 KPI 及商机阶段表统一为「2 位小数 + 千分位 + 万元」。

## 3. 界面倒逼的后端数据与接口诉求（留给 `@Developer`）
- **新增/变更查询入参**：全站 8 处 CSV 导出（`FilteredCsvExport`）及正式项目 Excel 导出（`FormalController`）接收 `fields` 参数按白名单校验与按序裁剪；历史快照确认导入接收 `overwriteConfirmed` 与 `overwriteMonths[]`。
- **新增/变更出参字段与枚举**：`GET/PUT /api/v1/admin/list-columns` 与 `GET /api/v1/list-columns/{list}` 补齐 `FORMAL_PROJECTS`、`BENCHMARKS` 及 `hiddenFields[]`/`lockedFields[]`/`version`；新增 `GET/PUT /api/v1/admin/import-templates/{templateKey}` 与恢复默认接口（11 套模板，驱动三色表头+第 2 行冻结说明行导出与 `system_audit_event`）；历史快照预检新增 `realSnapshotConflicts[]`。
- **留给 `@Developer` 的 `// TODO(DEV)` / `// TODO(API)`**：替换 `listColumnMockAdapter`/`importTemplateMockAdapter` 及 `FORMAL_PROJECT_FIELD_NOTES`；`FormalProjectsPage`/`BenchmarksPage` 接入后端 `list-columns` 配置读取；导出透传 `selectedFields`；历史快照强确认透传 `overwriteConfirmed` 原子替换并刷新驾驶舱趋势。
