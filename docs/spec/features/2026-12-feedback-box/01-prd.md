# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-feedback-box`
- **是否涉及界面改动**：是（完全复用现有浅色台账、抽屉与上传组件，负责人已拍板跳过 UI 阶段，确认后直转 `@Developer`）

## A. 界面与交互改动清单
- **端别与路由**：
  - PC 桌面端全站顶栏：`AppHeader`（`TopbarMessageCenter` 左侧）新增「意见收集箱」图标按钮，点击打开右侧抽屉（不打断当前页面）。
  - PC 桌面端管理页：新增 `/admin/feedback`（归入左侧「系统管理」菜单组，加入 `LOCKED_ADMIN_PAGES`，仅 `SYSTEM_ADMIN` 可见）。
- **改动明细**：
  - **用户侧「意见收集箱」抽屉**（复用 `DetailDrawerShell` 640–720px、`maskClosable={false}`、`useDirtyFormGuard`，报错原位 `<Alert>`）：
    - **Tab 1「提交意见」**（默认）：意见类型单选（Bug 反馈默认 / 功能建议）、意见描述（必填，5～2000 字）、图片上传（选填，点击/拖拽/剪贴板粘贴，最多 5 张，单张 ≤ 5MB，支持 `png/jpg/jpeg/webp`，支持缩略图预览与移除）。打开时自动采集当前页面路由（`pathname + search`）随单上报；提交按钮在上传与保存期间置 `loading` + `disabled` 防连点，成功后提示并切至「我的意见」。
    - **Tab 2「我的意见」**：按提交时间倒序展示本人提交列表（提交时间、类型、描述、截图缩略图点击 `Image.PreviewGroup` 放大预览、状态标签、管理员处理回复）；空态给出明确引导文案。
    - `SYSTEM_ADMIN` 在抽屉顶部展示快捷入口「前往管理页 → `/admin/feedback`」。
  - **管理员「意见收集」页 `/admin/feedback`**（复用 `LedgerPageShell`、`FilterForm`、`TableToolbar`、`TableActionCell`、`DetailDrawerShell`、`confirmDanger()`）：
    - 筛选栏：关键词（意见描述 / 提交人姓名 / 登录名）、处理状态（全部 / 待处理 / 评估中 / 已采纳 / 已解决 / 未采纳）、意见类型、提交时间区间（北京时间 `Asia/Shanghai`）。
    - 列表列：提交时间、提交人（姓名 + 登录名 + 角色/组织）、类型、来源页面、意见摘要、图片数（点击大图预览）、处理状态（使用新增前端公共组件**行内下拉框即时保存**，不弹窗打断；默认空值显示占位「请选择」，请求中行级 `loading/disabled` 防连点，失败自动回滚原值并提示）、操作（详情 / 删除）。
    - 详情抽屉：完整意见描述、截图画廊放大预览、来源页面路径与浏览器环境、处理状态选择 + 处理回复（选填，≤ 1000 字）统一保存；删除按钮走 `confirmDanger()` 二次确认。
  - **E2E 契约**：顶栏入口、提交表单、我的意见列表、行内状态切换、详情回复保存与删除确认均补齐小写短横线 `data-testid`（`feedback-*`）。

## B. 功能与业务逻辑清单
- **公共能力补齐（沉淀至平台公共层，禁止写死在反馈业务内部）**：
  - **后端公共文档能力（`documents` 模块）**：
    1. 在 `DocumentDirectory` / `DocumentService` 公共层补齐**可复用的访问鉴权封装**（如带归属/权限断言的受控预览下载与列表读取入口，或公共校验守卫），使业务调用方显式传入权限/归属校验策略，杜绝未来新业务直接裸调 `download`/`listAvailable` 造成横向越权；
    2. 公共媒体类型白名单 `DocumentService.ALLOWED_MEDIA_TYPES` 扩展支持 `image/webp`；
    3. 复用 `DocumentService.deleteScope(...)` 既有 `TransactionSynchronization.afterCommit()` 事务提交后最佳努力清 MinIO 能力（MinIO 失败仅记 `WARN` 不回滚、不阻塞主事务），并在 `MysqlBackupMapper` 公共备份作用域清单补充 `FEEDBACK_IMAGE`。
  - **后端公共字符串截断工具（`shared` 模块）**：在 `com.pluto.ndi.shared` 公共层沉淀安全截断工具方法（`null` 安全、按最大字符数静默截断，不抛异常），供 `page_path`（≤ 255）与 `user_agent`（≤ 512）及后续上下文辅助字段统一复用，永不因辅助字段超长触发 400 阻断提交。
  - **前端公共行内异步选择组件（`frontend/src/shared/ui/`）**：沉淀通用行内下拉即时保存组件（如 `InlineAsyncSelect`），统一封装空值占位、请求中行级 `loading/disabled` 防连点、异常/冲突自动回滚原值与错误提示，供 `/admin/feedback` 及后续台账列表复用。
- **状态机与业务规则**：
  - 新增 Flyway 迁移（顺延当前最新 Flyway 版本号）建 `system_feedback` 表：主键 `BINARY(16)` UUID，含 `category`（`BUG`/`SUGGESTION`）、`content`、`page_path`（`VARCHAR(255)`）、`user_agent`（`VARCHAR(512)`）、`status`（允许 `NULL`，默认 `NULL` 展示为「待处理」；枚举 `EVALUATING` 评估中 / `ADOPTED` 已采纳 / `RESOLVED` 已解决 / `REJECTED` 未采纳）、`admin_reply`（`VARCHAR(1000)`）、`handled_by`、`handled_at` 及标准 `created_by/at`、`updated_by/at`、`deleted_at`、`version_no`。
  - 管理员可在「待处理（空）」与 4 态间自由切换，行内切换状态与详情保存均校验乐观锁 `version_no`，并发冲突返回 409；状态变更、回复保存、逻辑删除均写入 `system_audit_event`。
- **权限与校验**：
  - `SecurityConfig` 显式放行 `/api/v1/feedback/**`（仅限已认证用户）；管理端 `/api/v1/admin/feedback/**` 强校验 `SYSTEM_ADMIN`。顶栏入口对全员可见，不依赖消息权限。
  - 用户端列表/详情严格按 `created_by = currentActorId` 与 `deleted_at IS NULL` 隔离；图片读写通过上述 `documents` 公共鉴权封装强制校验：用户端仅允许 `feedback.createdBy == currentActorId`（且未软删），管理端仅允许 `SYSTEM_ADMIN`。
  - 用户输入 `content`（必填，去空白后 5～2000 字）、`adminReply`（选填，≤ 1000 字）按既有 Jakarta Validation 超限返回 400；图片单条最多 5 张、单张 ≤ 5MB、仅限允许的图片 MIME。

## C. 业务验收标准（AC）
- [ ] `AC-01`：任意已登录用户在顶栏消息按钮左侧可见「意见收集箱」按钮（即使无消息/审批权限亦可见），点击后以右侧抽屉打开且不离开当前页面。
- [ ] `AC-02`：用户可在「提交意见」中填写描述（5～2000 字）并经点击/拖拽/粘贴上传最多 5 张图片（`png/jpg/jpeg/webp`，单张 ≤ 5MB），提交期间按钮锁定防连点；成功后自动展示于「我的意见」，初始状态为「待处理」。
- [ ] `AC-03`：用户在含超长查询参数的页面（路由超 255 字符）或超长 UA 下提交意见仍可成功，后端通过 `shared` 公共截断工具静默截断 `page_path`（≤ 255）与 `user_agent`（≤ 512）入库不报错。
- [ ] `AC-04`：用户 A 在「我的意见」及 `/api/v1/feedback/**` 仅可见本人未删除记录；尝试访问用户 B 的意见详情或经 `documents` 公共鉴权封装调用图片列表/下载接口时后端拒绝（403/404），杜绝跨用户/跨省截图越权。
- [ ] `AC-05`：非 `SYSTEM_ADMIN` 账号在左侧菜单不可见 `/admin/feedback`，直接访问页面路由自动回退，调用 `/api/v1/admin/feedback/**` 返回 403。
- [ ] `AC-06`：`SYSTEM_ADMIN` 在 `/admin/feedback` 可按关键词、状态（含待处理）、类型、提交时间区间筛选列表，查看提交人（姓名/账号/角色组织）、提交时间、来源页面、意见内容与大图预览。
- [ ] `AC-07`：`SYSTEM_ADMIN` 通过 `shared/ui` 公共行内异步选择组件切换状态（默认空占位 → 评估中/已采纳/已解决/未采纳）即时保存无需弹窗确认，请求中行级防连点，并发冲突或失败时回滚原值并提示；详情抽屉可保存处理回复，保存后用户侧「我的意见」刷新即可见最新状态与回复，审计日志留痕。
- [ ] `AC-08`：`SYSTEM_ADMIN` 删除意见需经二次确认，删除后执行 `deleted_at` 软删并调用 `DocumentService.deleteScope` 触发事务提交后清理与审计留痕，列表不再展示；即使 MinIO 清理失败，数据库删除仍正常提交并仅记录告警日志。

## D. 本期不做（Out of Scope）
- 管理员变更状态或回复时向用户推送站内消息（不接入 `workflow` 通知中心）。
- 全员公开意见看板、用户编辑/撤回已提交意见、多轮评论回复、意见导出与批量删除。
