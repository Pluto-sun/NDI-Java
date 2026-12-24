# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（新冻结基线 Commit：`3d44936`，相对首轮 `8b02256` 修复 `DEF-01`；JAR SHA256：`e4f5c0fcd5c506d5150c63f21ed99c0be679068f536aaaa2cee1decbd7ff51c1`）
- **验收结论**：**【验收通过】**（P0/P1 缺陷清零，满足合入条件）
- **高危初筛回执**：`HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V94__unified_approval_policy.sql, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/controller/ApprovalPolicyAdminController.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/ApprovalPolicyError.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalMode.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalOperationType.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalPolicySaveRequest.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApprovalPolicySnapshot.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApproverPolicySnapshot.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/ApproverTargetType.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/mapper/ApprovalPolicyMapper.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ApprovalPolicyService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityDirectory.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ProjectApprovalPermissions.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/RolePermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/ApprovalPolicyServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java`
- **改动面核验**：`git diff --stat 4714612..3d44936` 仅涉及 7 个后端文件（`formal`/`projects`/`workflow` 聚合分页逻辑及单测/集测），未触及前端页面、样式与鉴权配置。
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-unified-approval-policy/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | **PASS** | **本轮实测**（`round2-backend.log`）：全量单测 `./mvnw -q test` PASS；受影响 6 个定向 IT/架构类 `117/117` PASS（`UnifiedWorkflowIT` 7/7 含 `unifiedInboxReturnsBothFormalApprovals` 正式单 ≥ 2 条回归、`UnifiedApprovalTest` 3/3 含 `aggregationIncludesTheLastPartialBatch`、`FormalProjectIT` 35/35、`FormalBatchIT` 10/10、`ProjectApprovalIT` 54/54、`ApplicationArchitectureTest` 8/8）。**沿用首轮证据**（未改动域）：其余 5 个未受影响定向 IT（`backend-tests.log`）及 `GET /api/v1/admin/approval-policies` 10 角色 60 规则只读探针（`silent-inspect-report.json`）。 |
| 端到端 E2E（PC 矩阵） | **PASS** | **本轮实测**（`round2-e2e.log`，Doctor PASS，已确认容器与端口全部清理释放）：① Chromium `LOCAL_ACTOR` 复跑 `unified-approval-policy.spec.ts` `1/1` PASS（`run-t6C4t3mS`）；② Firefox `LOCAL_ACTOR` 复跑 `unified-approval-policy.spec.ts` `1/1` PASS（`run-vHwnDaGV`）。**沿用首轮证据**（未改动前端与会话）：Chromium `SESSION` 3 份 spec `6/6` PASS（`e2e-session.log`、`run-WF4yh00A`）、Firefox 其余 2 份 spec `2/2` PASS（`firefox-e2e.log`、`run-kVfu2iyn`）、Chromium `LOCAL_ACTOR` 其余包 4 相关 spec PASS（`e2e-local-actor.log`）；Edge 本机未安装已跳过。 |
| 视觉还原度（2×2 拼图） | **PASS** | **沿用首轮证据**（本轮未改动任何前端代码与样式）：`collage-1.png`、`collage-2.png`（长边 1440px）核验 `/notifications`、`/approvals`（三视图）、`/admin/permissions`、`/admin/approval-policies`（`1920×1080` 与 `1440×850`），品牌色 `#D61F26`/`#FFF1F0`/`#F5F6F8` 一致、废止区块已清除、页面级零横向溢出与 console/page 零报错。 |
| 交付合规（`offline`） | **PASS** | **沿用首轮证据**（本轮未改动前端源码与依赖）：`frontend` `npm run format:check` 与 `npm run build` 全绿，零公网 CDN 外链、零生产硬编码 `localhost`/`127.0.0.1`。 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- （无 P0/P1 未关闭缺陷）
- **非阻断 P2 既有遗留（不阻塞包 4 放行，留待后续排期清理）**：
  - `DEF-02`（P2 / `[前端逻辑缺陷]`）：`management-ledger-views.spec.ts` 非包 4 页面（`/projects`、`/revenue/organizations`、`/admin/backups`、`/admin/list-columns`）4 例存量用例漂移（本文件内包 4 涉及的 `/approvals` 与 `/notifications` 均已 PASS；沿用首轮 `e2e-local-actor.log`）。
  - `DEF-03`（P2 / `[前端逻辑缺陷]`）：`pack2-antd-health.spec.ts` 在包 3 路由分流后的 `/projects` 与 `/projects/import` 4 例存量用例漂移（本文件内包 4 涉及页面均已 PASS；沿用首轮 `e2e-local-actor.log`）。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- `DEF-01`（P0 / `[后端缺陷]`）：统一审批列表在正式项目审批单 ≥ 2 条时分页整型溢出报 HTTP 500 — 已于 `3d44936` 修复并经 `UnifiedApprovalTest`、`UnifiedWorkflowIT` 与 Chromium/Firefox `unified-approval-policy.spec.ts` 复测闭环关闭。
