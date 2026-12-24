# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结基线 Commit：`8b02256`，JAR SHA256：`eefdf3b5cbfe7c0fdcb14bb22460acf9b0ca2a4d56b8e62831ea82764dea9b20`）
- **验收结论**：**【验收不通过 - 打回修复】**（存在 P0 阻断级后端缺陷 `DEF-01`）
- **高危初筛回执**：`HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V94__unified_approval_policy.sql, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/controller/ApprovalPolicyAdminController.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/ApprovalPolicyError.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalMode.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalOperationType.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalPolicySaveRequest.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalPolicySnapshot.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApproverPolicySnapshot.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApproverTargetType.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/mapper/ApprovalPolicyMapper.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ApprovalPolicyService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityDirectory.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ProjectApprovalPermissions.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/RolePermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/ApprovalPolicyServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-unified-approval-policy/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | **FAIL** | 后端全量单测 `268/268` PASS + 9 个定向 IT/架构测试 `206/206` PASS（`backend-tests.log`）；只读探针验证 `GET /api/v1/admin/approval-policies` 返回 10 角色 60 规则（`SYSTEM_ADMIN` 6 条全 `EXEMPT`）、非管理员直访 403/重定向（`silent-inspect-report.json`）。但端到端联合暴露 `GET /api/v1/approvals/unified` 在正式项目审批单 ≥ 2 条时整型溢出报 HTTP 500（`DEF-01`）。 |
| 端到端 E2E（PC 矩阵） | **FAIL** | ① Chromium `LOCAL_ACTOR`（12 份 spec / 41 例）：`32 passed / 9 failed`（`e2e-local-actor.log`、`run-TYfGwXXi`），其中 `unified-approval-policy.spec.ts` 因 `DEF-01` 失败，另 8 例为非包 4 页面的存量用例漂移（`DEF-02`/`DEF-03`）；② Chromium `SESSION`（3 份 spec / 6 例）：`6/6` PASS（`e2e-session.log`、`run-WF4yh00A`）；③ Firefox（`unified-approval-policy`、`role-permission-local-actor`、`message-center`）：`3/3` PASS（独立隔离库正式项目单 < 2 条未触发 `DEF-01`，`firefox-e2e.log`、`run-kVfu2iyn`）；④ Edge：本机未安装已跳过。 |
| 视觉还原度（2×2 拼图） | **PASS** | 基于 `collage-1.png`、`collage-2.png`（长边 1440px）对照 `01b-ui-spec.md` 与旧契约废止清单核验 `/notifications`、`/approvals`（三视图）、`/admin/permissions`、`/admin/approval-policies`（`1920×1080` 与 `1440×850`）：品牌色 `#D61F26`/`#FFF1F0`/`#F5F6F8` 一致，废止区块与分栏已清除，页面级零横向溢出与 console/page 零报错（`1440×850` 下审批规则右表第 5 列采用容器内横向滚动，属正常布局）。 |
| 交付合规（`offline`） | **PASS** | `frontend` 执行 `npm run format:check` 与 `npm run build` 全绿；核查 `git diff` 前端源码及 `frontend/dist/` 产物，确认零公网 CDN 外链、零生产硬编码 `localhost`/`127.0.0.1`。 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

### `DEF-01`（P0 阻断 / `[后端缺陷]`）：统一审批列表在正式项目审批单 ≥ 2 条时整型溢出报 HTTP 500
- **关联 AC**：`AC-02`、`AC-05`
- **复现步骤**：
  1. 在隔离库中存在 ≥ 2 条当前用户可见的正式项目审批单（如在同库先执行 `formal-merge-governance.spec.ts` / `formal-project-batch.spec.ts` / `formal-project-single.spec.ts` 后，再执行 `unified-approval-policy.spec.ts`）。
  2. 切换为 `CITY_REPORTER` 访问 `/approvals?keyword=...` 并切换至「我发起的」（或任意视图可见正式项目审批单 ≥ 2 条）。
- **预期 vs 实际**：
  - **预期**：`GET /api/v1/approvals/unified` 返回 HTTP 200 并展示对应审批单据。
  - **实际**：页面弹出「系统暂时无法处理该请求」且列表显示「暂无数据」，`unified-approval-policy.spec.ts:118` 断言 `approval-detail-<id>` 可见失败（后端 `UnifiedApprovalService.formalRows` 传 `size=Integer.MAX_VALUE`，`FormalApprovalMapper.page` 计算 `(ids.size() + size - 1) / size` 在 `ids.size() >= 2` 时 `int` 溢出变负，触发 `PageResponse` 抛 `IllegalArgumentException` → HTTP 500；Firefox 独立空库因正式项目单 < 2 条通过，进一步印证边界条件）。
- **证据路径**：`run-TYfGwXXi/logs/backend.log`（L149–L2268）、`run-TYfGwXXi/results/unified-approval-policy-审批规则保存、统一消息已读计数与三视图审批闭环-desktop/`（`error-context.md`、`trace.zip`、`test-failed-1.png`）。

### `DEF-02`（P2 次要 / `[前端逻辑缺陷]`）：`management-ledger-views.spec.ts` 非包 4 页面 4 例存量用例漂移
- **关联 AC**：回归基线（本文件内包 4 涉及的 `/approvals` 与 `/notifications` 均已 PASS）
- **复现步骤**：`LOCAL_ACTOR` 模式下运行 `frontend/e2e/management-ledger-views.spec.ts`。
- **预期 vs 实际**：预期 12/12 通过；实际 8/12 通过，4 例失败（`/projects` 未找到精确文本「当前筛选无匹配」；`/revenue/organizations` 重置后 URL 仍保留 `?keyword=&status=&size=20`；`/admin/backups` 与 `/admin/list-columns` 的「列表视图工具」内未找到「刷新列表」按钮）。
- **证据路径**：`qa-artifacts/e2e-local-actor.log`、`run-TYfGwXXi/results/management-ledger-views-*`。

### `DEF-03`（P2 次要 / `[前端逻辑缺陷]`）：`pack2-antd-health.spec.ts` 在 `/projects` 与 `/projects/import` 4 例存量用例漂移
- **关联 AC**：回归基线（本文件内包 4 涉及的 `/approvals` 与 `/notifications` 均已 PASS）
- **复现步骤**：`LOCAL_ACTOR` 模式下运行 `frontend/e2e/pack2-antd-health.spec.ts`。
- **预期 vs 实际**：预期 5/5 通过；实际 1/5 通过，4 例失败（包 3 正式项目/商机路由分流后，`/projects/import` 缺少 `data-testid="import-wizard"`，`/projects` 缺少 `data-testid="projects-create-link"`）。
- **证据路径**：`qa-artifacts/e2e-local-actor.log`、`run-TYfGwXXi/results/pack2-antd-health-*`。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- （无，首轮验收）
