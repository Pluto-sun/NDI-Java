# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结基线 SHA：`4d1f91a`）
- **验收结论**：**待修复**（存在 2 个本包直接引入的 P1 阻断回归，P0=0 / P1=2 / P2=6）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V95__list_column_hidden_fields.sql, DDL:src/main/resources/db/migration/V96__import_template_configuration.sql, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/project-export-download.spec.ts, AUTH/SEC:src/main/java/com/pluto/ndi/shared/excel/FilteredCsvExport.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java, AUTH/SEC:src/test/java/com/pluto/ndi/shared/export/FilteredCsvExportTest.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-columns-export-snapshot/qa-artifacts/`（E2E 原始 trace：`verify-ndi-java/run-dH9JVKAS`、`run-59x07avd`、`run-tnVI0XNY`）

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与定向 IT（阶段 1） | PASS | `./mvnw test` 291/291 通过；10 个定向 IT 共 164/164 通过（详见 `qa-artifacts/stage1-backend.md`） |
| 前端构建、单测与 E2E（阶段 2） | FAIL | `format:check` & `build` PASS；4 组 Node 单测 9/9 PASS；SESSION E2E 3/3 PASS；LOCAL_ACTOR 14 份 spec 共 43/53 PASS、10 FAIL（含 2 处本包 P1 回归，详见 `qa-artifacts/e2e-local-failures.log`） |
| 视觉还原与 1440×850 矮屏巡检 | PASS | 8 屏 1440×850 零 console/page/HTTP 4xx-5xx 错误、零横向溢出、`/benchmarks` 0 导出按钮；2 张 2×2 拼图（`collage-1.png`、`collage-2.png`）与 `01b-ui-spec.md` 基本一致（1 处 P2 弹窗居中微调） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 零公网 CDN/外部字体/硬编码调试地址、零 `TODO(DEV)`/`TODO(API)` 残留（`stage1-backend.md`） |

## 2. AC-01 ~ AC-10 逐项验收结论
| AC | 验收结论 | 实测依据 |
| :--- | :---: | :--- |
| AC-01 | PASS | `list-columns.spec.ts` 3/3、`IdentityAdministrationIT` 17/17、`collage-1.png` Tab 1 验证通过 |
| AC-02 | PASS | `list-columns.spec.ts`、`session/column-order.spec.ts` 1/1、1440×850 零溢出验证通过 |
| AC-03 | PASS | `import-templates.spec.ts` 1/1、`ImportTemplateConfigurationServiceTest` 4/4、`collage-1.png` Tab 2 通过 |
| AC-04 | FAIL | 模板三色与备注生效，但 `/projects/import` 迁移 `ImportWizardModal` 后缺失 `data-testid="import-wizard"`（见 DEF-02） |
| AC-05 | FAIL | `export-fields.spec.ts` 2/2、`session/project-export-download.spec.ts` 2/2、`/benchmarks` 0 导出按钮通过，但 `ColumnExportModal` `data-testid` 未包裹 footer 按钮致 `revenue.spec.ts` 导出失败（见 DEF-01） |
| AC-06 | PASS | `ExportColumnSelectorTest` 4/4、`FilteredCsvExportTest` 2/2、`FormalProjectIT` 35/35 通过 |
| AC-07 | PASS | `historical-snapshots.spec.ts` 2/2、`HistoricalTrendImportIT` 8/8 通过 |
| AC-08 | PASS | `HistoricalSnapshotOverwriteTest` 3/3、`HistoricalTrendImportIT` 8/8 通过 |
| AC-09 | PASS | `revenue-precision.unit.mts` 与 `collage-1/2.png`（`/projects`、`/revenue`、`/scheduling` 统一 2 位小数+万元）通过 |
| AC-10 | FAIL | 后端与前端构建/单测全绿、离线合规 PASS；但 Chromium E2E 存在 2 个 P1 阻断回归待修（待修复后补跑复测） |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
1. **DEF-01 [P1][前端逻辑缺陷]**：`ColumnExportModal` 将 `data-testid` 仅挂在内容区容器而未覆盖 Modal footer 按钮，导致 `revenue.spec.ts:913` 导出失败。
   - **复现**：进入 `/revenue` 导入后点击导出弹出 `ledger-export-csv-modal-revenue`，在弹窗容器内查找「确认导出 CSV」按钮。
   - **预期 vs 实际**：预期 `data-testid` 容器包裹弹窗完整交互区（含 footer 确认按钮）；实际「确认导出 CSV」位于容器外部导致定位超时。
   - **证据**：`verify-ndi-java/run-dH9JVKAS/results/revenue-计收十五位文本导入、精确合计和-CSV-原值回读-desktop/`、`qa-artifacts/e2e-local-failures.log`。
2. **DEF-02 [P1][前端逻辑缺陷]**：`FormalProjectImportPage` 迁移至公共 `ImportWizardModal` 后遗漏 `data-testid="import-wizard"`，导致 `pack2-antd-health.spec.ts:30` 在 1440×1000 / 1440×850 / 1280×720 全部失败。
   - **复现**：访问 `/projects/import` 并断言 `getByTestId('import-wizard')` 可见。
   - **预期 vs 实际**：预期公共导入向导弹窗保留 `data-testid="import-wizard"`；实际 DOM 仅渲染 `dialog "Excel 正式项目导入"`，未带该 testid。
   - **证据**：`verify-ndi-java/run-dH9JVKAS/results/pack2-antd-health-包-2-列表、弹层及十路导入-*-desktop/`。
3. **DEF-03 [P2][前端逻辑缺陷]**：`ledger-dec09.spec.ts:13` 在 `/scheduling/:id` 点击 `.ant-drawer-close` 关闭抽屉后，URL 停留在 `/scheduling/<id>?...` 未回退至 `/scheduling?...`（证据：`run-dH9JVKAS`）。
4. **DEF-04 [P2][测试契约漂移]**：`pack2-antd-health.spec.ts:162` 访问 `/projects` 查找旧商机入口 `projects-create-link` 超时（证据：`run-dH9JVKAS`）。
5. **DEF-05 [P2][测试契约漂移]**：`production.spec.ts:167` 排产数值单元格已格式化为 `"10,006"`，旧断言仍期望 `"10006"`（证据：`run-dH9JVKAS`）。
6. **DEF-06 [P2][测试契约漂移]**：`project-list-summary.spec.ts:5` 在 `/opportunities` 用 `exact: true` 匹配 `'商机名称'`，但 AntD label 无障碍名为 `"商机名称 :"`（证据：`run-dH9JVKAS`）。
7. **DEF-07 [P2][测试契约漂移]**：`workbench-history.spec.ts:8 & 120`（2 条）断言旧标题 `'高级经营分析'`，实际页面已升级为「商机驾驶舱」（证据：`run-dH9JVKAS`）。
8. **DEF-08 [P2][视觉偏移]**：1440×850 视口下 `/admin/historical-snapshots/import` 导入弹窗位置略偏左未水平居中（不遮挡、可操作，证据：`qa-artifacts/collage-2.png`）。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- （无，本轮为首轮 QA 验收）
