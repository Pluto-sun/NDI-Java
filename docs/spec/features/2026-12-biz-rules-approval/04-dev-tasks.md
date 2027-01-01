# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-biz-rules-approval/`
- **最高层测试接缝**：以 `POST /api/v1/approvals/unified/{id}/withdraw` 为主，联查 submitted、inbox 与通知计数。其余按台账保存、文件往返、同步后重查验收。
- 按以下四包串行，前端包统一更新静态 E2E、稳定 data-testid 与 scripts/test_registry.py 登记。复用现有交互，跳过独立 UI 设计。

### 串行编码包（执行顺序以此处为准，表中编号保留用于追踪）
1. 审批撤回后端（03–07），含四域事务、统一查询与接口。定向单测通过，集成用例仅编译。
2. 上线字段后端（01–02），含配置、导入导出及转上线。
3. 计收与商机规则后端（08–09），含两项迁移。09 存量清理按第 5 节处理。
4. 全部前端及静态 E2E（01–07、09），08 仅回归展示。统一登记测试。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-01 / listLiveAgents、createLiveAgent、updateLiveAgent、exportLiveAgents、promoteLiveAgent | intelligence_capability；IntelligencePages、PromoteLiveModal + 静态 E2E | IntelligenceKind、Service、Controller、ListSortFields 按类型过滤旧 JSON 和别名，读写、详情、双格式导出及转上线往返 | [ ] |
| `SLICE-02` | 01 | AC-01 / downloadLiveTemplate、saveLiveMapping、correctLiveRow、confirmLiveImport、saveLiveColumns、saveLiveTemplate | list_column_configuration、import_template_configuration；IntelligenceImport、importWizard.ts、管理配置页 + 静态 E2E | 两目录、CapabilityHeaders 与模板示例联查，旧配置与旧文件不阻断。开发中是否计收可空可填，计收月份和 Token 不变 | [ ] |
| `SLICE-03` | 无 | AC-03、AC-04 / withdrawUnifiedApproval | project_approval_request、project_approval_action、formal_pending_reference | 商机域复用 withdraw，核对阶段、转正式项目及两级重大变更，释放转换占位，验证动作与通知 | [~] |
| `SLICE-04` | 03 | AC-03、AC-04 / withdrawUnifiedApproval | revenue_recognition_request、revenue_entry、revenue_notification | 认定和来源变更复用 RevenueService，按引用、明细、申请顺序锁定并核对双版本，原明细不应用提案 | [~] |
| `SLICE-05` | 04 | AC-03、AC-04 / withdrawUnifiedApproval、listFormalApprovals | formal_approval、formal_approval_item、formal_pending_reference、system_audit_event | FormalProjectIT 分组覆盖下述五种模式，审计失败全部回滚 | [~] |
| `SLICE-06` | 05 | AC-03、AC-04 / withdrawUnifiedApproval、getAgentReview | capability_agent_review、capability_review_event、capability_review_notice、system_audit_event；reviewModel、ReviewDetail + 静态 E2E | 撤回与 review、return 共用行锁或状态版本条件，校验原入口、通知文案、不可重提 | [~] |
| `SLICE-07` | 06 | AC-02、AC-03、AC-04 / listUnifiedApprovals、withdrawUnifiedApproval | 四域申请表；unifiedApprovalsApi.ts、ApprovalsPage.tsx + 静态 E2E | 统一查询、鉴权、六来源路由及双入口确认，WorkflowIT 覆盖授权矩阵与并发 | [~] |
| `SLICE-08` | 07 | AC-05 / listFormalProjects、getFormalProject | formal_project；无前端变更 | FormalRevenueSyncCalculator 纯测、同步 IT 与迁移对照，复查完成后批删和合并源限制 | [ ] |
| `SLICE-09` | 08 | AC-06 / createOpportunity、updateOpportunityProfile、previewOpportunityImport、downloadOpportunityTemplate | project_project；shared/projects/industryProduct.ts、筛选、表单及导入修正 + 静态 E2E | IndustryProduct、草稿、旧路由、模板与行校验同步，验证八项、空值、P08 和约束 | [ ] |

## 4. 事务与验收接缝
- 03–07 由业务域开启事务，统一层避免外层事务覆盖原隔离级别。沿用 authenticated、approvals:view 与 CSRF，actor 不从请求体接收。对照 SESSION 验证。
- 发起人取真实 ID，不能比较姓名。商机保留 opportunities:edit，计收保留编辑权与来源范围。AC-02 展示条件不授予写权，撤权后可能提示 403。若要求撤权仍可操作须另行确认。
- 锁内先验归属再验待审，商机现有 pendingRequestAfterProjectLock 先验状态，需保证非本人即使终态仍为 403。计收版本由服务器读取。错误来源不可串域，拒绝冒用商机子类。
- 05 锁 ticket(id,true)，核 applicant_id，按 PENDING + version_no 条件更新一行并递增版本、记时间，不冒充审批人。独立撤回动作，禁止放宽 Decision 或执行 apply。
- CREATE 含匹配自动项目、EDIT、IMPORT 混合新增覆盖、DELETE 勾选批次、MERGE 单源及多源含主项目均按 approval_id 释放全部明细 released_at（pending_key 失效）并清除该单编号占位。保留快照，逐项验证可重新发起及旁单未解锁。
- 06 仅 submitted_by 可将 PENDING_REVIEW 置 WITHDRAWN，递增版本，事件、原通知处理与审计同事务。UnifiedApprovalMapper 扩展 submitted 过滤及 CASE，禁止落入 APPROVED，保持既有 processed 范围。
- 07 四域在列表、合并预览重建时均保留 canWithdraw。submitted 行与详情共用动作，确认防连点，取消无请求。成功重查列表、详情及 refreshNotificationCounts，失败原位提示。
- 每域用独立事务同步起跑，双撤回、撤回对通过或驳回各仅一次提交，败方撤回 409。旧决定入口不得覆盖终态。复查待办消失、通知计数、审计或原域动作仅一次，故障注入验证无半释放。

## 5. 迁移与风险
- 当前最高 V9（另有 Java V7），应用及测试 out-of-order=true。08、09 各新增一个唯一有效且递增的 VYYYYMMDDHHMM__<desc>.sql，禁止改历史。提交前执行 python3 scripts/check-migrations.py origin/main。
- 08 仅对状态不同的存量行更新 revenue_status。SQL 与 Java 同用原值先判负、零，再按 ContractAmounts.hasContract 验 contract_amount 和四分项完整性，四项和非正或不完整保留“已计收（无签约额）”。
- 正数用精确十进制，先乘 0.94 再按万元 HALF_UP 到两位，计收端独立舍入。对照 100 对 93.994、93.995、94.005 及 1.01 对 0.945，验证未提前舍入。completion_rate 生成列及原金额不改。
- 09 置空不可逆，执行前取得负责人明确批准并留可恢复 ID 与原值。暂停相关写入，先仅置空钢铁版，再执行 03 同条 ALTER 替换 CHECK。DDL 隐式提交，失败核对约束后补跑，回退先恢复旧约束再按备份核对恢复。历史月快照不动。
- 迁移专测用 SharedMySqlIT 独立 schema 验空库顺序、存量乱序、重复执行后数据一致及旧值拒写。开发阶段按 AGENTS 第 7 节检查高危路径并记录实证。本设计未执行迁移。
