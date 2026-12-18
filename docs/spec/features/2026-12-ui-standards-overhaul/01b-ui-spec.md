# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **需求代号**：`2026-12-ui-standards-overhaul`
- **特性 Worktree / 分支**：`feat/2026-12-ui-standards-overhaul`（工作目录 `2026-12-ui-standards-overhaul`）
- **定稿基线与截图说明**：人工闸门 2 已通过 `http://127.0.0.1:5174/` 实时预览定稿（PC 桌面端 `1440×1000` 及 `1440×850` 矮屏基线，`DELIVERY_MODE=offline` 零公网 CDN / 外部字体；负责人未要求留存静态视觉基线图，故未生成 `.orca-artifacts/` 静态截图）。

## 2. 冻结样式的前端文件清单（共 48 个文件：47 修改 + 1 新增；全栈仅替换 `// TODO(API):`）
- **共享组件与样式（8 个：7 改 + 1 新增）**：
  - `frontend/src/styles.css`、`frontend/src/app/{App.tsx,shell.css}`：流式筛选栏、Bordered Descriptions 详情网格、顶部操作区与全站文案样式基线。
  - `frontend/src/shared/list-columns/{PersonalizedTable.tsx,listColumns.css}`、`frontend/src/shared/ui/{InfoTooltip.tsx（新增）,MultiSelect.tsx,useBatchDelete.tsx}`：表格标题栏右置 `批量删除（N）→ 排序 → 列设置`、新增 `ⓘ` 轻提示组件、移除 `filtered` 筛选批量删除分支并统一按钮文案。
- **9 个业务台账与 10 个详情页（20 个）**：
  - 项目域（4 个）：`frontend/src/features/projects/{ProjectsPage.tsx,ProjectDetailPage.tsx,ProjectInactivityNotices.tsx,types.ts}`（补齐管理员复选框与行勾选传参，详情页改 Bordered Descriptions，`IdentityUserView` 增补只读展示字段类型）。
  - 排产域（3 个）：`frontend/src/features/production/{ProductionPages.tsx,PlanForm.tsx,production.css}`。
  - 创收域（6 个）：`frontend/src/features/revenue/{RevenuePages.tsx,RevenueDetailPage.tsx,RevenueFieldsForm.tsx,RevenueSourceForm.tsx,RevenueSignals.tsx,revenue.css}`。
  - 能力域（7 个）：`frontend/src/features/capabilities/{GewuDeployments.tsx,GewuDevicesPage.tsx,GewuDeviceDetails.tsx,gewu-deployments.css,IntelligencePages.tsx,AgentReviewPages.tsx,AgentReviewSignals.tsx}`（修复 `GewuDevicesPage` 主按钮居右与标题栏、补齐 `AgentReviewPages` 标题栏与 `DRAFT` 勾选删除、统一内嵌设备明细描述表）。
- **个人设置与全站文案治理页（13 个）**：
  - 个人设置（2 个）：`frontend/src/features/auth/{AccountSettingsPage.tsx,account-settings.css}`（拆分「基本资料」与「账号安全」区块）。
  - 审批、消息与创收组织（3 个）：`frontend/src/features/approvals/{ApprovalsPage.tsx,NotificationsPage.tsx}`（含 `/approvals/:id` 详情描述表）、`frontend/src/features/revenue/RevenueOrganizationsPage.tsx`。
  - 系统管理（8 个）：`frontend/src/features/admin/{AccountsPage,BackupsPage,HistoricalSnapshotsPage,InactivityAdministrationPage,ListColumnAdministrationPage,ReminderRecipientsPage,ReviewerProvincesPage,RolePermissionsPage}.tsx`。
- **导入向导与修正弹窗（7 个）**：
  - 公共引擎与修正弹窗（5 个）：`frontend/src/shared/imports/{ImportRowDialog.tsx,ImportWizardPage.tsx,context.tsx,importWizard.ts,importWizard.css}`（8 套导入页默认 `<details>` 折叠规则，弹窗业务域分组与字段级内联报错）。
  - 业务导入配置（2 个）：`frontend/src/features/projects/ImportProjectsPage.tsx`、`frontend/src/features/capabilities/MonthlyTokenImportDialog.tsx`。

## 3. 核心 UI / 交互冻结决策摘要
1. **9 个业务台账筛选与操作区**：按控件设宽左对齐流式筛选，「查询 / 重置」紧跟末项；≥1280px 两层单行操作区（顶栏次级在左、主动作在最右；表格标题栏左「清单标题 + 共 N 条」、右 `批量删除（N）→ 排序 → 列设置`）；下线「删除筛选结果」；补齐项目台账管理员复选框，修复 `GewuDevicesPage` 按钮顺序/标题栏与 `AgentReviewPages` 标题栏。
2. **10 个业务详情页（A 方案）**：统一为 Bordered Descriptions（左右分布 + 浅灰标签底色 + 1px 极浅灰细框线），短字段 2～3 列对齐、长文本跨列展示、空值显示 `—`。
3. **个人设置与全站文案三档治理**：`/account` 拆分「基本资料」（只读角色/组织范围标签 + `ⓘ 由管理员维护`）与「账号安全」（登录账号/密码独立成行）；全站删除顶部纯说明句、辅助规则降级为 `ⓘ`/副文案/`placeholder`、仅保留高危二次确认告警与默认折叠的导入规则。
4. **8 套导入向导与修正弹窗**：导入页规则默认 `<details>` 折叠；`ImportRowDialog` 按业务域分组、长短控件分流（3 列单行 vs 整行多行文本域），并解析 `errorsJson` 实现字段级红框内联报错（兼容省市复合双字段标红，跨字段/行级错误保留顶部汇总）。

## 4. 界面倒逼的后端数据、接口与开发/QA 同步诉求
- **新增/变更出参字段与枚举**：
  - `IdentityUserView`（覆盖 `GET /api/v1/auth/me`、`PUT /api/v1/auth/me`、`POST /api/v1/auth/sessions`、`GET /api/v1/projects/me`）增补只读展示字段 `roleLabels`（角色中文名列表）与 `organizationScopeLabel`（组织数据范围文本）；详见 `frontend/src/features/projects/types.ts:30` 与 `frontend/src/features/auth/AccountSettingsPage.tsx:9` 的 `TODO(API)`，后端就绪后移除前端本地推导兜底。
- **高危接口下线与删除语义对齐**：
  - 后端同步下线 `POST /api/v1/record-deletions/{register}/filtered` 与 `POST /api/v1/admin/record-deletions/{register}/filtered`，并移除 `POST /api/v1/admin/record-deletions/PROJECTS` 对项目按勾选软删的拦截；详见 `frontend/src/shared/ui/useBatchDelete.tsx:49` 的 `TODO(API)`。
- **开发与 QA 期 E2E 同步更新诉求**：
  - 同步更新 `frontend/e2e/import-projects.spec.ts`（适配分组弹窗，替换旧扁平 `.import-row-fields > label` 断言）与 `frontend/e2e/batch-delete-and-topbar.spec.ts`（移除/替换已下线的 `/filtered` 用例并补齐项目台账勾选删除验证）。
