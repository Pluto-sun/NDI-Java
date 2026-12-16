# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）

- **对应需求目录** `docs/spec/features/2026-12-role-permission-config/`。接口映射见 `02-openapi.yaml`，迁移见 `03-schema.sql`。
- **最高层测试接缝** 浏览器覆盖管理员配置、切换身份和在线撤权；HTTP 集成测试表驱动覆盖升级授权、跨范围、竞争、审批状态及计数，复用现有 MySQL 测试底座。

## 2. 状态图例

- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-01, AC-02, AC-03 · `listRolePermissionConfigs`、`getRolePermissionConfig`、`replaceRolePermissionConfig`、`resetRolePermissionConfig` | 权限三表、审计表、`RolePermissionsPage` | 升级前后按真实角色及域比对，断言 AC-02 三处删除例外，未知键、无 view、空授权、同版本 PUT/reset 竞争、审计回滚、系统管理锁定 | `[OK]` |
| `SLICE-02` | SLICE-01 | AC-04, AC-05, AC-06, AC-08, AC-09, AC-12 · `getCurrentIdentity`、`getCurrentProjectUser`、`getGewuCockpitAccess`、`deleteRegisterRecords`、`deleteFilteredRegisterRecords`、`getGewuDeviceDetail`、`deleteGewuDevice`、`deleteAgentReviewDraft`、`x-authorization-mapping` | `PermissionProvider`、应用外壳和模块列表/详情、会话快照、各域存量表、设备软删除 DDL 与删除按钮 | Scope 隔离、批量不越权、软删、待审保护、SESSION 在线 403 与重新登录、LOCAL_ACTOR 切换、空授权落地 | `[OK]` |
| `SLICE-03` | SLICE-02 | AC-07, AC-08, AC-09, AC-10, AC-11, AC-12 · `getProjectNotificationCounts`、`getRevenueNotificationCounts`、`getAgentReviewNotificationCounts`、`x-approval-mapping` | 现有审批/通知表、`TopbarMessageCenter`、`useNotificationCounts` | 五组发起/处理/候选/交接的正反例及待办；两维各关与全关、加载失败、计数去重、在线审批撤权 | `[OK]` |

## 4. 开发与 QA 回执

- 开发前读 `backend-standards`、`frontend-react-standards`、`verify-ndi-java`。PC 定稿以主库 `.orca-artifacts/2026-12-role-permission-config/ui-preview/` 为准。
- 开发收口执行相关后端测试及 `./mvnw -q test`、前端格式与构建、隔离 Chromium desktop 冒烟。QA 最终执行 `NDI_E2E_BROWSER_MATRIX=1` 三浏览器 desktop，至少一条完整 SESSION 链路。
- 开发、QA 分别附 `scripts/check-high-risk.sh` 单行实际输出。DDL、identity、permission 均按高危变更上报。QA 通过后暂停合并，等负责人明确确认。开发不自行合入。
