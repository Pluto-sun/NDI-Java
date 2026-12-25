# 测试验收报告（05-qa-report）

- **需求代号**：`2026-12-unified-contract-no-merge`
- **测试轮次**：第 1 轮（第 1 阶段单测/定向 IT/Chromium + 第 2 阶段 Firefox/SESSION/拼图审图）
- **冻结测试 SHA**：`a3e65417aaef4b6cd82c1ab8187c82a5a4cc5284`
- **验收结论**：**【验收通过】**（P0=0，P1=0，P2=1 存量用例定位器问题；含高危 DDL/鉴权路径，须附高危审批与安全复核）
- **高危初筛回执**：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-unified-contract-no-merge/03-schema.sql, DDL:src/main/resources/db/migration/V97__unified_contract_reference.sql, DDL:src/main/resources/db/migration/V98__formal_batch_merge.sql, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ApprovalPolicyService.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-unified-contract-no-merge/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 后端全量单测 87 类 441/441 PASS；7 个定向 IT 类（`FormalProjectIT`/`FormalBatchIT`/`FormalMigrationIT`/`RevenueIT`/`RevenueBusinessKeyIT`/`UnifiedWorkflowIT`/`ProjectImportIT`）133/133 PASS；前端 `format:check`+`build`+单测 7/7 PASS；全库零 `CREATE TRIGGER`（`qa-artifacts/stage1-summary.md`） |
| 端到端 E2E（PC 桌面 1440×850） | PASS* | **Chromium**：25/25 PASS（`run-Y9so0A4T` 24/24 + `run-eMWuADAr` 1/1）；**Firefox**：21/21 PASS（`run-nVv3JGcC`）；**SESSION**：6/7 PASS（`run-q9UqeB07`，含 `approval-self-review` 2/2、`session/revenue` 1/1、`logout-resume` 3/4；1 条存量 P2 定位器严格模式失败）；**Edge**：本机未安装已跳过。`MonthPicker` 回车防误提交回归（`revenue.spec.ts:381`）双浏览器 PASS |
| 视觉还原度（拼图审图） | PASS | 本期已拍板跳过 UI 阶段（无 `01b-ui-spec.md`/`ui-preview/`）。已将 9 张 1440×850 截图拼为 3 张拼图（`qa-artifacts/visual-collages/collage-1..3.png`）对照 `01-prd.md` 与 NDI-Java 视觉规范一次性核查：统一合同编号列、兜底标签、批量撤销弹窗、异常治理页、导入模板规则提示及矮屏列表/分页均清晰无溢出 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 扫描 `frontend/index.html` 与 `frontend/src/` 确认零公网 CDN、零硬编码调试地址；隔离验证全程使用 tmpfs MySQL/MinIO 并已彻底清理容器与端口 |

## 2. 业务验收标准（AC-01 ～ AC-07）覆盖矩阵
| AC | 验收内容摘要 | 验证结果 | 核心证据（IT + 双浏览器 E2E） |
| :---: | :--- | :---: | :--- |
| AC-01 | 三化计收统一合同号优先、业务号兜底自动建项打标 | PASS | `FormalBatchIT`、`RevenueIT`、`RevenueBusinessKeyIT`；Chromium & Firefox `revenue.spec.ts` |
| AC-02 | `/projects` 统一合同编号列+兜底标签/筛选；导入兜底回填打标 | PASS | `ProjectImportIT`、`FormalProjectIT`；Chromium & Firefox `formal-unified-number`/`formal-project-single`/`formal-project-batch` |
| AC-03 | 兜底补录/管理员更正改号同事务写别名+重算；非兜底禁普通改号 | PASS | `FormalProjectIT.NumberChange`、`FormalProjectIT#approvalLocksAndScope`；Chromium & Firefox `formal-unified-number`/`formal-project-single` |
| AC-04 | 改号冲突结构化返回（权限内预填合并/超范围脱敏）；四入口别名防复用 | PASS | `FormalProjectIT.NumberChange#conflictsOnlyExposeVisibleTargets`、`UnifiedWorkflowIT`；Chromium & Firefox `formal-unified-number` |
| AC-05 | 多项目批量合并（1..20 源→1 主）单批审批、传递别名路由与计收重算 | PASS | `FormalProjectIT#twentySourcesShareOneTicketAndOneReversibleSnapshot`、`UnifiedWorkflowIT`；Chromium & Firefox `formal-merge-governance`/`formal-unified-number` |
| AC-06 | 批次合并原子整批撤销、传递别名原属恢复、链式逆序与人工编辑阻断 | PASS | `FormalProjectIT#reverseChain`、`restoresPermanentAndIndirectAliasesAndOpportunityOrigins`、`concurrentRollbackOnlySucceedsOnce`；双浏览器 `formal-merge-governance` |
| AC-07 | 首尾空白归一化、异常治理覆盖全三化、导入模板文案同步、零触发器 | PASS | `FormalMigrationIT`、`FormalProjectIT`、`ProjectImportIT`；Chromium & Firefox `import-templates`/`formal-merge-governance`；`rg CREATE TRIGGER` 0 命中 |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **P0 / P1**：无（0 个）。
- **P2-01 `[前端逻辑缺陷]`（存量用例定位器未限定作用域，非本期引入）**：
  - **位置**：`frontend/e2e/session/logout-resume.spec.ts:119`（`同账号恢复已保存详情时，403和404均实际校验并返回首页`）
  - **复现步骤**：执行 `NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh logout-resume.spec.ts --project=desktop`
  - **预期 vs 实际**：预期断言返回首页 `/projects` 成功；实际业务跳转与 403/404 校验已通过（`toHaveURL(/\/projects$/)` 与 `reads === 1` 均通过），但第 119 行 `page.getByRole('heading', { name: '项目列表', exact: true })` 触发 Playwright 严格模式冲突，同时匹配 `app-header` 的 `<h1>项目列表</h1>` 与 `formal-projects-page` 的 `<h4>项目列表</h4>`。
  - **证据**：`qa-artifacts/stage2-firefox-session/session-run.log` 及 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-q9UqeB07/results/`（含截图与 `trace.zip`）。

## 4. 本轮已关闭历史缺陷
- 无

## 5. 外部证据路径索引
- 第 1 阶段汇总：`qa-artifacts/stage1-summary.md`（Chromium 截图与日志：`qa-artifacts/stage1-chromium/`）
- 第 2 阶段日志：`qa-artifacts/stage2-firefox-session/firefox-run.log`、`session-run.log`
- Playwright 原始证据：`verify-ndi-java/run-Y9so0A4T`、`run-eMWuADAr`、`run-nVv3JGcC`、`run-q9UqeB07`
- 视觉拼图：`qa-artifacts/visual-collages/collage-1.png`、`collage-2.png`、`collage-3.png`
