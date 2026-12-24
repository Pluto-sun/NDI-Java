# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：`feat/2026-12-unified-approval-policy`
- **5174 预览地址**：`http://127.0.0.1:5174`（可验收路由：`/notifications`、`/approvals`、`/admin/permissions`、`/admin/approval-policies`）
- **定稿截图路径（本地归档，不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-unified-approval-policy/ui-preview/`（PC 1920×1080 + 1440×850）

## 2. 冻结样式的前端文件清单（模式 A，全栈仅替换 `// TODO(API):` 与 `// TODO(DEV):`）
- `frontend/src/shared/auth/permissions.ts`：移除 `direct_recognize` 列与 `APPROVAL_RULE_ITEMS`，`LOCKED_ADMIN_PAGES` 新增 `/admin/approval-policies`
- `frontend/src/features/admin/PermissionMatrix.tsx`、`usePermissionDraft.ts`、`RolePermissionsPage.tsx`：移除「二、审批流转权限」区块与相关提示，新增指向审批规则配置页的引导提示
- `frontend/src/features/admin/ApprovalPoliciesPage.tsx`、`approvalPoliciesApi.ts`：新增独立「审批规则配置」页（250px 左侧 6 类业务操作列表 + 右侧 10 角色规则矩阵表）
- `frontend/src/app/ModuleNavigation.tsx`、`adminRoutes.tsx`、`lazyPages.ts`、`pageTitle.ts`：注册 `/admin/approval-policies` 独立系统管理菜单与路由守卫（仅 `SYSTEM_ADMIN`）
- `frontend/src/features/approvals/NotificationsPage.tsx`、`unifiedNotificationsApi.ts`：去 `MessageCenterTabs` 四分栏，合并为单一时间倒序表 + 来源/已读筛选（URL 同步）
- `frontend/src/features/approvals/ApprovalsPage.tsx`、`unifiedApprovalsApi.ts`：去 `MessageCenterTabs` 分栏，改为 `StatusTabs` 三视图（待我审批 / 我发起的 / 已处理）+ 6 类来源筛选 + 详情抽屉与审批弹窗

## 3. 布局、组件与 Theme Token 复用
- **路由与栅格列宽比**：`/admin/approval-policies` 沿用 `/admin/permissions` 双栏栅格（`250px minmax(0, 1fr)`，gap 12px）；`/notifications` 与 `/approvals` 为标准全宽台账流（筛选条 + 表格 + 底部分页）。
- **公共薄壳复用**：`AppShell`、`LedgerPageShell`、`FilterForm`、`StatusTabs`、`LedgerPagination`、`TableActionCell`、`DetailDrawer`、`StatusTag`、`useDirtyFormGuard`、`ApprovalDecisionDialog`、`FormalMergeApprovalPreview`、`InfoTooltip`。
- **主题 Token（浅色业务页）**：联通红 `#D61F26`（`colorPrimary` / 菜单选中 `#FFF1F0` / 保存描边按钮）、背景 `#F5F6F8`、卡片 `#FFFFFF` + 1px `#EAECEF` 细边框、无公网 CDN。

## 4. 旧契约废止清单登记
- **废止权限键**：`approval.project_stage:initiate|approve`、`approval.project_city_change:initiate|approve`、`approval.project_province_change:initiate|approve`、`approval.revenue_recognition:initiate|approve`、`approval.agent_review:initiate|approve`、`approval.formal_project:initiate|approve`、`revenue:direct_recognize`（已从 `/admin/permissions` 与 `ALL_CONFIGURABLE_PERMISSION_KEYS` 移除）。
- **废止界面区块**：`/admin/permissions` 底部「二、审批流转权限」矩阵及计收「直接认定」列；`/notifications` 与 `/approvals` 的 `MessageCenterTabs` 业务分栏。

## 5. 界面倒逼的后端数据诉求与 TODO 清单
- **`// TODO(API):` 替换点**：
  1. `approvalPoliciesApi.ts`：`GET /api/v1/admin/approval-policies`（返回 `version, updatedAt, updatedBy, roles, accounts, rules`）与 `PUT /api/v1/admin/approval-policies`（乐观锁校验、禁用账号拦截、写 `system_audit_event`）。
  2. `unifiedNotificationsApi.ts`：`GET /api/v1/notifications/unified`（入参 `sourceType, read, page, size`，按权限与组织 Scope 聚合 4 类消息倒序分页）与 `POST /api/v1/notifications/unified/:id/read`（按 `sourceType` 路由原表更新已读并刷新 `/api/v1/projects/notification-counts`）。
  3. `unifiedApprovalsApi.ts`：`GET /api/v1/approvals/unified`（入参 `view=inbox|submitted|processed, sourceType, status, keyword, page, size`，聚合 6 大类含正式项目合并预览）与 `POST /api/v1/approvals/unified/:id/decision`（按 `sourceType` 路由各域审批事务与锁语义）。
- **`// TODO(DEV):` 补齐点**：
  1. `ApprovalsPage.tsx`：商机审批等独立单据详情跳转 `/approvals/:id` 与多域明细字段映射补全。
  2. `CreateRevenuePage.tsx`（存量计收页）：将 `hasPermission('revenue:direct_recognize')` 切换为 `ApprovalPolicyService` 返回的「计收认定免审直通」能力标识。
