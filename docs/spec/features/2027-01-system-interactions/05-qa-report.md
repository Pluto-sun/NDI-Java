# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（Issue #55 系统交互优化冻结验收）
- **验收结论**：**不通过（存在 1 项 P1 阻断回归，打包打回 @dev 修复）**
- **冻结基线**：分支 `feat/2027-01-system-interactions`，验收冻结 SHA `0e53e1a523668f0c8ea2b3e5727870d62dc2fbdb`（负责人已跳过 UI；离线合规通过）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityDirectory.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/ProjectBindingAccountsTest.java`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-system-interactions/qa-artifacts/`

## 1. 分层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与集测（复用 `10d2a56`） | PASS | `10d2a56..0e53e1a5` 零后端改动；复用 Java 单测 427/427、IT 312/312 通过（含 `ProjectBindingAccountsTest`） |
| 前端纯测 / 格式 / 构建（`0e53e1a5`） | PASS | `node --experimental-transform-types --test e2e/*.unit.mts`、`npm run format:check && npm run build` 均通过 |
| 端到端 E2E（`LOCAL_ACTOR` desktop） | FAIL | 9/10 通过、1 失败（排产详情冲突放弃修改未重拉服务端最新备注，P1 阻断），见 `run-N07KvNWB` |
| 端到端 E2E（`SESSION` desktop） | PASS | 17/17 全部通过（切号隔离、撤权 403、失效详情退出、能力/商机/正式项目会话回归），见 `run-tIlGvpzz` |
| 三浏览器桌面矩阵（`NDI_E2E_BROWSER_MATRIX=1`） | PARTIAL | Chrome 5/5、Firefox 5/5 通过；Edge 0/5（宿主机未安装 Microsoft Edge），见 `run-6Ctq2acr` |
| 视觉还原度 | N/A | 负责人已跳过 UI（无 `01b-ui-spec.md`） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | `git diff main...HEAD -- frontend/src/ src/main/` 零公网 CDN、外链脚本与硬编码调试地址 |

## 2. AC-01 ~ AC-06 验收矩阵
| AC | 结论 | 验证说明 |
| :--- | :---: | :--- |
| **AC-01** | PASS | 正式项目/商机列表进出详情及后退保留草稿、筛选、勾选与滚动且 0 新请求；Chrome/Firefox 矩阵通过 |
| **AC-02** | FAIL | 正式项目失败不重查、保存单次刷新、末页删空回退及 `SESSION` 切号/撤权通过；**但排产详情 409 冲突后取消放弃修改未重拉服务端最新备注（P1）**；冷启动直达 `/projects/<id>` 关闭加载待补正式 E2E |
| **AC-03** | PASS | `/admin/feedback` 1440×850 与 1920×1080 双视口省略、聚焦全文、拖宽持久化与恢复默认在 Chrome/Firefox 通过 |
| **AC-04** | PASS | 能力指标管理五项固定顺序、受限子序列及评审直达拦截在 `LOCAL_ACTOR` 与 `SESSION` 均通过 |
| **AC-05** | PARTIAL | Java 单测 8 例、前端单测及正式 E2E（空词预选、手清不回填）通过；零候选提示与迟到响应保护待补正式 E2E |
| **AC-06** | PARTIAL | 静态审计与单测通过（`ConversionFields`/`PlanForm` 零改动，存量标记 `existing`）；存量空值/仅姓名及反例待补正式 E2E |

## 3. 当前未关闭缺陷与待补项清单
- **[P1][前端逻辑缺陷]** 排产详情冲突保存后取消放弃修改未重拉服务端最新备注：`ledger-details-and-anchored-filters.spec.ts:411/448`，编辑 `/scheduling/<id>?mode=edit` 遭遇并发更新触发版本冲突后点「取消」→「放弃修改」，期望展示「其他账号先保存」，实际保留旧缓存「—」；证据 `run-N07KvNWB`。
- **[P2/待补正式E2E]** 建议在正式 `.spec.ts` 补齐冷启动直达 `/projects/<id>` 关闭加载（AC-02）、省分负责人零候选提示与迟到响应保护（AC-05）、编辑存量空值/仅姓名记录及审批人/排产文本反例（AC-06）；QA 临时探针因隔离库默认无现成种子记录已 2 次止损（`run-VoVsODSo`、`run-AP4dFQwp`）。
- **[轻微/文档卫生]** `04-dev-tasks.md` 切片勾选仍为 `[ ]`；未覆盖项：宿主机未装 Edge（`run-6Ctq2acr`）。

## 4. 本轮已关闭历史缺陷
- （无）

## 5. 外置证据路径清单（不入 Git）
- 阶段 1 审计报告：`/Users/alexander/Library/Application Support/orca/chat-scratch/515bc1dca8962adba085c41d9e3118a9/stage1-audit-report.md`
- 阶段 2A 汇报：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-system-interactions/qa-artifacts/stage2a/stage2a-report.md`
- 阶段 2B 汇报：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-system-interactions/qa-artifacts/stage2b/stage2b-report.md`
- `LOCAL_ACTOR` 正式 E2E（9/10，含 P1 失败截图/trace）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-N07KvNWB`
- 边界探针止损记录（2 次）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-VoVsODSo`、`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-AP4dFQwp`
- `SESSION` 隔离栈 E2E（17/17）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-tIlGvpzz`
- 三浏览器桌面矩阵（Chrome 5/5、Firefox 5/5、Edge 0/5）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-6Ctq2acr`
