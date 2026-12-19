# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-antd-all-modules/`
- **最高层测试接缝（理想 1 个）**：`PC 登录后从顶栏进入业务路由，执行操作并刷新核对权限与结果`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 包 1、已批准跳过 UI | AC-03、AC-04、AC-08、AC-09、AC-10 | 无表变更；shared/imports、shared/ui、shared/auth、features/{auth,local-auth}、app/AppHeader.tsx | 十路导入、双模式账号入口 | `[ ]` |
| `SLICE-02` | SLICE-01 | AC-03、AC-05、AC-08、AC-09、AC-10 | 无表变更；features/capabilities | 六组列表、详情、导入及外部占位 | `[ ]` |
| `SLICE-03` | SLICE-02 | AC-03、AC-06、AC-07、AC-08、AC-09、AC-10 | 无表变更；features/{approvals,admin}、shared/{approval,events} | 五组审批、消息、九条管理路由 | `[ ]` |
| `SLICE-04` | SLICE-03 | AC-01、AC-02、AC-08、AC-09、AC-10、AC-11、AC-12，回归 AC-03 至 AC-07 | 无表变更；包 2 全域与 frontend/e2e | 差异审计、规格同步、独立 QA | `[ ]` |

### 全片约束（01-prd.md §B、§D，AC-01、AC-02）
- 同一 Worktree 每片由独立 Worker 串行接手，以上源码路径相对 frontend/src。每片核对前片提交与工作区，保留他人修改。
- 接口、operationId、库表增量均为零，按增量规范不生成 02-openapi.yaml、03-schema.sql。禁改后端（含测试）、SQL、Flyway、OpenAPI、鉴权及审批契约。
- 沿用封装客户端、/api/v1/auth/*、/api/v1/admin/*、ndi_session、AUTH_CSRF_INVALID 自动刷新重试与 identity_user_session.permission_snapshot。接口实时撤权与重登刷新菜单分别验证。
- 不增依赖。styles.css、shared/ui/CockpitBoard.tsx、@tanstack/react-table 及驾驶舱跨引用留包 3；回归 /workbench 及其 revenue、scheduling、wangwu 子页。
- 复用包 1 shared/ui，Antd 6 新 API、#D61F26、tabular-nums、离线零 CDN、TS strict 零 any。保留 data-testid，逐片扫描受影响的 frontend/e2e，交第 4 片统一同步。

### SLICE-01 定向检查
- 首入口 shared/imports/ImportWizardPage.tsx → 新建 shared/ui/ImportStepsShell.tsx。Steps small 串联 Upload.Dragger、Alert、Table 与 Result；分离任务状态、映射、预览和确认，拆 ImportRowDialog 的分组、联动和错误展示。
- 按 §A 路由逐项验 8 类页面、10 条路径及 agents-live 月度 Token 双 Tab。先接公共向导，能力和历史快照外层分别由 02、03 接续。
- 覆盖模板按本域导入角色 Scope 并集、无权拒绝、换省清市、歧义保留、字段与行级报错、修正重检、筛选分页跨页选择、取消与确认结果。
- LoginPage 双栏、AccountSettingsPage 资料与安全表单、AppHeader Avatar + Dropdown。仅 LOCAL_ACTOR 渲染「切换测试账号」和 ActorPicker，实测切换；SESSION 展开菜单后两者 DOM 数量均为 0，核对登录、账号设置与退出。
- 移除 importWizard.css、account-settings.css 及引用。

### SLICE-02 定向检查
- IntelligencePages、AgentReviewPages、GewuDeployments 按路由拆列表、详情、导入入口；GewuDevicesPage 拆筛选与列，GewuDeviceDetails 拆附件与操作，GewuArchiveUpload 拆上传状态与归档列表。
- 复用 LedgerPageShell、FilterForm、TableActionCell、DetailDrawer、AppModal。逐域核对 CRUD、深链、提交审批与 /external/gewu/ 占位。
- /capability/gewu 删除 GewuDeployments.tsx 原独立 empty-state 段落，仅由表格渲染一套 Antd Empty。筛选无结果断言一个，恢复有数据断言零个。
- 转上线 Modal + Form 核对源编辑与目标新增 Scope、版本冲突及成功详情链接。设备软删核对版本和父级范围，归档保留原读写删除权限与待解密状态。
- 月份改 DatePicker 月选择，附件、截图、Token、归档用 Upload 或 Dragger；预签名直传统一走 shared/api/uploadToPresignedUrl，核对失败重试与完成回执，普通导入沿用向导接口。
- 清退 1 处 month、5 处 file、3 处裸直传及 device-review.css、gewu-archives.css、gewu-deployments.css。

### SLICE-03 定向检查
- ApprovalsPage 拆分组列表、详情与时间线，接 LedgerPageShell、Tabs、DetailDrawer、Timeline；ApprovalDecisionDialog 用 Modal + Form。核对五组聚合、审批后回刷、智能体评审禁本人自审，其余四组保留资格与 Scope。
- ApprovalsPage、NotificationsPage、useNotificationCounts、InactivityAdministrationPage 的跨域依赖下沉 shared，复用 shared/events/notificationEvents.ts。TopbarMessageCenter 验 approvals:view、notifications:view 单有、双有、均无及计数失败。
- RolePermissionsPage 拆权限树与草稿，AccountsPage 拆列表与编辑抽屉，复用 Table、Tree、Drawer、Popconfirm。验 LOCKED_ADMIN_PAGES 仅 SYSTEM_ADMIN 可进，agentPromotionPermissions.ts 四键增补不覆盖原选项，失败保留草稿，保存重载持久化。
- 按 AC-07 九路核对账号启停、备份、督办、接收人、评审省份、列配置、历史快照及管理员导入。删除 message-center.css、RolePermissionsPage.css、HistoricalSnapshotsPage.css。

### SLICE-04 收口与独立验收
- 从 e808390 对照全包差异（含未提交项），复查 AC-01、AC-02 和上述 11 个拆分点。逐文件统计新增或重构 tsx，原则 ≤300 行、上限 350 行，禁止同文件多页。
- 核对八份 CSS、引用及被替代手写组件清零。扫描包内原生 date/month/file、window.confirm/alert 与锁屏、跨 feature 内部引用（含别名）、裸 fetch，逐项零命中。
- 执行 cd frontend && npm run format:check && npm run build；运行时检查 Antd 废弃属性警告及未捕获异常均为零。
- 复用 frontend/e2e/antd-helpers.ts，同步 LOCAL_ACTOR 导入、能力、审批消息、权限及管理规格，补布局巡检。保留原场景与断言强度，不跳过用例。
- SESSION 四份核心规格选 e2e/session/{account,role-permissions,import-wizard,administration}.spec.ts；另核对 approval-self-review、role-permission-messages 的审批与消息断言，受影响同步。
- 独立 QA 用 scripts/run-project-e2e.sh 隔离环境实跑双模式与 Chrome、Firefox 各 1440×1000、1440×850、1280×720。逐页查 scrollWidth <= clientWidth、表内滚动、固定操作列完整、抽屉和弹窗底栏可点击。
- QA 截图与 trace 存主仓库 .orca-artifacts/2026-12-antd-all-modules/qa-artifacts/，不入库。开发自测与独立验收分开记录。
