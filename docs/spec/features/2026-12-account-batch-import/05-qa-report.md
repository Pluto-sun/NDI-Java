# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（差量独立黑盒复测）
- **分支与冻结 SHA**：`feat/2026-12-account-batch-import` @ `37e7d8c40d677b0a261ea50646459c4811b71eb3`（差量基线 `47506403..37e7d8c4` 仅变更 `AccountImportService.java` 与 `AccountImportServiceTest.java`）
- **验收结论**：**【验收不通过】**（存在 1 项 P1 后端缺陷未清零）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-account-batch-import/03-schema.sql, DDL:src/main/resources/db/migration/V5__account_import.sql, AUTH/SEC:frontend/e2e/admin-permissions-columns-product-filter.spec.ts, AUTH/SEC:frontend/e2e/permission-coverage.unit.mts, AUTH/SEC:frontend/e2e/session/account-import.spec.ts, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/controller/AccountImportController.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/AccountRole.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/AccountImportRequest.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/mapper/AccountImportMapper.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportRules.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityAdministrationService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/AccountImportAccess.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportRulesTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/home/alex/work/Projects/NDI-Java/.orca-artifacts/2026-12-account-batch-import/qa-artifacts/round2/`（隔离运行 `/home/alex/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-3nnnclvJ`）

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | FAIL | 定向后端单测 `AccountImportServiceTest` + `AccountImportRulesTest` PASS（`round2/unit-backend.log`）；隔离 SESSION 探针（Doctor PASS，`round2/probe-round2.log`、`run-3nnnclvJ`）确认旧/改写备注、6 列换序导入、姓名/邮箱含关键词（合法手机号）及 9/9 反向密码列/隐藏表/变体表头拦截均通过且 DB/日志零明文；但**无效/空手机号与合法关键词同行时整文件被上传误拒**（P1，阻断同文件有效行部分勾选导入） |
| 端到端 E2E（PC 1440×850） | PASS | 本轮未改动前端及路由，沿用首轮 `47506403` 同源码实测证据（LOCAL_ACTOR 5/5 `run-qGoYbiXX`、SESSION 1/1 `run-lRG1fBf1`、前端纯测 10/10 与 `format:check` PASS） |
| 视觉还原度 | N/A | PRD 已批准复用既有导入向导与台账规范，跳过 UI 设计阶段 |
| 交付合规（`offline`） | PASS | 沿用首轮零公网 CDN 核验；本轮隔离容器与 13317/19000/18080/18081/15173 端口已清理干净 |

## 2. 业务验收标准（AC-01～AC-10）核验结果
| AC | 结论 | 实测摘要与证据 |
| :--- | :---: | :--- |
| `AC-01` 权限隔离 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`qa-probe.log`），本轮未涉及权限/路由变更 |
| `AC-02` 模板与配置边界 | FAIL | 本轮差量实测：旧/改写备注含“密码”、6 列换序（含完整确认导入）、合法手机号下姓名「密码安全专员」与邮箱 `password.ops@example.com` 均放行（`round2/probe-round2.log`）；但无密码列工作簿中**无效/空手机号与合法关键词同行时在上传阶段误拒**（见缺陷 #1） |
| `AC-03` 常规导入与部分勾选 | FAIL | 常规多角色与跨市隔离沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`run-lRG1fBf1`、`qa-probe.log`）；本轮 6 列换序确认导入 200 通过，但当文件含“无效/空手机号 + 关键词同行”时整文件上传即 400，**阻断同文件内其他有效行的部分勾选与导入**（见缺陷 #1，`round2/probe-round2.log`） |
| `AC-04` 禁导系统管理员 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`qa-probe.log`），本轮未涉及该逻辑变更 |
| `AC-05` 全国/接口人忽略省市 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`qa-probe.log`），本轮未涉及该逻辑变更 |
| `AC-06` 省市 Scope 校验 | PASS | 沿用首轮 `47506403` 证据（`unit-backend.log`、`unit-frontend.log`、`run-qGoYbiXX`），本轮定向单测 `AccountImportRulesTest` PASS（`round2/unit-backend.log`） |
| `AC-07` 判重与在线修正 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`unit-backend.log`），本轮未涉及判重逻辑变更 |
| `AC-08` 密码双输与防泄露 | PASS | 本轮差量实测：9 组反向安全用例（额外列“密码”/“初始密码”/“password”、隐藏 Sheet、非首可见 Sheet、空格/全角/连字符变体表头、替换列头为“密码”）全部 400 `IDENTITY_IMPORT_INVALID` 拦截；DB（用户表/审计表/任务表）与 `run-3nnnclvJ/logs/backend.log` 明文哨兵与确认密码均为 0（`round2/probe-round2.log`）；弹窗双输沿用首轮证据 |
| `AC-09` 并发锁回滚与审计 | PASS | 沿用首轮 `47506403` 证据（`precheck-887ef48/report.md`、`qa-probe.log`），本轮确认后 `account_import_task=0`（`round2/probe-round2.log`） |
| `AC-10` 数科更名 | PASS | 沿用首轮 `47506403` 证据（`qa-probe.log`），本轮未涉及角色枚举/展示变更 |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
1. **[P1][后端缺陷] 无密码列工作簿中“无效/空手机号 + 姓名或邮箱含密码关键词”同行时整文件被上传误拒，阻断行级标错与同文件有效行部分勾选导入**
   - **复现步骤**：管理员在 SESSION 模式上传无密码列的合法 6 列 `.xlsx` 到 `POST /api/v1/admin/users/import/task`：第 1 行为标准 6 列表头，第 2 行为备注行，第 3 行登录名填无效手机号 `12345`（或空字符串 `""`）、姓名填 `密码安全专员`、角色填 `数科`、邮箱填 `password.ops@example.com`，第 4 行填完全合法的账号 `13900002105`（或 `13900002107`）。
   - **预期 vs 实际**：对照 `01-prd.md`（AC-02 无密码列模板上传及行级手机号校验、AC-03 允许部分勾选合法行导入、支持在线修正错误行），该文件不含任何密码列，应允许上传并在预检阶段仅将第 3 行标错，管理员可在线修正第 3 行或直接勾选第 4 行完成部分导入；实际两组用例均在上传阶段即返回 HTTP `400`（`IDENTITY_IMPORT_INVALID`），整文件被误判为含密码列拒绝，无法进入映射/预检，也无法部分勾选导入第 4 行有效账号。根因：`AccountImportService.isTemplateContent()` 仅在同行 `loginName` 匹配 `1[0-9]{10}` 时才豁免 `displayName`/`email` 单元格的密码关键词检查。
   - **证据路径**：`/home/alex/work/Projects/NDI-Java/.orca-artifacts/2026-12-account-batch-import/qa-artifacts/round2/probe-round2.log`（用例 `invalidPhoneWithKeywordSameRowPlusValidRow` 与 `emptyPhoneWithKeywordSameRowPlusValidRow`，隔离运行 `/home/alex/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-3nnnclvJ`）。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- 首轮 P1（旧/改写备注行含“密码”、6 列换序及合法手机号下姓名/邮箱含“密码”/“password”被误拒）：已修复并通过本轮 SESSION 差量复测（`round2/probe-round2.log`），剩余同行无效/空手机号边界已转为本轮缺陷 #1 跟踪。
