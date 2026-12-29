# 测试验收报告（05-qa-report）

- **测试轮次**：第 3 轮（差量独立黑盒复测与最终判级）
- **分支与冻结 SHA**：`feat/2026-12-account-batch-import` @ `bf15a1310ee13bd5db464944be9ff56698a0404d`（差量基线 `c7790e69..bf15a131` 仅变更 `AccountImportService.java`、`AccountImportServiceTest.java`、`IdentityAdministrationScenarios.java`）
- **验收结论**：**【验收通过】**（P0/P1 已清零；保留 1 项 P2 非阻断安全启发式保守边界记录）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-account-batch-import/03-schema.sql, DDL:src/main/resources/db/migration/V5__account_import.sql, AUTH/SEC:frontend/e2e/admin-permissions-columns-product-filter.spec.ts, AUTH/SEC:frontend/e2e/permission-coverage.unit.mts, AUTH/SEC:frontend/e2e/session/account-import.spec.ts, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/controller/AccountImportController.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/AccountRole.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/AccountImportRequest.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/mapper/AccountImportMapper.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportRules.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/AccountImportService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityAdministrationService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/AccountImportAccess.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportRulesTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/AccountImportServiceTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/home/alex/work/Projects/NDI-Java/.orca-artifacts/2026-12-account-batch-import/qa-artifacts/round3/`（隔离 SESSION 运行 `/home/alex/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-3bgpuB8S`）

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 定向后端单测 `AccountImportServiceTest,AccountImportRulesTest` PASS（`round3/unit-backend.log`）；隔离 SESSION 探针（Doctor PASS，commit `bf15a131`，`round3/probe-round3.log`、`run-3bgpuB8S`）确认标准/换序 6 列下空手机号或错误手机号与关键词同行 4/4 上传 200、行级标错、在线修正转 READY、仅勾选有效行导入成功且新账号可 SESSION 登录；10/10 反向密码列拦截 400 且 DB/日志零明文 |
| 端到端 E2E（PC 1440×850） | PASS | 本轮未改动前端及路由，沿用首轮 `47506403` 同源码实测证据（LOCAL_ACTOR 5/5 `run-qGoYbiXX`、SESSION 1/1 `run-lRG1fBf1`、前端纯测 10/10 与 `format:check` PASS） |
| 视觉还原度 | N/A | PRD 已批准复用既有导入向导与台账规范，跳过 UI 设计阶段 |
| 交付合规（`offline`） | PASS | 沿用首轮零公网 CDN 核验；本轮隔离容器与 13317/19000/18080/18081/15173 端口已清理干净 |

## 2. 业务验收标准（AC-01～AC-10）核验结果
| AC | 结论 | 实测摘要与证据 |
| :--- | :---: | :--- |
| `AC-01` 权限隔离 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`qa-probe.log`），本轮未涉及权限/路由变更 |
| `AC-02` 模板与配置边界 | PASS | 沿用首/二轮模板配置与旧备注/换序证据（`round2/probe-round2.log`）；本轮复测标准及换序 6 列下空/错手机号 + 姓名「密码安全专员」/邮箱 `password.ops@example.com` 均放行上传 200 并行级标错（`round3/probe-round3.log`）；极端单格有值边界记为 P2 |
| `AC-03` 常规导入与部分勾选 | PASS | 沿用首轮多角色/跨市证据（`run-qGoYbiXX`、`run-lRG1fBf1`）；本轮 4 组标准/换序异常同行用例均支持在线修正转 `READY` 及同文件**仅勾选有效行 `[4]`** 确认导入 200（`importedRows=1`，`13900003101` 登录 201，未勾选修正行 `13900003111` 登录 401，`round3/probe-round3.log`） |
| `AC-04` 禁导系统管理员 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`qa-probe.log`），本轮未涉及该逻辑变更 |
| `AC-05` 全国/接口人忽略省市 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`、`qa-probe.log`），本轮未涉及该逻辑变更 |
| `AC-06` 省市 Scope 校验 | PASS | 沿用首轮 `47506403` 证据（`unit-backend.log`、`unit-frontend.log`、`run-qGoYbiXX`），本轮定向单测 `AccountImportRulesTest` PASS（`round3/unit-backend.log`） |
| `AC-07` 判重与在线修正 | PASS | 沿用首轮 `47506403` 证据（`run-qGoYbiXX`），本轮新增核验行级错误修正 `PUT /rows/3` 后状态由 `FAILED` 转为 `READY`（`round3/probe-round3.log`） |
| `AC-08` 密码双输与防泄露 | PASS | 本轮差量实测：9 项必测反向用例（额外列“密码”/“初始密码”/“password”、隐藏 Sheet、非首可见 Sheet、空格/全角/连字符变体表头、6 列替换“密码”头）及附加重复表头替换用例全部 400 `IDENTITY_IMPORT_INVALID`；DB（用户/审计/任务表）与 `run-3bgpuB8S/logs/backend.log` 零明文（`round3/probe-round3.log`）；弹窗双输沿用首轮证据 |
| `AC-09` 并发锁回滚与审计 | PASS | 沿用首轮 `47506403` 证据（`precheck-887ef48/report.md`、`qa-probe.log`），本轮确认后 `account_import_task=0`（`round3/probe-round3.log`） |
| `AC-10` 数科更名 | PASS | 沿用首轮 `47506403` 证据（`qa-probe.log`），本轮 4 组导入均使用角色「数科」成功落库 |

## 3. 非阻断遗留清单（P0/P1 为 0，不阻断合入）
1. **[P2][安全启发式保守边界] 仅姓名或仅邮箱单格有值且含密码关键词（其余 5 列全空）的残缺行触发整表上传拦截**
   - **复现条件**：合法 6 列（标准或换序）工作簿中，第 3 行其余 5 列全空，仅姓名填「密码安全专员」（`onlyDisplayNameKeyword_std` / `onlyDisplayNameKeyword_reordered`）或仅邮箱填 `password.ops@example.com`（`onlyEmailKeyword_std`），第 4 行为有效账号，上传至 `POST /api/v1/admin/users/import/task`。
   - **预期 vs 实际**：若按纯行级容错理想预期，应上传 200 并仅将第 3 行标错、允许勾选第 4 行导入；实际返回 HTTP `400`（`IDENTITY_IMPORT_INVALID`），因 `AccountImportService.isTemplateContent()` 要求 `populated > headerLabels + 1` 以拦截数据区内孤立的“密码/初始密码/Ｐａｓｓ＿Ｗｏｒｄ”子表头。
   - **PRD 依据与判级**：对照 `01-prd.md`（AC-02/AC-08 防密码列与明文落盘、AC-03 部分勾选导入），该场景须 6 列中 5 列全空（缺失全部其余系统必填项）且唯一非空格含密码关键词，现实触发极低且删除残缺空行或补填任意列即可绕过；在安全防线优先于极端单格残缺容错的权衡下判为 **P2（非阻断）**，不构成合入阻断（`round3/probe-round3.log`）。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- 第 2 轮 P1（无密码列工作簿中无效/空手机号 + 姓名或邮箱含密码关键词同行时上传误拒）：已修复并通过本轮标准/换序 6 列共 4 组 SESSION 全链路复测（上传 200、行级标错、在线修正转 READY、仅勾选有效行确认导入及登录核验，`round3/probe-round3.log`）。
