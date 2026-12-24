# 测试验收报告（05-qa-report）

- **测试轮次**：Round 2（第 2 轮复测；冻结基线 SHA：`ff33c8d`）
- **验收结论**：**验收通过**（P0=0 / P1=0 / 非阻断存量与轻微 P2=5，不阻断合入）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V95__list_column_hidden_fields.sql, DDL:src/main/resources/db/migration/V96__import_template_configuration.sql, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/project-export-download.spec.ts, AUTH/SEC:src/main/java/com/pluto/ndi/shared/excel/FilteredCsvExport.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java, AUTH/SEC:src/test/java/com/pluto/ndi/shared/export/FilteredCsvExportTest.java, SQL_KEYWORD:DDL变更`
- **变更核验**：`git diff --stat 2f3624d..ff33c8d` 仅改动 4 个前端/E2E 文件（`AppModal.tsx`、`ImportWizardModal.tsx`、`FormalProjectImportPage.tsx`、`pack2-antd-health.spec.ts`），后端 `src/main` 与 `src/test` 零改动，无新增公网 CDN 或调试地址。
- **本地证据目录（不入 Git）**：二轮 E2E 证据 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-vd5LpcdY`；沿用首轮未改动项证据 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-columns-export-snapshot/qa-artifacts/`、`verify-ndi-java/run-dH9JVKAS`、`run-59x07avd`、`run-tnVI0XNY`。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与定向 IT | PASS | 沿用首轮（本轮后端零改动）：`./mvnw test` 291/291 通过；10 个定向 IT 共 164/164 通过（`qa-artifacts/stage1-backend.md`） |
| 前端构建、单测与 E2E | PASS | 二轮实测：`npm run format:check && npm run build` PASS；4 组前端 Node 单测 10/10 PASS；Chromium desktop 定向与抽样 E2E 5 份 spec 共 23/23 PASS（`revenue` 13/13、`pack2-antd-health` 5/5、`export-fields` 2/2、`import-templates` 1/1、`historical-snapshots` 2/2，证据 `run-vd5LpcdY`）；沿用首轮 SESSION E2E 3/3 PASS |
| 视觉还原与 1440×850 矮屏巡检 | PASS | 二轮 `pack2-antd-health.spec.ts` 覆盖 1440×1000 / 1440×850 / 1280×720 全绿；沿用首轮 1440×850 8 屏巡检与 2×2 拼图审图（`collage-1.png`、`collage-2.png`） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 二轮 diff 核验零公网 CDN/外部字体/调试地址；沿用首轮全量离线扫描与零 `TODO(DEV)`/`TODO(API)` 残留（`stage1-backend.md`） |

## 2. AC-01 ~ AC-10 逐项验收结论
| AC | 验收结论 | 实测依据 |
| :--- | :---: | :--- |
| AC-01 | PASS | 沿用首轮：`list-columns.spec.ts` 3/3、`IdentityAdministrationIT` 17/17、`collage-1.png` Tab 1 |
| AC-02 | PASS | 沿用首轮：`list-columns.spec.ts`、`session/column-order.spec.ts` 1/1、1440×850 零溢出 |
| AC-03 | PASS | 二轮抽样 `import-templates.spec.ts` 1/1 + 沿用首轮 `ImportTemplateConfigurationServiceTest` 4/4、`collage-1.png` Tab 2 |
| AC-04 | PASS | 二轮复测：`pack2-antd-health.spec.ts` 5/5（1440×1000/1440×850/1280×720 `import-wizard` 通过，DEF-02 关闭）+ `import-templates.spec.ts` 1/1 |
| AC-05 | PASS | 二轮复测：`revenue.spec.ts` 13/13（含行 913 CSV 导出，DEF-01 关闭）+ `export-fields.spec.ts` 2/2；沿用首轮 `session/project-export-download.spec.ts` 2/2、`/benchmarks` 0 导出按钮 |
| AC-06 | PASS | 沿用首轮：`ExportColumnSelectorTest` 4/4、`FilteredCsvExportTest` 2/2、`FormalProjectIT` 35/35 |
| AC-07 | PASS | 二轮抽样 `historical-snapshots.spec.ts` 2/2 + 沿用首轮 `HistoricalTrendImportIT` 8/8 |
| AC-08 | PASS | 二轮抽样 `historical-snapshots.spec.ts` 2/2 + 沿用首轮 `HistoricalSnapshotOverwriteTest` 3/3、`HistoricalTrendImportIT` 8/8 |
| AC-09 | PASS | 二轮 `revenue-precision.unit.mts` PASS + 沿用首轮 `collage-1/2.png`（`/projects`、`/revenue`、`/scheduling` 统一 2 位小数+万元） |
| AC-10 | PASS | 二轮前端构建/单测/定向与抽样 E2E 23/23 全绿，沿用首轮后端 291/291、IT 164/164、SESSION 3/3 与离线合规 PASS |

## 3. 遗留非阻断缺陷清单（P0=0 / P1=0，供后续可选跟进）
1. **DEF-03 [P2][存量前端逻辑]**：`ledger-dec09.spec.ts:13` 在 `/scheduling/:id` 关闭抽屉后 URL 未回退至 `/scheduling?...`（首轮 `run-dH9JVKAS`）。
2. **DEF-05 [P2][存量测试契约漂移]**：`production.spec.ts:167` 排产数值格式化为 `"10,006"`，旧断言仍期望 `"10006"`（首轮 `run-dH9JVKAS`）。
3. **DEF-06 [P2][存量测试契约漂移]**：`project-list-summary.spec.ts:5` 在 `/opportunities` 精确匹配 `'商机名称'`，AntD label 无障碍名为 `"商机名称 :"`（首轮 `run-dH9JVKAS`）。
4. **DEF-07 [P2][存量测试契约漂移]**：`workbench-history.spec.ts:8 & 120` 断言旧标题 `'高级经营分析'`，实际已升级为「商机驾驶舱」（首轮 `run-dH9JVKAS`）。
5. **DEF-08 [P2][轻微视觉偏移]**：1440×850 下 `/admin/historical-snapshots/import` 弹窗略偏左未水平居中，不遮挡、可正常操作（首轮 `collage-2.png`）。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- **DEF-01 [P1]**：已复测关闭，`AppModal` 包裹完整交互区后 `revenue.spec.ts:913` 导出与 13/13 全部通过（`run-vd5LpcdY`）。
- **DEF-02 [P1]**：已复测关闭，`ImportWizardModal` 与 `FormalProjectImportPage` 补齐 `import-wizard` 后 `pack2-antd-health.spec.ts` 三视口全通过（`run-vd5LpcdY`）。
- **DEF-04 [P2]**：已复测关闭，`pack2-antd-health.spec.ts:162` 校验底栏用例通过（`run-vd5LpcdY`）。
