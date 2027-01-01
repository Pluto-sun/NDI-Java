# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-admin-operation-logs/`
- **最高层测试接缝（理想 1 个）**：`PC /admin/operation-logs（业务动作 → 检索 → 详情 → 导出）`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| S1 后端存储与采集 | 无 | AC-04/05/06 · getOperationLog | system_audit_event、shared/audit、identity | 空库及旧库乱序、登录回滚、批次作用域隔离 | [ ] |
| S2 后端读链路 | S1 | AC-01/02/03/06/07 · listOperationLogs、getOperationLog、exportOperationLogs | administration、SecurityConfig、identity_user_account | 授权、历史兼容、日期边界、导出自审计 | [ ] |
| S3 后端业务接入 | S2 | AC-04/05/06 · listOperationLogs、getOperationLog | 下表各域及共享导入导出、审批、删除 | 同一业务命令前后按事件增量断言，核对关联编号 | [ ] |
| S4 前端与静态 E2E | S3 | AC-01～07 · listOperationLogs、getOperationLog、exportOperationLogs | frontend/src/app、shared/auth/permissions.ts、features/admin、frontend/e2e | 路由守卫、URL 往返、下载、矮屏及 SESSION 场景编写登记 | [ ] |
| S5 集中收尾 | S4 | AC-01～07 · 三接口 | scripts/test_registry.py、06-high-risk-confirm.md | 一次统一门禁，冻结提交交 QA | [ ] |

## 4. 后端测试接缝与边界

- S1 按 03-schema.sql 分阶段演练，保留旧写法兼容性。AuditWriter.record 保持 MANDATORY，成功随业务提交，回滚零条。独立 Spring Bean 的 REQUIRES_NEW 接住 IdentitySessionService 认证失败，外层照常抛原异常，不经自调用。
- 失败分支只取限长尝试账号、合法 IP 和枚举原因，除必要事件分类与时间主键外不补请求 ID、用户关联、快照或异常文本。成功与登出沿用原埋点。普通事件取 RequestCorrelationFilter 和操作时快照，无请求允许空。
- 部署模板由 Nginx 覆盖转发头，仅信任受控代理。XFF 只验首段，再验 X-Real-IP、remoteAddr，限长纯 IPv4/IPv6 字面量，禁止 DNS，非法全空。覆盖伪造、多跳、超长及后台任务。
- 参数白名单后递归遍历对象、数组、嵌套 JSON，键名忽略大小写与分隔符，剔除密码/哈希、Cookie、会话、CSRF、令牌、密钥和签名链接，文本值也检查。先脱敏再按码点截断，限制深度、样本数和总字节，保持 JSON 有效。历史详情与 CSV 再防泄漏，测试直接查库。
- S2 三个 GET 在宽泛匹配前显式鉴权，服务复核实时 SYSTEM_ADMIN，其他方法拒绝，旧会话撤权也拒绝。Mapper 参数化，统一列表、计数、详情、导出映射。旧 resource_type + event_type 优先特例再通用，未知 OTHER，结果缺失默认 SUCCESS（明确失败码映射 FAILURE），摘要回退事件码，目标回退资源 ID。
- 快照优先，缺失 LEFT JOIN identity_user_account.display_name/login_name，角色缺失留空，系统及失效账号不丢行。纯测映射、北京时间跨日、同时间稳定翻页、模糊通配符转义，隔离 IT 比对新旧混合筛选和清空日期。
- CSV 使用同一查询取至多 10001 行，验证 0/10000/10001、防公式注入和引号换行。先生成文件再在可写事务记一条数量摘要，提交后返回，超限不出文件也不记成功。禁套用二次审计包装。

## 5. S3 入口盘点与计数归属

- 逐项对照 Mapping、异步 worker、直接 INSERT 与已有 audit.record。按业务命令归属，别名和统一转发共用底层埋点，排除普通读、驾驶舱、预览、轮询。单独提交的任务修正、取消等持久化动作与正式确认分开验证。
- 批次最外层在事务内聚合，显式传递上下文至子服务，复用批次/票据或生成命令 UUID，记录实际影响数和有限编号样本。嵌套行、联动重算及隐式父项变化归并，保留独立单笔事件。重放无变化不重记，回滚不得残留成功。异步按任务终态原子转换防重。
- 每组跑单笔、N 行、跨域联动、失败回滚及重试适用场景，按业务关联核对全表增量，禁止只按主事件码计数。更新依赖旧逐行事件的测试，保留独立业务历史表。

| 入口 | 复用、补齐与防重检查 |
| --- | --- |
| 身份与配置 | IdentityAdministration/Profile、角色权限、审批策略、提醒人、复核人移交、列与模板配置含重置复用原点。AccountImportService 移出逐人 CREATE，确认一次，密码及原行不得透传。 |
| 商机 | ProjectController 及资料、人员、进展、阶段、重大变更、草稿、附件、转签与删除分支补齐，projects/opportunities 双路径共用服务。ConversionLedger 及正式项目联动纳入同次摘要，不能只依赖 project_change_event。 |
| 正式项目 | FormalService、FormalBatch、FormalDeletion、Merge/History、Governance、RevenueBackfill 覆盖新增编辑、改号、批次提交/生效、合并撤销、治理。隔离行级 apply、SUBMIT 与 APPLY 同命令重复。 |
| 排产与计收 | ProductionPlan、RevenueService/Source/Organization 检查增改删、认定与来源变更。FormalRevenueSyncService 自动建项、双边重算和软删归入发起批次。 |
| 标杆及数字化映射 | BenchmarkService、FormalBenchmarkService 保留 BENCHMARK 与 detail.after，回归 BenchmarkMapper 历史读取。DigitalMappingService 核对增改、启停、删除。 |
| 能力 | GewuDevice/Ledger、Archive 涵盖明细增改删、父项建档/清空、照片材料、归档上传下载删。IntelligenceService、LiveAgent、AgentReview 覆盖万悟、开发中与上线、转上线、月 Token 业务量及截图、评审草稿。 |
| 导入 | TabularImportEngine 统一确认与域回调只选一处，逐一覆盖排产、计收、设备、万悟、两类智能体、月 Token、评审。另查商机确认/恢复、正式项目、HistoricalSnapshotImport 强覆盖、账号独立路径。 |
| 删除 | RecordDeletionController 与 RegisterDeletionController 共用勾选批次，检查 ProjectRecordDeletionService 等行删除。正式 batch-delete、正式及计收 delete-filtered 复用外层，票据预检零条。 |
| 审批与消息 | UnifiedApprovalController 与各域直达共用商机、正式项目含批次/合并、计收含来源、智能体评审决定及撤回服务。送审与后续决定各一次，免审只一次。统一及域内消息已读仅状态变化记。 |
| 数据导出 | FilteredCsvExport 与 FormalService 已有记录，逐查八张同步台账两种格式。商机 ProjectExportService/Worker 以任务 ID 关联发起人，完成/失败一次，轮询及重复下载不重复算生成。核查各导入失败行数据下载与商机 failed-rows/export，空模板不计。 |
| 管理及其他 | FeedbackService 补提交与图片写入，复用处理删除。BackupTaskService 保留不同阶段及下载意图。ProjectInactivityMapper 直写改走统一规则并回归提醒历史，RestoreTargetMapper 在恢复目标库复用安全摘要，避免误写当前库。 |

## 6. S4–S5 移交

- Gate 1 已定稿，跳过独立 UI。接入 adminRoutes、ModuleNavigation、pageTitle、LOCKED_ADMIN_PAGES，复用 PRD A 公共壳与封装客户端。URL 区分默认与 allTime，查询重置页码，导出取已应用条件，详情只读，禁止轮询、切窗刷新和额外刷新按钮。
- 静态编写 operation-logs-* 锚点与 Playwright 用例，覆盖普通账号隐藏/深链回退、管理员组合筛选和浏览器返回、CSV、抽屉遮罩关闭及 1440×850 末行分页与横滚。SESSION 验证真实登录失败、登出和非管理员三接口 403。新增纯测、域内 @Nested IT 和旅程同步登记。
- 串行完成后统一执行 python3 scripts/check-migrations.py origin/main、bash scripts/check-high-risk.sh main、bash scripts/verify-gate.sh all --e2e --list，核对范围后一次 bash scripts/verify-gate.sh all --e2e（含格式、构建、隔离 IT 与两种认证），失败定向修复复验。
- 按 AGENTS.md §7 从模板填写 06-high-risk-confirm.md（≤50 行），列实际命中、影响、回退和隔离证据，PR 同步结论。检查文档预算，冻结干净 SHA 后交 QA 做三浏览器桌面终验，证据仅放主仓 .orca-artifacts/2026-12-admin-operation-logs/。
