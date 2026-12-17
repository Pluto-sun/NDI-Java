# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（新冻结 SHA：`1b482b3a9ae63b07fc4271afd6ac4a6319e115d4`；首轮业务冻结：`4ccef543cee45e3fa4a4ce3184c2d648c23ed41e`；首轮报告：`eba444b8b8704e55d342a281eb524608755a21f4`）
- **验收结论**：【验收通过】（P0/P1 清零；注：`HIGH_RISK=YES` 仍不能合入，待协调者完成高危闸门收口）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-agent-promote-org-layout/03-schema.sql, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/agentPromotionPermissions.ts, AUTH/SEC:frontend/tests/agentPromotionPermissions.test.mjs`
- **本地证据目录（不入 Git）**：首轮保留 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-agent-promote-org-layout/qa-artifacts/`；二轮新增 `qa-artifacts/round-2/`（`r2-session-e2e.log`、`r2-high-risk.log`）及 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-ybnMolZY/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 二轮 diff 核查确认未改动任何后端/业务源码，沿用首轮证据：`./mvnw -q test` 全通、4 个定点 IT 全通（`AgentPromotionIT` 10/10、`GewuDevicesAndAgentReviewsIT` 18/18、`IdentityAdministrationIT` 13/13、`IdentitySessionIT` 11/11、`ApplicationArchitectureTest` 7/7）及独立 SESSION/CSRF/MySQL 批处理 5/5 PASS（`qa-independent-run.log`） |
| 端到端 E2E（PC） | PASS | **二轮实测**：在隔离 SESSION 环境（Doctor PASS，JAR SHA256 `1137205c...`）使用真实 Chrome（`channel: 'chrome'`）与 Firefox（`1440×850`）完整执行 `agent-promote.spec.ts`（2/2）+ `role-permissions.spec.ts` 全套 3 条用例（6/6），合计 **8/8 PASS（27.9s）**；8 份 `trace.zip` 与 `backend.log` 核验零 `pageError`、零意外控制台报错与异常 4xx/5xx（`round-2/r2-session-e2e.log`、`verify-ndi-java/run-ybnMolZY/`）。**沿用首轮**：独立黑盒脚本双浏览器 8/8 PASS |
| 视觉还原度 | N/A | 无独立 `ui-preview` 视觉稿；二轮未改动 UI 源码，沿用首轮真 Chrome/Firefox 1440×1000/850 实拍核验（`ac02-modal-*.png`、`ac06-shortcut-draft-*.png`、`ac07-org-*.png`、`ac07-lastrow-*.png`），无遮挡截断 |
| 交付合规（offline） | PASS | 二轮 diff 仅涉及 2 个 E2E spec（+7/-5 行）且零外链；沿用首轮 `frontend` `format:check`/`build`/Node 单测 2/2 全通与零公网 CDN 核验（修复交接已复跑 `format:check` 与 `build` 退出 0） |

## 2. 逐 AC 独立验收结果
| AC | 独立验收结果 | 核心实测事实 |
| :--- | :---: | :--- |
| AC-01 | PASS | 沿用首轮：双操作 Scope（`dev:edit` + `live:create` + 同域 `view`）、非完成/空状态 409、目标省越界 403、在线即时撤权 403、禁用态按钮与提示文案在真 Chrome/Firefox 均通过 |
| AC-02 | PASS | 沿用首轮 + 二轮复核：12 公共字段预填、默认当前月、缺必填/非法枚举/非法月/未知字段/client `cityId` 均 400 且前端阻断提交；二轮 `agent-promote.spec.ts` 双浏览器复核预填与未选计收表禁用态通过 |
| AC-03 | PASS | 沿用首轮 + 二轮复核：列表与详情双入口原子转化、源软删（404）、目标入库、真 SESSION/CSRF 校验与成功链接跳转，二轮 `agent-promote.spec.ts` 在真 Chrome/Firefox 2/2 PASS |
| AC-04 | PASS | 沿用首轮：重名唯一键 409 保源、过期版本 409、双请求真实并发竞争仅生成 1 条目标与 1 条审计（`200/404`，`auditCount=1`） |
| AC-05 | PASS | 沿用首轮：直查 MySQL `system_audit_event` 确认 `resource_type=AGENTS_DEVELOPMENT`、`event_type=INTELLIGENCE_CAPABILITY_PROMOTED_LIVE` 及明细字段完整；`AgentPromotionIT` 复核审计异常回滚 |
| AC-06 | PASS | 沿用首轮 + 二轮复核：四键草稿增补、刷新丢弃、503 保存失败保留草稿并重试持久化、在线撤权 403 与恢复默认，二轮 `role-permissions.spec.ts` 全套 3 用例在真 Chrome/Firefox 6/6 PASS |
| AC-07 | PASS | 沿用首轮：26 条真实组织行在真 Chrome 159 & Firefox 157 × `1440×1000`/`1440×850` 下 `panel` 888px/738px、`table-scroll` 788px/638px，滚至末行配置保存持久化、回首行、`1440×560` 原生滚动及空/错误态均正常 |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- （无，P0/P1 已清零）

## 4. 未覆盖/跳过项说明与本轮已关闭历史缺陷
- **未覆盖/跳过项**：Edge 浏览器按既定（本机未安装）跳过；无关历史模块全量 `*IT` 未重跑（仅首轮跑受影响 4 个 `*IT` 与全量单测）；高危门禁 `HIGH_RISK=YES` 仍阻断直接合入，待协调者按高危审批流程收口。
- **本轮已关闭历史缺陷**：
  - **DEF-01 [P1]（已关闭）**：核查 `git diff eba444b8..1b482b3a -- frontend/e2e/session/agent-promote.spec.ts` 确认已改为直接访问 `/capability/agents-development` 触发登录跳转、使用真实标签 `账号`、收紧 `url.pathname` 精确断言且未放宽业务断言；二轮真实 Chrome/Firefox 执行 `NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh agent-promote.spec.ts role-permissions.spec.ts --project=chrome --project=firefox` 实测 2/2 PASS（`verify-ndi-java/run-ybnMolZY/`）。
  - **DEF-02 [P1]（已关闭）**：核查 `git diff eba444b8..1b482b3a -- frontend/e2e/session/role-permissions.spec.ts` 确认第 3 条用例已改为直接访问 `/admin/permissions`、收紧 `url.pathname` 断言并补充 `角色权限配置` region 与 `系统角色（10）` heading 可见断言，前两条既有用例未改动；二轮真实 Chrome/Firefox 完整跑通全部 3 条用例（6/6 PASS），零回归破坏（`verify-ndi-java/run-ybnMolZY/`）。
