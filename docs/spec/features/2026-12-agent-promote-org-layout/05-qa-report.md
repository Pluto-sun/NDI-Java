# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结 SHA：`4ccef543cee45e3fa4a4ce3184c2d648c23ed41e`）
- **验收结论**：待修复（产品功能 AC-01~07 独立黑盒验证全通，但仓库新增/扩展的 2 项 SESSION E2E 回归用例在 Chrome/Firefox 均失败，存在 2 项 P1 阻断）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-agent-promote-org-layout/03-schema.sql, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/agentPromotionPermissions.ts, AUTH/SEC:frontend/tests/agentPromotionPermissions.test.mjs`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-agent-promote-org-layout/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | `./mvnw -q test` 全通；定点 IT 全通（`AgentPromotionIT` 10/10、`GewuDevicesAndAgentReviewsIT` 18/18、`IdentityAdministrationIT` 13/13、`IdentitySessionIT` 11/11、`ApplicationArchitectureTest` 7/7）；独立 SESSION/CSRF/MySQL 批处理 5/5 PASS（`qa-independent-run.log`） |
| 端到端 E2E（PC） | FAIL | 独立黑盒脚本在真 Chrome 159.0.8154.107 与 Firefox 157.0（1440×1000 & 1440×850）8/8 PASS；但仓库自有 `agent-promote.spec.ts` 与 `role-permissions.spec.ts` 新增用例双浏览器 4/4 FAIL（`session-existing-e2e.log`、`verify-ndi-java/run-WMwCa6cA/`） |
| 视觉还原度 | N/A | 无独立 `ui-preview` 视觉稿；已实拍并人工核验 Chrome/Firefox 弹窗、权限页与组织页 1440×1000/850 截图（`ac02-modal-*.png`、`ac06-shortcut-draft-*.png`、`ac07-org-*.png`、`ac07-lastrow-*.png`），无遮挡截断 |
| 交付合规（offline） | PASS | `frontend` `format:check`/`build`/Node 单测 2/2 全通；`git diff main...HEAD -- src/ frontend/src/` 零公网 CDN 与硬编码调试地址 |

## 2. 逐 AC 独立验收结果
| AC | 独立验收结果 | 核心实测事实 |
| :--- | :---: | :--- |
| AC-01 | PASS | 双操作 Scope（`dev:edit` + `live:create` + 同域 `view`）、非完成/空状态 409、目标省越界 403、在线即时撤权 403、禁用态按钮与提示文案在真 Chrome/Firefox 均通过 |
| AC-02 | PASS | 12 公共字段预填、默认当前月、缺必填/非法枚举/非法月/未知字段/client `cityId` 均 400 且前端阻断提交，Chrome/Firefox 实测通过 |
| AC-03 | PASS | 列表与详情双入口原子转化、源软删（`deleted_at` 置位且 `version_no+1`）、目标完整入库、重复提交 404、真 SESSION/CSRF 校验与成功链接跳转均通过 |
| AC-04 | PASS | 重名唯一键 409 保源、过期版本 409、双请求真实并发竞争仅生成 1 条目标与 1 条审计（`200/404`，`auditCount=1`） |
| AC-05 | PASS | 直查 MySQL `system_audit_event` 确认 `resource_type=AGENTS_DEVELOPMENT`、`event_type=INTELLIGENCE_CAPABILITY_PROMOTED_LIVE`、含 `sourceId`/`targetId` 及 `状态`/`开发进度`/`智能体开发开始时间`（缺失项为 JSON `null`）；`AgentPromotionIT` 独立复核审计异常事务回滚 |
| AC-06 | PASS | 四键草稿增补、保留其他草稿、未选/已全选禁用、刷新丢弃、503 保存失败保留草稿并重试成功、保存后 `local_city` 重登实测转化生效且未越权授予 `dev:create` |
| AC-07 | PASS | 26 条真实组织行在真 Chrome 159 & Firefox 157 × `1440×1000`/`1440×850` 下：`panel` 888px/738px（≥480px）、`table-scroll` 788px/638px（≥320px）、滚至末行配置保存刷新持久化、回首行、`1440×560` 浏览器原生纵向滚动及空/错误态均不坍缩且零报错 |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **DEF-01 [P1] `[前端逻辑缺陷]`**：`frontend/e2e/session/agent-promote.spec.ts` 在真实 Chrome 与 Firefox 均执行失败（2/2 FAIL）。
  - 复现步骤：执行 `NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh agent-promote.spec.ts --project=chrome --project=firefox`。
  - 预期 vs 实际：预期登录进入 `/capability/agents-development` 并完成列表/详情转化；实际第 6 行 `getByLabel('登录名', { exact: true })` 超时失败（登录页实际标签为 `账号`），且第 5 行 `/login?redirect=/capability/agents-development` 登录后不会按 `redirect` 参数跳回目标页（应直接 `page.goto('/capability/agents-development')` 触发登录跳转）。
- **DEF-02 [P1] `[前端逻辑缺陷]`**：`frontend/e2e/session/role-permissions.spec.ts` 新增第 3 条用例在真实 Chrome 与 Firefox 均执行失败（导致既有回归套件变红，2/2 FAIL）。
  - 复现步骤：执行 `NDI_E2E_AUTH_MODE=SESSION NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh role-permissions.spec.ts --project=chrome --project=firefox`。
  - 预期 vs 实际：预期登录后停留在 `/admin/permissions` 并选中 `CITY_REPORTER`；实际第 101 行访问 `/login?redirect=/admin/permissions`，第 105 行 `toHaveURL(/\/admin\/permissions$/)` 误匹配了登录页 URL，登录完成后页面跳转至 `/workbench`，导致第 125 行定位 `CITY_REPORTER` 超时失败（应与同文件前两条用例一致直接 `page.goto('/admin/permissions')`）。

## 4. 未覆盖/跳过项说明与本轮已关闭历史缺陷
- **未覆盖/跳过项**：Edge 浏览器按负责人确认本机未安装跳过；无关历史模块全量 `*IT` 未运行（仅跑受影响 4 个 `*IT` 与全量单测）；高危门禁 `HIGH_RISK=YES` 需由协调者按高危审批流程收口。
- **本轮已关闭历史缺陷**：（无）
