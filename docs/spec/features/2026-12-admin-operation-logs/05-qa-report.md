# 测试验收报告（05-qa-report）

- **需求代号**：`2026-12-admin-operation-logs`
- **分支**：`feat/2026-12-admin-operation-logs`
- **验收冻结 SHA**：`28c658fd8cdacc4e81b90c8c5fdce718993212fe`
- **测试轮次**：第 1 轮
- **验收结论**：**【不通过（打回修复）】**
- **高危初筛回执**（`bash scripts/check-high-risk.sh main` 原样输出，已在 `06-high-risk-confirm.md` 确认）：
  `HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-admin-operation-logs/03-schema.sql, DDL:src/main/resources/db/migration/V202701011657__audit_event_columns.sql, DDL:src/main/resources/db/migration/V202701011658__audit_event_indexes.sql, AUTH/SEC:frontend/e2e/admin-permissions-columns-product-filter.spec.ts, AUTH/SEC:frontend/e2e/permission-coverage.unit.mts, AUTH/SEC:frontend/e2e/session/operation-logs.spec.ts, AUTH/SEC:frontend/src/features/admin/operationLogs/LogFilters.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/administration/dto/OperationLogFilter.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityBootstrapService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentitySessionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionScenarios.java, SQL_KEYWORD:DDL变更`

## 1. 验收覆盖与通过矩阵

| 验证维度 | 结果 | 关键说明 |
| :--- | :---: | :--- |
| 后端与门禁（冻结版 `28c658f`） | PASS | `verify-gate.sh admin,scheduling` 全过（233/233 UT、110/110 IT、80/80 前端 UT、format/build PASS）；跨域单测 21/21 PASS + `FormalProjectIT$Batch` 13/13 IT PASS；`check-migrations` OK（13 versions，10 可空列，0 Trigger）；意见箱重放锁与 `AuditWriter.aggregate` 跨域去重通过 |
| 业务 AC 后端核对（AC-01 ~ AC-07） | PASS | AC-01 ~ AC-07 后端契约、鉴权撤权、默认近 30 天/`allTime`、脱敏、批次汇总去重、10,000 导出上限与自审计均 PASS |
| 前端与端到端 E2E（1440×850） | FAIL | 2b Chromium desktop 3/3 PASS（含权限锁定 12->13 与设计一致性）；2a Firefox 2/2 PASS；2c SESSION Chrome & Firefox 各 1/1 PASS；2a Chrome 主链路第 82 行失败（见 P1 缺陷） |
| 视觉与布局审图（1440×850） | PASS | 复用公共壳组件（无独立 `ui-preview`）；`collage-1.png` / `collage-2.png` 2×2 拼图审图通过，无布局压扁或视觉偏移 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | `frontend/src` 与 `src/main` 变更范围扫描外部 CDN / 远程资源 / 硬编码地址 / SQL Trigger 均 0 违规 |
| 未覆盖项（环境差异） | N/A | 宿主机未安装 Microsoft Edge（`/Applications/Microsoft Edge.app` 缺失），edge 矩阵 3 条用例（2a 2 条 + 2c 1 条）未执行 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

- **[P1][前端逻辑缺陷]** Chrome 下正式用例 `frontend/e2e/operation-logs.spec.ts:82` 失败（`locator.scrollIntoViewIfNeeded: Element is not attached to the DOM`）。
  - **复现步骤**：在冻结版 `28c658f` 执行 `NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh operation-logs.spec.ts`，运行至 Chrome「管理员操作日志组合查询、已应用条件导出、矮屏翻页返回与只读详情」第 82 行。
  - **预期 vs 实际**：预期查询完成后表格及分页稳定渲染并可滚入视口；实际第 61 行点击查询后，第 64 行 `toHaveCount(20)` 直接命中查询前旧 20 行，页面仍处于 loading 态（导出按钮禁用、表格半透明），新响应回填重渲染时分页节点从 DOM 卸载/重建导致 `scrollIntoViewIfNeeded` 失败。
  - **证据路径**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-wgfG2UMf/results/operation-logs-管理员操作日志组合查询、已应用条件导出、矮屏翻页返回与只读详情-chrome/`（含 `test-failed-1.png`、`error-context.md`、`trace.zip`）及 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-operation-logs/qa-artifacts/collage-1.png`。

## 3. 本轮已关闭历史缺陷

- （无）

## 4. 外置证据目录（不入 Git）

- QA 汇总与拼图：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-operation-logs/qa-artifacts/`（`worker1-backend-summary.md`、`worker2-e2e-summary.md`、`collage-1.png`、`collage-2.png`）
- E2E 原始运行目录：
  - 2a（`operation-logs.spec.ts`）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-wgfG2UMf`
  - 2b（`admin-permissions` & `design-consistency`）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-pwtnUat3`
  - 2c（`session/operation-logs.spec.ts`）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-xeWDKHxk`

## 5. 开发复验与负责人放行（保留首轮 QA 结论）

- 复验冻结提交 `bfe4fdd558dd5842c3397898497c9638d9f6f8ea`。首轮唯一 P1 已关闭，仅修改 E2E 等待逻辑，匹配目标查询响应并核对渲染结果，业务代码未改。
- Chrome 1440×850 原失败用例无重试通过 1/1，证据在主仓 `.orca-artifacts/verify-ndi-java/run-AtFcVymP/`。
- admin 二轮门禁通过 212 项后端单测、99 项集成测试、80 项前端单测及格式和构建，证据在主仓 `.orca-artifacts/2026-12-admin-operation-logs/admin-bfe4fdd-c3p7qFmQ/`。
- 当前无未关闭 P0/P1。负责人据上述复验放行提交 PR，安全检查和 CI 全绿后方可合入。此处记录开发复验和负责人决定，未追加 QA 签字。Edge 仍未覆盖。
