# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-feedback-box/`，以 01-prd、02-openapi、03-schema 为准，跳过 UI 阶段。
- **最高层测试接缝**：同一条意见从 AppHeader 上传提交，经 /admin/feedback 处理、本人复查、管理员删除至重新申请下载链接被拒。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` 后端整包 | 无 | AC-02、AC-03、AC-04、AC-05、AC-06、AC-07、AC-08，接口组 U、M 全部 | V7 system_feedback、document_object、system_audit_event，feedback、documents、shared、backup、SecurityConfig | 纯 JUnit + AdministrationIT 嵌套分组及存储、备份回归 | [ ] |
| `SLICE-02` 前端含静态 E2E 整包 | SLICE-01 | AC-01、AC-02、AC-03、AC-04、AC-05、AC-06、AC-07、AC-08，接口组 U、M 全部 | AppHeader、app 路由菜单、features/feedback、shared/ui/InlineAsyncSelect.tsx、frontend/e2e | 组件纯测、静态编写并登记 Playwright 用例，联调留收尾 | [ ] |

### 接口锚点（02-openapi.yaml）
- U：`reserveFeedbackUpload`、`beginFeedbackImage`、`completeFeedbackImage`、`removeFeedbackImage`、`submitFeedback`、`listMyFeedback`、`getMyFeedback`、`downloadMyFeedbackImage`。
- M：`listAdminFeedback`、`getAdminFeedback`、`handleFeedback`、`deleteFeedback`、`downloadAdminFeedbackImage`。

### 串行实施与 QA 重点
- 01：核实 Flyway 最新版本。管理规则置于宽泛 admin 匹配前，服务层复核角色。documents 的 DocumentDirectory/DocumentService 受控封装覆盖所有图片读写，公共 ALLOWED_MEDIA_TYPES 增 image/webp。测试跨人、跨省、错作用域、错图 ID、已删除及管理员走本人入口。
- 01：首张并发共用一个占位，父行先加锁。验证第六张并发、提交后补图、重复完成和回滚。建议按创建时间 24 小时回收未提交占位，回收与提交互斥，同软删走 deleteScope。单图移除同步扩展 delete 的提交后清理范围。MysqlBackupMapper 仅排除 DELETED 的 FEEDBACK_IMAGE，验证有效图仍可备份。
- 01：shared 截断测 null、边界、超长及非 BMP 字符。验证上海日期跨日、四态双向切换及清空、行内不覆盖回复、并发 409、审计原子性、回滚不删对象及 afterCommit 故障仅 WARN。
- 02：复用浅色 LedgerPageShell、FilterForm、DetailDrawerShell、useDirtyFormGuard、confirmDanger 和 MinIO uploadToPresignedUrl。检查脏表单切页签、关闭与返回，三种上传、预览移除、重复提交、无消息权限入口及 LOCKED_ADMIN_PAGES 路由回退。
- 02：管理列表复用通用 InlineAsyncSelect。覆盖空值占位、行级 loading/disabled、失败和冲突恢复旧值并提示，重取最新版本，详情冲突保留未保存输入。补 feedback-* 测试标识，不接 workflow。
- 两片各自同步 scripts/test_registry.py。收尾先核对 `bash scripts/verify-gate.sh admin,shared --impact permission,shell --list` 扩域范围，再按授权执行对应 --e2e，终验 `NDI_E2E_BROWSER_MATRIX=1 bash scripts/verify-gate.sh all --e2e`。
- QA：隔离 tmpfs，覆盖 LOCAL_ACTOR、SESSION 与 CSRF 重试、1440×850 滚动及三浏览器。另查文档预算、高危路径和离线资源，迁移与鉴权变更报批。证据仅放主仓 .orca-artifacts/2026-12-feedback-box/。
