# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **需求目录**：`docs/spec/features/2026-12-unified-approval-policy/`（基线已合并 `main@2daad76`，最新 Flyway 为 `V93`，本期从 `V94` 起）
- **模块边界（Spring Modulith 防环依赖）**：
  - `com.pluto.ndi.identity` 承载策略核心（`ApprovalPolicyService` + `ApprovalPolicyAdminController` + `ApprovalPolicyMapper`），供 6 业务域单向调用（复用 `identity.service` `@NamedInterface`）。
  - `com.pluto.ndi.workflow` 承载统一消息/审批聚合（`UnifiedNotificationController`、`UnifiedApprovalController` 及其 Service/Mapper），单向依赖 `identity` 与 4 业务域（必要时在业务域 `service/package-info.java` 补充 `@NamedInterface("service")`）。
  - `SecurityConfig` 显式放行 `/api/v1/notifications/unified/**` 与 `/api/v1/approvals/unified/**`（`.authenticated()`）；`/api/v1/admin/approval-policies` 已受 `/api/v1/admin/**` 覆盖并在服务层强校验 `SYSTEM_ADMIN`。
- **最高层测试接缝**：`/admin/approval-policies` 配置保存 → 业务域新发起/在途隔离 → `/approvals` 统一审批闭环 & `/notifications` 统一已读与顶栏红点同步。

## 2. 增量 DB 迁移设计（`V94__unified_approval_policy.sql`，严禁触发器）
- **策略表（3 张）**：
  - `approval_policy_config(id TINYINT PRIMARY KEY, version BIGINT NOT NULL DEFAULT 1, updated_at DATETIME(6) NOT NULL, updated_by BINARY(16) NULL)`（单例 `id=1` 乐观锁）。
  - `approval_policy_rule(operation_type VARCHAR(40), initiator_role_code VARCHAR(64), mode VARCHAR(16) NOT NULL, target_type VARCHAR(16) NULL, PRIMARY KEY(operation_type, initiator_role_code))`；`mode ∈ {EXEMPT, REQUIRED}`，`target_type ∈ {ROLE, ACCOUNT, NULL}`。
  - `approval_policy_target(id BINARY(16) PRIMARY KEY, operation_type VARCHAR(40), initiator_role_code VARCHAR(64), target_type VARCHAR(16), target_role_code VARCHAR(64) NULL, target_account_id BINARY(16) NULL)`，FK 关联 `approval_policy_rule` 与 `identity_user_account(id)`。
- **在途隔离字段**：在 `project_approval_request`、`revenue_recognition_request`、`capability_agent_review`、`formal_approval` 各增 `approver_policy_json JSON NULL`，新提交单据冻结当时策略快照（`{targetType, roleCodes, accountIds}`）。
- **无损迁移与旧键清理**：
  - 为 `6 operation_type × 10 AccountRole` 初始化 60 条规则：`SYSTEM_ADMIN` 固定 `EXEMPT`；`REVENUE_RECOGNITION` 中持有 `identity_role_permission_grant(deleted_at IS NULL)` 的 `revenue:direct_recognize` 角色置为 `EXEMPT`，其余置 `REQUIRED/ROLE`；其余 5 类非管理员角色置 `REQUIRED/ROLE`。
  - 所有 `REQUIRED/ROLE` 规则从 `identity_role_permission_grant(deleted_at IS NULL)` 对应 `approval.<op>:approve` 拷贝目标角色写入 `approval_policy_target`（若为空兜底 `SYSTEM_ADMIN`）。
  - 迁移完成后从 `identity_role_permission_grant` 与 `identity_role_permission_default` 删除 13 个废止键（6 组 `approval.*:initiate|approve` + `revenue:direct_recognize`）。

## 3. 增量接口契约（严格对齐前端 3 组 `TODO(API)` TS 类型）
- `opGetApprovalPolicies`：`GET /api/v1/admin/approval-policies`（仅 `SYSTEM_ADMIN`）→ `ApprovalPolicySnapshot{version, updatedAt, updatedBy, roles:[{code,label,scope,lockedAdmin}], accounts:[{id,loginName,displayName,orgName,roleLabels,enabled}], rules:[{operationType,initiatorRoleCode,mode,targetType,targetRoleCodes,targetAccountIds}]}`；`roles` 按 `AccountRole` 真源返回。
- `opSaveApprovalPolicies`：`PUT /api/v1/admin/approval-policies`（仅 `SYSTEM_ADMIN`）请求 `{version, rules}` → 校验 60 条完整、`SYSTEM_ADMIN` 必为 `EXEMPT`、`REQUIRED` 目标非空、指定账号存在且启用（禁用返回 `400 APPROVAL_POLICY_ACCOUNT_DISABLED`）、`version` 乐观锁（冲突返回 `409 VERSION_CONFLICT`），事务内写 `AuditWriter.record(..., "APPROVAL_POLICY_CONFIG", ...)` 并返回新快照。
- `opGetRevenueDirectFlag`：复用 `GET /api/v1/revenue/reference` 既有字段 `Reference.directRecognition`（由 `ApprovalPolicyService.isExempt(actor, REVENUE_RECOGNITION)` 计算，替代 `revenue:direct_recognize`）。
- `opListUnifiedNotifications`：`GET /api/v1/notifications/unified?sourceType=&read=&page=0&size=20`（鉴权 `notifications:view`）→ `UnifiedNotificationPage{items:[{id,sourceType,title,summary,targetRoute,readAt,createdAt}], totalElements, page, size}`；按权限（无评审权过滤 `AGENT_REVIEW`）与组织 Scope 聚合 4 表倒序分页。
- `opMarkUnifiedNotificationRead`：`POST /api/v1/notifications/unified/{id}/read`，Body `{sourceType}` → 按 `sourceType` 路由原表更新 `read_at` 并同步影响 `/api/v1/projects/notification-counts`。
- `opListUnifiedApprovals`：`GET /api/v1/approvals/unified?view=inbox|submitted|processed&sourceType=&status=&keyword=&page=0&size=20`（鉴权 `approvals:view`）→ `UnifiedApprovalPage{items:[{id,sourceType,subTypeLabel,title,summary,provinceName,applicantName,assigneeSummary,status,submittedAt,decidedAt,decidedByName,opinion,canDecide,viewBucket,detailRoute,detailFields,mergePreview}], totalElements, page, size}`；正式项目合并项填充 `mergePreview`。
- `opDecideUnifiedApproval`：`POST /api/v1/approvals/unified/{id}/decision`，Body `{sourceType, decision:'APPROVED'|'REJECTED', opinion}` → 路由至各业务域事务（保留 `ApprovalWorkflow` 校验、乐观锁、二次审批资格校验与生效回调；驳回必填 `opinion`）。

## 4. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 5. 串行切片清单（严格串行，单片短 Worker ≤ 40 事件）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与文件（替换 TODO） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-1` | 无 | `AC-03`, `AC-04`, `AC-05`<br>`opGetApprovalPolicies`<br>`opSaveApprovalPolicies` | 迁移：`V94__unified_approval_policy.sql`<br>后端：`identity/{domain,dto,mapper,service,controller}/ApprovalPolicy*`、`RolePermissionKey`、`RolePermissionService`、`RolePermissionConfigurationService` | 无损迁移 + 13 废止键清理；`SYSTEM_ADMIN` 兜底免审；乐观锁 409、禁用账号 400、空目标 400、写 `system_audit_event`；纯 JUnit + `IdentityAdministrationIT` | `[OK]` |
| `SLICE-2` | `SLICE-1` | `AC-04`, `AC-05`<br>`opGetRevenueDirectFlag` | 表：4 张在途表 `approver_policy_json`<br>后端：`IdentityPermissionService`、`ProjectStageService`、`ProjectApprovalService`、`ProjectReviewerHandoverService`、`RevenueService`、`RevenueSourceService`、`AgentReviewAccess`、`AgentReviewService`、`FormalService`、`FormalMergeService` | 6 域全面接入 `ApprovalPolicyService`；多账号或签、具体账号跨 Scope、在途单据隔离、智能体评审禁自审、`Reference.directRecognition` 切换；定点 `*Test` / `*IT` | `[OK]` |
| `SLICE-3` | `SLICE-2` | `AC-01`, `AC-02`<br>`opListUnifiedNotifications`<br>`opMarkUnifiedNotificationRead`<br>`opListUnifiedApprovals`<br>`opDecideUnifiedApproval` | 表：4 通知表 + 4 审批表（只读聚合+路由写）<br>后端：`workflow/{controller,service,mapper,dto}/*`、`SecurityConfig`、`ProjectNotificationSummaryService` | 4 类消息聚合/权限过滤/已读扣减红点；6 类审批三视图/来源与状态筛选/`mergePreview`/决策路由（锁与冲突语义不变）；`ApplicationArchitectureTest` + 聚合 `*IT` | `[OK]` |
| `SLICE-4` | `SLICE-3` | `AC-01`~`AC-06` | 前端：替换 `approvalPoliciesApi.ts`、`unifiedNotificationsApi.ts`、`unifiedApprovalsApi.ts` 3 组 `TODO(API)`；补齐 `ApprovalsPage.tsx` 与 `CreateRevenuePage.tsx` 2 项 `TODO(DEV)`（不改冻结样式）；静态同步受废止契约影响的旧 E2E + 新增 1 条黄金 `.spec.ts` | 移净 `MOCK_DATA`；`git grep` 清理旧 `approval.*`/`direct_recognize` E2E 断言；`cd frontend && npm run format:check && npm run build` 绿灯 | `[OK]` |

## 6. 关键风险与注意事项
- **各域在途隔离落表**：`project_approval_request` 与 `revenue_recognition_request` 存量行（`approver_policy_json IS NULL`）沿用原 `approver_id`；新提交行冻结 `approver_policy_json`（`ACCOUNT` 多账号时 `approver_id` 暂填首账号并在决策时更新为实际审批人）；`capability_agent_review` 与 `formal_approval` 新提交行冻结 `approver_policy_json`（存量 `NULL` 回退当前策略）。
- **多账号或签与跨 Scope 双端落地**：`ApprovalPolicyService` 同时提供候选查询与单据判定方法——`ACCOUNT` 模式下 inbox 查询与 decision 校验均直接匹配 `accountIds`（跳过组织 Scope），任一账号审批即结单；`ROLE` 模式下查询与校验均叠加角色对应的 `RolePermissionService.Scope`。
- **角色与自审边界**：后端以 `AccountRole`（10 真实枚举）为唯一真源返回 `roles`；多角色账号发起操作时按最宽策略（任一角色 `EXEMPT` 则免审，否则合并匹配目标）；`AGENT_REVIEW` 无论配置角色或指定账号均强制校验 `submitted_by != actor`。
- **旧 E2E 静态同步**：`SLICE-4` 须按 `01b-ui-spec.md §4` 废止清单 `git grep` 同步 `frontend/e2e/role-permission-local-actor.spec.ts`、`formal-merge-governance.spec.ts`、`approval-records.spec.ts` 等受影响用例，严禁改冻结视觉样式。
