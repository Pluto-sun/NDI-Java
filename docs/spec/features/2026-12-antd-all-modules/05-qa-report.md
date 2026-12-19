# 测试验收报告（05-qa-report）

- **测试轮次**：第 4 轮（独立黑盒定点收口复测，`11c4f5d1` → `4f842342`）
- **冻结 SHA**：`4f8423423603c137f3e357bab89eec773fc1a0aa`
- **验收结论**：**【验收通过】**（P0/P1 阻断缺陷全部清零；DEF-02 最终闭环，双浏览器验收全部通过）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/administration.spec.ts, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/browser-file-entries.spec.ts, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/gewu-archives.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/insecure-http-auth.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/production.spec.ts, AUTH/SEC:frontend/e2e/session/revenue-cockpit.spec.ts, AUTH/SEC:frontend/e2e/session/revenue.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.css, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/LoginNameDialog.tsx, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/DeviceFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx`
- **四轮证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-all-modules/qa-artifacts/round4/`（首轮、`round2/`、`round3/` 原证据完整保留）

## 1. Diff 评估与四层验证矩阵
- **四轮 Diff 核验**：代码改动仅限单页 `frontend/src/features/projects/ProjectProfileForm.tsx`（+4/-2 行，引入 `useId()` 为「备注（选填）」绑定 `htmlFor`/`id`），另仅含三轮报告更新；零公共组件、测试文件、全局样式、路由、鉴权、后端/SQL/Flyway 改动，按风险定点复测。

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与 8 份定向 `*IT` | PASS（沿用首轮） | 零后端/SQL/Flyway/OpenAPI 改动，沿用首轮通过证据 `qa-artifacts/backend_tests.log` |
| 静态门禁、前端构建与单测 | PASS（本轮实跑） | AC-01/02/08（最大 `.tsx` 295 行，0 超 300/350）/09（4 项门禁及 8 份废弃 CSS 均 0 命中）/零公网 CDN 全过；`format:check && build` 与 24/24 前端单测全过；`round4/static_audit.log`、`round4/frontend_build.log`、`round4/frontend_tests.log` |
| `LOCAL_ACTOR` E2E（Chrome + Firefox） | PASS（本轮实跑 + 沿用二轮） | **本轮实跑**原 `import-projects.spec.ts` 24 用例：**24 通过 / 0 失败 / 0 跳过**（Chrome 12/12，Firefox 12/12）；`:640` 及 `:714` `modal.getByLabel('备注（选填）', { exact: true })` 双浏览器填写保存回显全过（`round4/local_import_projects.log`、`verify-ndi-java/run-5O030BK5`）。其余 8 规格**沿用二轮**全过证据（`round2/local_e2e.log`、`verify-ndi-java/run-9WdmfUWW`；`import-limits.spec.ts:243` 矩阵下 2 条 `skipped` 为代码显式声明的设计预期条件跳过） |
| `SESSION` E2E（Chrome + Firefox） | PASS（沿用二/三轮） | 无登录/会话/鉴权改动；`inactivity-administration.spec.ts` + `account.spec.ts` 4/4 **沿用三轮**证据（`round3/session_e2e.log`、`verify-ndi-java/run-SfpFloM0`）；其余 5 规格**沿用二轮**证据（`round2/session_e2e.log`、`verify-ndi-java/run-RH3ZFzMJ`） |
| 三视口视觉巡检（Chrome + Firefox） | PASS（沿用二/三轮） | 无布局/样式改动；`/account` × 3 视口 × 双浏览器 6/6 **沿用三轮**证据（`round3/account_viewports.log`、`verify-ndi-java/run-nyDz2zBW`）；其余 18 路由 × 3 视口 × 双浏览器 114 检**沿用二轮**证据（`round2/blackbox_audit.log`、`verify-ndi-java/run-J528rr29`） |

## 2. 当前未关闭缺陷清单
- 无（P0 = 0，P1 = 0，P2 = 0）。

## 3. 本轮及历史已关闭缺陷汇总（每条 1 行）
- **DEF-02（第 4 轮最终闭环）[P1]**：已闭环——`ProjectProfileForm.tsx` 通过 `useId()` 绑定「备注（选填）」`htmlFor`/`id`，隔离新库实跑原 `import-projects.spec.ts` 24/24（含 `:640`/`:714` 精确标签填写保存回显）Chrome + Firefox 全过。
- **DEF-01 / DEF-02(1,3,4) / DEF-03 / DEF-04**：均已于二、三轮复测闭环（格物详情抽屉编辑、预检字典联动、直辖市区县分省隔离、审计记录督办闭环、三视口布局及 Firefox 改密弹窗 `Escape` 关闭，沿用 `round2/`、`round3/` 证据）。
