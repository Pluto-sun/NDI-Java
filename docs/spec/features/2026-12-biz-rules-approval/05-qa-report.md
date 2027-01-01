# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（Issue #48 独立 QA 黑盒验收）
- **分支与冻结 SHA**：`feat/2026-12-biz-rules-approval` | 提测 HEAD `9e150aba1242074f904a98ef31c42bb8dbac8429`（业务代码 `99a71ca`，`99a71ca..9e150ab` 仅 3 个测试文件修正）
- **验收结论**：**【验收通过】**（无 P0/P1 阻断缺陷；3 项 P2 均为测试覆盖缺口提示）
- **高危初筛回执**（`bash scripts/check-high-risk.sh main` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-biz-rules-approval/03-schema.sql, DDL:src/main/resources/db/migration/V202701011019__formal_revenue_status.sql, DDL:src/main/resources/db/migration/V202701011020__retire_steel_industry_product.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/session/capability.spec.ts, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSorting.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/LiveAgentFields.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-biz-rules-approval/qa-artifacts/`（含 E2E 日志）与 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/`（`run-BYQXOoDr`、`run-huqkn9rS`、`run-oQoArkYv`；JAR SHA256 `0ea0bf8a7ad0d92584e6768eafc94f205f4605c293ce0713768d2032d6fb5ebc`）

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 核验 `V202701011019` / `V202701011020` SQL、四域撤回事务锁与 `IntelligenceImport.restoreTask`；隔离库实测 12/12 正式 E2E 全通 |
| 端到端 E2E（PC 1440×850） | PASS | Chromium desktop：`LOCAL_ACTOR` 8/8（`run-BYQXOoDr`）+ 2/2（`run-oQoArkYv`）、`SESSION` 2/2（`run-huqkn9rS`），零控制台报错、无异常 4xx/5xx |
| 视觉还原度 | N/A | 本期跳过独立 UI 设计（复用既有表单/抽屉/弹窗组件） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 核查 `frontend/src/` 与 `frontend/index.html` 增量 diff 零公网 CDN 资源（`CDN_CLEAN`）；隔离容器与五端口均已干净清理 |

## 2. AC-01 ~ AC-06 逐条验收结论
| AC | 结论 | 核心验证结果与证据 |
| :--- | :---: | :--- |
| `AC-01` | PASS | `AGENTS_LIVE` 新增/编辑/详情/导出/列与导入模板配置及 `SESSION` 转上线弹窗均已移除「是否计收」「是否在计收表中出现」及别名；`AGENTS_DEVELOPMENT` 保留「是否计收」。证据：`run-BYQXOoDr`、`run-huqkn9rS`、`qa-artifacts/e2e-local-actor.log`、`qa-artifacts/e2e-session.log` |
| `AC-02` | PASS | `/approvals`「我发起的」列表与详情抽屉对本人 `PENDING` 申请展示撤回入口，二次确认后状态置为「已撤销」且刷新顶栏计数。证据：`run-BYQXOoDr`（`workflow.spec.ts`、`formal.spec.ts`、`revenue.spec.ts`、`capability.spec.ts`） |
| `AC-03` | PASS | 四类审批（商机、计收认定、正式项目、智能体评审）统一撤回全部实测通过；正式项目撤回释放编号锁可重提，计收撤回保留未认定明细，智能体评审撤回后不可重提。证据：`run-BYQXOoDr` |
| `AC-04` | PASS | 隔离 E2E 验证并发/已处理冲突 `409`；结合四域服务源码与 Dev 预检 `WorkflowIT.UnifiedInbox`（26/26），非发起人 `403` 与终态/并发 `409` 拦截一致，无脏状态。证据：`run-BYQXOoDr`、`precheck-99a71cad/report.md` |
| `AC-05` | PASS | `formal.spec.ts` 实测 94% 门槛（`563949` 部分计收、`563950` 计收完成，完成率均为 `94.0%`）；核查 `V202701011019__formal_revenue_status.sql` 使用 DECIMAL `ROUND(..., 2)`（HALF_UP）且仅更新差异行，幂等安全。证据：`run-BYQXOoDr` |
| `AC-06` | PASS | `opportunities.spec.ts` 实测新建下拉仅含 8 项且无「钢铁版」、导入提交「钢铁版」报行错可修正、`P08 钢铁` 保留；核查 `V202701011020__retire_steel_industry_product.sql` 先置空再更新 `ck_opportunity_product`。证据：`run-oQoArkYv`、`qa-artifacts/e2e-opportunities.log` |

## 3. Dev 提示三处缺口专项评估
1. **旧暂存恢复（`AGENTS_LIVE` `restoreTask` 缺专项 IT）**：轻量探针脚本因 `PUT /imports/task` 构造连续 2 次失败已按止损规则终止（留证 `qa-artifacts/blackbox-probe.log`、`run-Ev8F6G5C`、`run-5GsuYiM1`）。定向审查 `IntelligenceImport.restoreTask` 与 `TabularImportEngine.restored/current/require/batchTask`，确认升级前 `inspection.fields`、`sheets`、`fieldMapping` 及 `PREVIEWED` 行 `cells` 均会剔除退役字段并重跑 `validateRows`（保留 `revisionNo`），无功能缺陷，定级 **P2**。
2. **四域并发通过与撤回互斥未逐域覆盖**：审查四域源码——`ProjectApprovalService.lockApproval`、`FormalService.approvals.ticket(id, true)`、`AgentReviewService.store.find(id, true)`、`RevenueService.sync.lockReferences + findUnscoped/request(..., true)` 均与通过路径共用悲观行锁与状态/版本校验，互斥完整无功能缺陷，定级 **P2**。
3. **商机撤回未专项注入审计失败回滚**：审查 `ProjectApprovalService.withdrawWorkflow`（`@Transactional(READ_COMMITTED)`），商机域撤回不写 `system_audit_event`，而是在单事务内顺序执行 `releaseConversion`、`request.finish`、`actionRepository.save` 与 `notificationService.finished`，任意运行期异常均整事务回滚，无半释放缺陷，定级 **P2**。

## 4. 当前未关闭缺陷清单（P0/P1 阻断合入）
- 无 P0/P1 缺陷。
- **P2（测试覆盖缺口，不阻断合入）**：`[后端缺陷/测试缺口]` 建议后续补齐 `AGENTS_LIVE` 升级前暂存任务 `restoreTask` 专项 IT、四域“撤回 vs 通过”逐域并发 IT 及商机撤回动作落库异常回滚单测。

## 5. 本轮已关闭历史缺陷（每条 1 行）
- （无）
