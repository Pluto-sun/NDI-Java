# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立黑盒验收）
- **分支与冻结 SHA**：`feat/2026-12-account-batch-import` @ `390d56eec3d6234d0103415eff14f8d72b36d10d`
- **验收结论**：**【验收不通过】**（存在 1 项 P1 后端缺陷，未清零）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-account-batch-import/03-schema.sql, DDL:src/main/resources/db/migration/V5__account_import.sql, AUTH/SEC:frontend/e2e/admin-permissions-columns-product-filter.spec.ts, AUTH/SEC:frontend/e2e/permission-coverage.unit.mts, AUTH/SEC:frontend/e2e/session/account-import.spec.ts, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/controller/AccountImportController.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/AccountRole.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/AccountImportRequest.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/mapper/AccountImportMapper.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportRules.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityAdministrationService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/AccountImportAccess.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportRulesTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/home/alex/work/Projects/NDI-Java/.orca-artifacts/2026-12-account-batch-import/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | FAIL | 定向后端单测 PASS（`qa-artifacts/unit-backend.log`）；SESSION 黑盒探针（`qa-artifacts/qa-probe.log`、`verify-ndi-java/run-JWrKJWq1`）发现无密码列工作簿因旧备注/普通数据含关键词被误拒（P1）；其余鉴权、跨市隔离、审计与零明文落库均通过 |
| 端到端 E2E（PC 1440×850） | PASS | Chromium desktop 1440×850：LOCAL_ACTOR 5/5 PASS（`verify-ndi-java/run-qGoYbiXX`），SESSION 1/1 PASS（`verify-ndi-java/run-lRG1fBf1`），前端纯测 10/10 与 format:check PASS（`qa-artifacts/unit-frontend.log`）；Doctor 均 PASS，无报错 |
| 视觉还原度 | N/A | PRD 已批准复用既有导入向导与台账规范，跳过 UI 设计阶段 |
| 交付合规（`offline`） | PASS | 变更前端文件零公网 CDN / 外链引用；隔离容器与端口已清理 |

## 2. 业务验收标准（AC-01～AC-10）核验结果
| AC | 结论 | 实测摘要与证据 |
| :--- | :---: | :--- |
| `AC-01` 权限隔离 | PASS | 非管理员访问 `/admin/accounts/import` 回退、无入口按钮；LOCAL_ACTOR 与 SESSION 直调导入/模板接口均 403（`run-qGoYbiXX`、`qa-probe.log`） |
| `AC-02` 模板与配置边界 | FAIL | 六列显隐锁定、仅 `email` 可设必填、下载无密码列通过（`run-qGoYbiXX`）；但无密码列工作簿含旧/改写备注或普通数据命中“密码”/“password”被误拒（见缺陷 #1，`qa-probe.log`） |
| `AC-03` 常规导入与跨市隔离 | PASS | 多角色、部分勾选及 SESSION 登录通过（`run-qGoYbiXX`、`run-lRG1fBf1`）；新导入乙市 `CITY_REPORTER` 登录后不可见本地演示市商机，查详情与跨市新建均 403（`qa-probe.log`） |
| `AC-04` 禁导系统管理员 | PASS | 预检标 `FAILED`（禁止批量导入系统管理员）且禁选；直调确认接口提交该行返回 400 双阻断（`run-qGoYbiXX`、`qa-probe.log`） |
| `AC-05` 全国/接口人忽略省市 | PASS | 预检触发告警并清空省市；新导入「数科」账号落库 `province_id=NULL, city_id=NULL`（`run-qGoYbiXX`、`qa-probe.log`） |
| `AC-06` 省市 Scope 校验 | PASS | 简称匹配、换省清市、遗留直辖市排除及跨 Scope 阻断经后端/前端纯测与 E2E 覆验通过（`unit-backend.log`、`unit-frontend.log`、`run-qGoYbiXX`） |
| `AC-07` 判重与在线修正 | PASS | 库内/批内重复阻断且不覆盖，在线修正登录名后自动重检通过并导入（`run-qGoYbiXX`、`unit-backend.log`） |
| `AC-08` 密码双输与防泄露 | PASS | 双密文框、取消重开清空、长度与一致校验通过；确认/批次响应及 DB（任务/审计/账号表）均无明文密码（`run-qGoYbiXX`、`qa-probe.log`） |
| `AC-09` 并发锁回滚与审计 | PASS | 预检同 SHA 集测覆盖并发冲突与唯一索引回滚（`precheck-887ef48/report.md`）；本轮确认 2 行后 `account_import_task=0`，`IDENTITY_ACCOUNT_CREATED` 审计 2 条带 `batchId`（`qa-probe.log`） |
| `AC-10` 数科更名 | PASS | `src/main` 与 `frontend/src` 零「数科-交付」残留；批量导入识别「数科」，登录后 `/me` 返回 `DS_TECH` /「数科」（`qa-probe.log`） |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
1. **[P1][后端缺陷] 无密码列工作簿因旧/改写备注行或普通业务数据命中关键词被误拒**
   - **复现步骤**：管理员在 SESSION 模式上传无密码列的合法 6 列 `.xlsx` 到 `POST /api/v1/admin/users/import/task`，分别构造：(a) 第 2 行备注改为 `【填写说明】请勿在此填写密码`（模拟旧模板或配置变更后旧文件）；(b) 第 3 行「姓名」填 `密码安全专员`；(c) 第 3 行「邮箱」填 `password.ops@example.com`。
   - **预期 vs 实际**：对照 `01-prd.md`（AC-02 跳过第 2 行备注行、合法姓名/邮箱）与 `02-openapi.yaml`（“只接受无密码列的 xlsx”），上述无密码列文件应允许上传进入映射与预检；实际三组均在上传阶段返回 HTTP `400`（`IDENTITY_IMPORT_INVALID`，「请删除密码列后重新上传」），根因是 `AccountImportService.inspect()` 扫描全表所有行单元格且仅豁免与当前模板同列完全一致的备注。
   - **证据路径**：`/home/alex/work/Projects/NDI-Java/.orca-artifacts/2026-12-account-batch-import/qa-artifacts/qa-probe.log`（隔离运行 `/home/alex/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-JWrKJWq1`）。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- （无）
