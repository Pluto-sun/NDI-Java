# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-account-batch-import/`
- **最高层测试接缝（理想 1 个）**：`PC /admin/accounts/import → confirmAccountImport → SESSION 登录`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` 后端、迁移与测试 | identity 与 DDL 高危审签 | AC-01～AC-10，见下方全部操作 | `03-schema.sql` 对应新增 Flyway 迁移，identity、administration、shared/imports，identity_user_account、identity_user_role、system_audit_event、import_template_configuration | 纯 JUnit、AdministrationIT、架构守护 | [ ] |
| `SLICE-02` 前端与静态 E2E 用例 | `SLICE-01` 契约及测试通过 | AC-01～AC-10，同一组操作 | frontend/src 下 app 路由、features/admin/{AccountsPage,ImportTemplateConfigTab,账号导入页}、shared/auth/permissions.ts、shared/imports、Playwright 规格 | 前端纯测、格式、构建，登记浏览器用例 | [ ] |

### 操作索引（02-openapi.yaml）
- AC-01、AC-02：`listAdminImportTemplates`、`getAdminAccountTemplate`、`saveAdminAccountTemplate`、`resetAdminAccountTemplate`、`readAccountTemplate`、`downloadAccountTemplate`。
- AC-01～AC-07、AC-10：`getAccountImportTask`、`uploadAccountImport`、`saveAccountImportTask`、`discardAccountImportTask`、`getAccountImportBatch`、`reviseAccountImportRow`、`downloadAccountFailedRows`。
- AC-01、AC-03～AC-10：`confirmAccountImport`。

### SLICE-01 实施与验证边界
- 高危审签覆盖 identity 授权、密码、管理锁及两表迁移。核对最新 Flyway 序号，复用 ImportTaskStore 并登记 account 白名单，验证迁移与 Hibernate validate。
- 账号专用控制器显式鉴权，复用 TabularImportEngine，避免继承复数路径及通用无密码确认入口。每个操作测试非管理员 403、停用、跨操作者及撤权。
- ACCOUNTS 设 adminOnly，扩展 fields_json 保存邮箱必填位，兼容旧 11 套配置。测越权改必填、版本冲突、重置、备注排序、三色与跳备注行。
- 无 Spring 单测覆盖 AC-03～AC-07 的组合矩阵、简称歧义、遗留地市、规范化判重、警告清空与重检。DS_TECH 展示改「数科」，码值不变，回归手工创建管理员。
- 预检全批判重。确认另设选行复核接缝，通用 confirm 在 beforeConfirm 前已全批 checkRows，不能仅在回调内过滤。测伪造 READY 含管理员、重复行号、空选、未选项并发冲突。
- 单事务按 lockAdministration → 操作者锁及实时资格 → actor 任务锁取当前批次，避免锁前读取形成旧快照。复用单建校验，批量写入用参数化 Mapper。个人资料并发修改由登录名、邮箱唯一索引兜底。
- AdministrationIT 内 @Nested 双连接测并发新建、重复确认、旧批次和中途失败。断言整批回滚且任务可修正，成功仅选中行启用，每人一条 IDENTITY_ACCOUNT_CREATED 带批次号，提交后清源文件。
- validPassword 校验后逐账号用 PasswordEncoder 编码。请求对象禁止输出密码，检查非法输入与异常路径、任务 JSON、快照、日志、审计、响应及测试证据无明文。拒绝密码列进入源文件存储。

### SLICE-02 实施与验证边界
- 按 PRD A 保留 testid 与 LOCKED_ADMIN_PAGES 守卫，复用 ImportWizardPage、ImportStepsShell、ImportRowDialog。客户端适配单数路径，保留 CSRF 重试。覆盖路由回退、返回刷新、角色全站展示。
- 复用配置页，区分显隐与必填，测 AC-02 锁定状态、警告汇总、换省清市、修正重检及部分勾选。确认前双框默认密文、各自可切明文，原值一致且非全空白，测 5/6/128/129 位。
- 关闭、取消、提交完成与卸载清空密码，不入草稿、缓存、URL 或追踪。静态编写 LOCAL_ACTOR 主流程与 SESSION 新账号登录及 Scope 断言，覆盖 1440×850，浏览器执行留验收。
- 两片各自同步 scripts/test_registry.py，核对 admin 与 shared 影响范围，在同一工作树串行交接。
