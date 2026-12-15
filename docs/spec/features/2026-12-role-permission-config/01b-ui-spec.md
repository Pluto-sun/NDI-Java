# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：`feat/role-permission-config`（`/Users/alexander/orca/workspaces/NDI-Java/role-permission-config`）
- **本地预览路由**：`/admin/permissions`（角色权限配置）、`/revenue`（业务页按钮权限显隐与 403 态示例），前端已通过 `npm run format:check && npm run build` 零报错校验，零公网 CDN。
- **定稿截图路径（PC 视口 1280×800，本地归档，不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-role-permission-config/ui-preview/`
  1. `01-admin-permissions-normal.png`：`/admin/permissions` 系统管理员正常态（10 角色列表 + 8 列权限矩阵 + 系统管理锁定说明）
  2. `02-admin-permissions-edit-linkage-validation.png`：集团审核人编辑联动态（取消页面访问联动禁用下属操作 + 未保存徽标 + 配置校验提示）
  3. `03-admin-permissions-reset-modal.png`：点击「恢复默认」后的原生二次确认弹窗态
  4. `04-admin-permissions-saved-notice.png`：保存配置成功提示态（在线用户重新登录后更新菜单，后端校验即时生效）
  5. `05-admin-permissions-role-empty.png`：角色筛选无匹配项空态
  6. `06-topbar-messages-dropdown-normal.png`：顶栏右上角消息图标总角标（`14`）与下拉展开态（审批待办 `5` + 消息通知 `9`）
  7. `07-topbar-messages-dropdown-empty.png`：顶栏消息图标总角标（`0`）与下拉展开空态
  8. `08-business-buttons-restricted-and-403.png`：受限角色 `/revenue` 按钮显隐、顶栏角标联动及点击导出触发 `403` 当前页提示态

## 2. 冻结样式的前端文件清单（全栈仅替换 `// TODO(API):` 与 `MOCK_DATA`）
- `frontend/src/shared/auth/permissions.ts`：定义全模块权限键、5 组审批规则、10 角色静态 `MOCK_DATA`、取消页面访问联动与落地页回退计算。
- `frontend/src/shared/auth/PermissionContext.tsx`：提供全局 `PermissionProvider` 与 `usePermissions()` Hook。
- `frontend/src/features/admin/RolePermissionsPage.tsx`、`RolePermissionsPage.css`：新增 `/admin/permissions` 页面（动态角色选择器、页面与操作矩阵、计收直接认定开关、管理员锁定区、审批流转区、保存/恢复默认及弹窗与校验态）。
- `frontend/src/features/approvals/TopbarMessageCenter.tsx`：新增顶栏右上角消息图标、总角标、下拉入口与权限联动隐藏逻辑。
- `frontend/src/app/App.tsx`、`ModuleNavigation.tsx`、`pageTitle.ts`、`shell.css`、`styles.css`：移除左侧「消息与审批」分组，接入顶栏消息入口、`/admin/permissions` 路由与 `admin-workspace` 布局、全局路由守卫及落地页回退。
- `frontend/src/shared/api/http.ts`、`frontend/src/features/projects/types.ts`：`ProjectUser` 增选 `permissions?: string[]`；HTTP `403` 兜底文案统一为“当前角色没有该操作权限”且不触发退出登录。
- `frontend/src/features/projects/ProjectsPage.tsx`、`ProjectDetailPage.tsx`、`frontend/src/features/revenue/RevenuePages.tsx`、`frontend/src/features/production/ProductionPages.tsx`、`frontend/src/features/capabilities/GewuDeployments.tsx`、`GewuDevicesPage.tsx`、`IntelligencePages.tsx`、`AgentReviewPages.tsx`：按权限集合控制新增/编辑/删除/导入/导出及归档按钮显隐。

## 3. 界面倒逼的后端数据与接口诉求（供 `@架构与数据设计师` 设计契约）
- **新增/变更查询入参**：
  - `GET /api/v1/admin/role-permissions`：无必选入参，仅 `SYSTEM_ADMIN` 可访问；动态返回系统全部角色定义及对应权限记录，不写死角色列表。
  - 既有通知与待审批计数接口（`/api/v1/projects/notification-counts`、`/api/v1/revenue/entries/counts`、`/api/v1/capability/agent-reviews/counts`）：后端按当前账号动态权限（`approvals:view` / `notifications:view`）过滤返回，关闭任一项时对应计数不越权暴露。
- **新增/变更出参字段与枚举**：
  - `GET /api/v1/auth/me` 与 `GET /api/v1/projects/me`：新增 `permissions: string[]`（多角色账号按所有 `roleCodes` 权限并集计算）。
  - `GET /api/v1/admin/role-permissions`：返回 `roles[]`（`code`, `label`, `scope`, `description`, `lockedAdmin`）与 `records`（`roleCode`, `version`, `permissions[]`, `updatedAt`, `updatedBy`）。
  - 权限键枚举覆盖：5 个驾驶舱 `cockpit.*:view`；项目管理/计收管理/排产管理/能力指标 6 子页标准动作 `:view|:create|:edit|:delete|:import|:export` 与计收 `revenue:direct_recognize`；格物设备明细补 `capability.gewu_devices:delete`，沿用矩阵删除列；消息 `approvals:view`、`notifications:view`；5 组审批 `approval.<rule>:initiate|:approve`。
  - 实时拦截错误体：所有业务读/写/导入/导出/删除/审批接口每次请求实时查库校验权限，无权返回 HTTP `403`（RFC 7807 `ProblemDetail`），`detail` 为“当前角色没有该操作权限”。
- **新增按钮与交互动作**：
  - 「保存配置」：`PUT /api/v1/admin/role-permissions/{roleCode}`，请求体 `{ version, permissions: string[] }`，乐观锁防覆盖；禁止非管理员访问，禁止取消 `SYSTEM_ADMIN` 系统管理锁定权限；返回最新记录并写 `system_audit_event`。
  - 「恢复默认」：`POST /api/v1/admin/role-permissions/{roleCode}/reset`，请求体 `{ version }`，重置为系统初始默认权限集合并返回最新记录，写 `system_audit_event`。
  - 各模块单条/批量删除动作统一改按 `<module>:delete` 权限与角色固有组织 Scope 放行，逻辑删除（`deleted_at`）并继续拦截存在待审批单据的记录。
