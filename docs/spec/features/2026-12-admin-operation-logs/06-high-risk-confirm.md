# 高危变更确认

## 1. 命中文件
- 基准 main 与 origin/main 均为 7996090，bash scripts/check-high-risk.sh main 判定 HIGH_RISK=YES。
- DDL 命中本目录 03-schema.sql、db/migration/V202701011657__audit_event_columns.sql 和 V202701011658__audit_event_indexes.sql。
- 后端命中 shared/security/SecurityConfig.java、administration/dto/OperationLogFilter.java 及 identity/service 下 AccountImportService、IdentityBootstrapService、IdentitySessionService。
- 前端命中 shared/auth/permissions.ts、features/admin/operationLogs/LogFilters.tsx 及 e2e 下 admin-permissions-columns-product-filter.spec.ts、permission-coverage.unit.mts、session/operation-logs.spec.ts。
- 测试命中 AccountImportServiceTest、IdentityAdministrationScenarios、IdentitySessionScenarios。完整相对路径见外置 risk.log。

## 2. 影响面
- system_audit_event 追加 10 个可空列和 4 个组合索引，无回填、触发器或删除。INSTANT 与 INPLACE/LOCK=NONE 均有元数据锁，建索引需扫表。
- 失败登录独立事务只留限长账号、原因与合法 IP。成功随业务提交，初始化先刷新角色，账号导入改记批次。受控代理须覆盖转发头。
- SecurityConfig 对列表、详情、导出 GET 实时检查 SYSTEM_ADMIN，服务复核，其他方法拒绝。没有放宽权限或隔离。

## 3. 可逆与回滚
- 上线前验证可恢复备份，检查长事务、行宽、临时空间。按列后索引两步执行，监控锁等待、写延迟及复制积压。
- DDL 分步提交，遇阻停止发布，核对实际列、索引和 Flyway 历史。禁止降级 COPY 或盲目重放。
- 若授权、写入或性能异常，停止新流量和异步任务，回退前后端匹配版本，保留扩展列、索引及全部日志。验证旧版迁移校验、登录、旧列写入和历史读取后恢复流量。

## 4. 隔离验证实证
- 9461764 基线，python3 scripts/check-migrations.py origin/main 通过 13 版本。verify-gate.sh all --e2e --list 收集 268 + 33 例，根目录注册表自检 18 项通过。
- bash scripts/verify-gate.sh all 单测 455 项中排产修正月份因空审计依赖报错。补测试替身后按方法复验 1/1 通过，按任务限制未重跑整轮。
- 续跑原门禁未执行层。隔离 MySQL 8.4 与 MinIO 下 IT 512 项首次失败 2 项，均为意见箱旧计数断言。前端纯测 125 项、格式和构建通过。
- FeedbackService 在草稿锁内识别图片确认重放。两项 IT 改为逐事件核对，覆盖重复确认、删除回滚与实际删除，分别定向复验 1/1 通过。
- 乱序补迁、旧列写入、业务回滚与登录失败独立提交、账号导入、JSON_TABLE 历史映射、即时撤权、脱敏、批删和正式项目批次审批均通过。
- Chromium 1440×850 两例 LOCAL_ACTOR、一例 SESSION 通过，含横纵滚动、清空日期、CSV、遮罩、登出请求 ID 和三接口 403。页面超限仅模拟提示。
- 另起隔离实例，真实 CSV 0/10000 行各记 1 条，10001 行返回 400 且增量 0。异步成功及无效条件失败各记 1 条，两次下载未重复记生成。
- 证据目录为主仓 .orca-artifacts/2026-12-admin-operation-logs/s5-9461764/。浏览器及探针早于意见箱修复，未跑三浏览器、生产规模锁等待或旧应用整包回退。

- bfe4fdd 复核命中范围未变。首轮 Chrome 等待竞态仅修 E2E，原用例无重试通过，admin 二轮 212 UT、99 IT、80 前端单测与格式构建通过。证据见 05 第 5 节。

## 5. 结论
- 按第 7 节列为常规高危变更，定向复验通过，未执行破坏性操作。后续 PR 需同步首轮失败与复验范围，完整门禁仍待 CI 验证。
