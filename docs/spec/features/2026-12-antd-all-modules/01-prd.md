# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-antd-all-modules`
- **是否涉及界面改动**：是（按已确认的 Antd-First 全场景映射与 `frontend-react-standards` 规范直接替代，**跳过 UI 阶段直交 Developer**）
- **交付路由与范围**：纯前端改造，覆盖 57 个存量文件（`features/capabilities/` 16、`features/approvals/` 6、`shared/imports/` 10、`shared/approval/` 1、`features/auth/` 4、`features/local-auth/` 1、`features/admin/` 17、`shared/auth/` 2）及顶栏 `app/AppHeader.tsx` 账号区升级；**零后端 Java / SQL / Flyway / OpenAPI 改动**。

## A. 界面与交互改动清单
- **端别与路由（纯 PC 桌面端，兼容 `1440×1000` / `1440×850` / `1280×720`）**：
  - **批量导入向导（8 类导入页 / 10 条导入路由）**：`/projects/import`、`/revenue/import`、`/scheduling/import`、`/capability/{gewu,gewu-devices,wangwu,agents-live,agents-development,agent-reviews}/import`、`/admin/historical-snapshots/import`（含 `agents-live` 月度 Token 双 Tab 导入）。
  - **登录、账号与顶栏**：`/login`、`/account` 及全局顶栏 `AppHeader` 账号区与 `ActorPicker`。
  - **能力指标**：`/capability/gewu`（及 `/:id`）、`/capability/gewu-devices`（及 `/:id`）、`/capability/wangwu`（及 `/:id`）、`/capability/agents-live`（及 `/:id`）、`/capability/agents-development`（及 `/:id`）、`/capability/agent-reviews`（及 `/:id`）、`/external/gewu/` 占位页。
  - **五组审批待办与顶栏消息中心**：`/approvals`、`/approvals/:id`、`/notifications` 及顶栏 `TopbarMessageCenter`。
  - **系统管理（9 路由）**：`/admin/{permissions,accounts,backups,inactivity,reminder-recipients,reviewer-provinces,list-columns,historical-snapshots,historical-snapshots/import}`。
- **4 切片改动明细（全部采用 Antd-First【直接替代】，强制复用包 1 沉淀的 `src/shared/ui/` 与 `src/shared/api/`）**：
  1. **SLICE-01｜通用导入向导与登录/顶栏**：
     - 在 `src/shared/ui/` 沉淀 `ImportStepsShell.tsx`，将 8 类导入页统一收口为 `Steps size="small"` 三步向导（`上传文件 → 校验修正 → 导入结果`）+ `Upload.Dragger` + `Alert` 模板与汇总条 + `Table` 预览内联修正 + `Result` 结果页；拆解 `ImportWizardPage`（693 行）与临界 `ImportRowDialog`（350 行）；清退原生 `type="file"`、手写确认框与 `importWizard.css`。
     - `LoginPage` 改为左右分栏联通红品牌登录页；`AccountSettingsPage` 改用 `Card + Descriptions/Form` 并删除 `account-settings.css`；`AppHeader` 账号区升级为 `Avatar + Dropdown`（含账号设置入口），**「切换测试账号」与 `ActorPicker` 仅在 `LOCAL_ACTOR` 态渲染，生产 `SESSION` 态完全不可见**。
  2. **SLICE-02｜能力指标全模块**：
     - 复用 `LedgerPageShell`、`FilterForm`、`TableActionCell`、`DetailDrawer`、`AppModal`，按独立页面彻底拆解 3 个主巨石与 3 个超 350 行文件：`IntelligencePages`（907 行）、`AgentReviewPages`（882 行）、`GewuDeployments`（631 行）、`GewuDevicesPage`（441 行）、`GewuDeviceDetails`（407 行）、`GewuArchiveUpload`（395 行）。
     - 智能体单条转上线改为 Antd `Modal + Form`；附件、截图、月度 Token 与格物压缩包归档统一改用 `Upload` / `Upload.Dragger` 对接包 1 下沉的 `shared/api/uploadToPresignedUrl`；清退 1 处原生 `type="month"`、5 处原生 `type="file"`、3 处裸 `fetch(intent.uploadUrl)` 及 `device-review.css`、`gewu-archives.css`、`gewu-deployments.css`。
  3. **SLICE-03｜五组审批/消息中心与系统管理**：
     - 审批与消息中心拆解 `ApprovalsPage`（633 行），切换 `LedgerPageShell + Tabs + DetailDrawer + Timeline`；`ApprovalDecisionDialog` 切 Antd `Modal + Form`；复用 `shared/events/notificationEvents.ts`；将 `ApprovalsPage` / `NotificationsPage` / `useNotificationCounts` / `InactivityAdministrationPage` 对其他 feature 的跨目录引用下沉至 `src/shared/`；删除 `message-center.css`。
     - 系统管理 9 路由拆解 `RolePermissionsPage`（657 行）与 `AccountsPage`（362 行），采用 `LedgerPageShell` / `Table` / `Tree` / `Drawer` / `Popconfirm`；删除 `RolePermissionsPage.css`、`HistoricalSnapshotsPage.css`。
  4. **SLICE-04｜门禁收口与 E2E 同步验收**：
     - 清理本包全部 8 份废弃 CSS 与被替代旧手写组件；复用 `frontend/e2e/antd-helpers.ts`，同步受影响 `LOCAL_ACTOR` 核心规格与 `SESSION` 模式 4 份关键 E2E（覆盖登录/账号、角色权限、批量导入向导、系统管理/审批），补齐包 2 布局健康巡检并在 Chrome + Firefox 三视口验收通过。

## B. 功能与业务逻辑清单
- **零后端改动红线**：严禁修改 `src/main/java/com/pluto/ndi/identity/` 及任何后端代码、Flyway 迁移或 OpenAPI；严禁修改 `/api/v1/auth/*`、`/api/v1/admin/*` 接口契约及 `identity_user_session.permission_snapshot` 逻辑。
- **依赖与过渡红线**：不新增任何 npm 依赖；严禁提前删除 `src/styles.css`、`src/shared/ui/CockpitBoard.tsx` 或卸载 `@tanstack/react-table`（留包 3 收口）；持续保障包 3 未迁移驾驶舱正常运行。
- **业务规则 100% 保真**：
  - 认证与权限：`SESSION` 态保留 `ndi_session` Cookie 与 `AUTH_CSRF_INVALID` 自动刷新重试；`LOCKED_ADMIN_PAGES` 仅 `SYSTEM_ADMIN` 可访问；`TopbarMessageCenter` 仅在具 `approvals:view` 或 `notifications:view` 时展示；角色权限快捷勾选（`agentPromotionPermissions.ts`）保持草稿态保存后持久化。
  - 导入与能力：10 套模板省市按本域导入权实时 Scope 并集下发，行修正弹窗保留业务分组、字段内联报错与省市联动；智能体单条转上线保留版本校验与目标详情链接；格物设备软删与压缩包归档权限不变；智能体评审仍禁提交人自审，其余四组审批保持现有自审与聚合规则。
- **视觉与代码红线**：遵循 `frontend-react-standards`（联通红 `#D61F26`、`tabular-nums`、零公网 CDN、Antd 6 新 API 零废弃警告、TS `strict: true` 零 `any`）；重构后单 `.tsx ≤ 350` 行（原则 ≤ 300 行），保留既有 `data-testid` 契约。

## C. 业务验收标准（AC）
- [ ] `AC-01` **零后端与零依赖红线**：`git diff` 不含任何 `src/main/`、`src/test/`、`db/migration` 及 `package.json` 新增依赖变更；`/api/v1/auth/*`、`/api/v1/admin/*` 与 `permission_snapshot` 逻辑零改动。
- [ ] `AC-02` **过渡兼容红线**：`src/styles.css`、`src/shared/ui/CockpitBoard.tsx` 与 `@tanstack/react-table` 均保留不动；`/workbench`、`/workbench/revenue`、`/workbench/scheduling`、`/workbench/wangwu` 页面正常渲染无报错。
- [ ] `AC-03` **通用三步导入向导（SLICE-01）**：沉淀 `src/shared/ui/ImportStepsShell.tsx`，全部 8 类导入页 / 10 条导入路由（含 `agents-live` 月度 Token 双 Tab）均收口为 `Steps` 三步向导（上传→校验修正→结果），预览内联修正、省市联动与确认导入链路正常。
- [ ] `AC-04` **登录、账号与顶栏安全边界（SLICE-01）**：`LoginPage` 与 `AccountSettingsPage` 完成 Antd 6 改造；顶栏升级为 `Avatar + Dropdown`，`LOCAL_ACTOR` 态可正常切换测试账号，**生产 `SESSION` 态 DOM 中不渲染「切换测试账号」入口与 `ActorPicker`**。
- [ ] `AC-05` **能力指标全模块改造（SLICE-02）**：格物部署/设备/归档、万悟、已上线/开发中智能体（含单条转上线 `Modal + Form`）、智能体评审全量复用包 1 `shared/ui/` 薄壳与 `shared/api/uploadToPresignedUrl` 完成 Antd 6 直接替代，增删改查、附件上传与审批提交均正常。
- [ ] `AC-06` **五组审批待办与顶栏消息中心（SLICE-03）**：`/approvals`、`/approvals/:id`、`/notifications` 与 `TopbarMessageCenter` 切换 Antd 6（`LedgerPageShell + Tabs + DetailDrawer + Timeline`、`Modal + Form`），复用 `notificationEvents.ts`，五组审批与权限显隐行为无回归。
- [ ] `AC-07` **系统管理 9 路由改造（SLICE-03）**：`/admin/{permissions,accounts,backups,inactivity,reminder-recipients,reviewer-provinces,list-columns,historical-snapshots,historical-snapshots/import}` 全部完成 Antd 6 改造，角色权限树/快捷勾选、账号管理、备份与历史快照导入功能无回归。
- [ ] `AC-08` **6 个主巨石与超限文件强制拆解**：`IntelligencePages`、`AgentReviewPages`、`ImportWizardPage`、`RolePermissionsPage`、`ApprovalsPage`、`GewuDeployments` 及 `GewuDevicesPage`、`GewuDeviceDetails`、`GewuArchiveUpload`、`AccountsPage`、`ImportRowDialog` 全部拆解完毕，本包所有新增/重构 `.tsx ≤ 350` 行（原则 ≤ 300 行），无多页塞一文件。
- [ ] `AC-09` **4 项机械门禁与废弃清理**：本包目录内零原生 `type="date"` / `type="month"` / `type="file"`、零 `window.confirm` / `window.alert` / 锁屏写法、零跨 feature 内部引用与裸 `fetch(`；8 份废弃 CSS（`importWizard.css`、`account-settings.css`、`device-review.css`、`gewu-archives.css`、`gewu-deployments.css`、`message-center.css`、`RolePermissionsPage.css`、`HistoricalSnapshotsPage.css`）及被替代手写组件均已删除。
- [ ] `AC-10` **构建与 Antd 6 合规**：`cd frontend && npm run format:check && npm run build` 零报错通过；运行时控制台零 Antd 6 废弃 Prop 警告与零未捕获异常。
- [ ] `AC-11` **E2E 契约同步**：保留既有 `data-testid` 契约，复用 `frontend/e2e/antd-helpers.ts`，同步受影响 `LOCAL_ACTOR` 规格与 4 份 `SESSION` 核心 E2E（覆盖账号/登录、角色权限、导入向导、系统管理/审批）全部通过。
- [ ] `AC-12` **跨浏览器三视口布局健康**：在 Chrome 与 Firefox 下完成 `1440×1000`、`1440×850`、`1280×720` 三视口验收，核心页面零整页横滚（`scrollWidth <= clientWidth`）、操作列零裁切、抽屉/弹窗底栏按钮可达可点。

## D. 本期不做（Out of Scope）
- 不改造四大站内驾驶舱（`/workbench`、`/workbench/revenue`、`/workbench/scheduling`、`/workbench/wangwu`）及驾驶舱间跨引用（`mapGeometry.ts`、`CockpitRegions.tsx`、`scheduling-cockpit/assets/*.svg` 等，留包 3）。
- 不删除 `src/styles.css`、`src/shared/ui/CockpitBoard.tsx`，不卸载 `@tanstack/react-table`，不新增 `echarts` 等新依赖（留包 3）。
- 不做任何后端接口、数据库表结构、权限模型或审批规则变更。
- 不做移动端/小屏（375×812）适配，不触碰客户只读参考目录。
