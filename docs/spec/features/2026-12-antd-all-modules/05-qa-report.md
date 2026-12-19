# 测试验收报告（05-qa-report）

- **测试轮次**：第 3 轮（独立黑盒定点复测，`8a0b8bb6` → `11c4f5d1`）
- **冻结 SHA**：`11c4f5d19d35ed7bb22e3b24eee0cdb0548a9f84`
- **验收结论**：**【验收不通过】**（DEF-04 及 DEF-02 的 3 项子问题已闭环；仍存 1 项 P1 阻断缺陷、共 2 条 E2E 失败）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/administration.spec.ts, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/browser-file-entries.spec.ts, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/gewu-archives.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/insecure-http-auth.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/production.spec.ts, AUTH/SEC:frontend/e2e/session/revenue-cockpit.spec.ts, AUTH/SEC:frontend/e2e/session/revenue.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.css, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/LoginNameDialog.tsx, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/DeviceFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx`
- **三轮证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-all-modules/qa-artifacts/round3/`（首轮与 `round2/` 原证据完整保留）

## 1. Diff 评估与四层验证矩阵
- **三轮 Diff 核验**：仅变更 4 文件（`AccountSettingsPage.tsx` +15 行、`import-projects.spec.ts`、`session/inactivity-administration.spec.ts`、`05-qa-report.md`），零公共组件/全局样式/路由/鉴权底座/后端/SQL/Flyway 改动，按受影响范围定点复测。

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与 8 份定向 `*IT` | PASS（沿用） | 零后端/SQL/Flyway/OpenAPI 改动，沿用首轮通过证据 `qa-artifacts/backend_tests.log` |
| 静态门禁、前端构建与单测 | PASS | AC-01/02/08（最大 `.tsx` 295 行）/09（4 项门禁及 8 份废弃 CSS 均 0 命中）/零公网 CDN 全过；`format:check && build` 与 24/24 前端单测全过；`round3/static_audit.log`、`round3/frontend_build.log`、`round3/frontend_tests.log` |
| `LOCAL_ACTOR` 定点 E2E（Chrome + Firefox） | FAIL | 实跑 `import-projects.spec.ts` 24 用例：**22 通过 / 2 失败 / 0 跳过**（Chrome 11 过/1 败，Firefox 11 过/1 败）；`:220` 与 `:745` 双浏览器全过，失败全在 `:640`（停在 `:714`）；其余 8 规格沿用二轮全过证据（`round2/local_e2e.log`、`verify-ndi-java/run-9WdmfUWW`）；三轮证据：`round3/local_import_projects.log`、`verify-ndi-java/run-xcxexwCT` |
| `SESSION` 定点 E2E（Chrome + Firefox） | PASS | 实跑 `inactivity-administration.spec.ts` + `account.spec.ts` 4 用例：**4 通过 / 0 失败 / 0 跳过**（Chrome 2/2，Firefox 2/2）；其余 5 规格沿用二轮全过证据（`round2/session_e2e.log`、`verify-ndi-java/run-RH3ZFzMJ`）；三轮证据：`round3/session_e2e.log`、`verify-ndi-java/run-SfpFloM0` |
| 三视口视觉巡检（Chrome + Firefox） | PASS | 实跑改动单页 `/account` × `1440×1000`/`1440×850`/`1280×720` × 双浏览器 **6/6 通过**（0 横滚、0 控制台/页面报错、0 异常 4xx/5xx）；其余 18 路由 114 检沿用二轮全过证据（`round2/blackbox_audit.log`、`verify-ndi-java/run-J528rr29`）；三轮证据：`round3/account_viewports.log`、`round3/screenshots/`、`verify-ndi-java/run-nyDz2zBW` |

- **前轮 `LOCAL_ACTOR` 2 项 `skipped` 核实**：均为 `frontend/e2e/import-limits.spec.ts:243`（`月度 Token 拒绝超限源行，分批导入2001行并允许2004条展开记录`，Chrome 与 Firefox 各 1 条），代码显式声明 `test.skip(info.project.name !== 'desktop', '真实入库规模在桌面项目运行一次')`，属矩阵模式下的设计预期条件跳过，非失败或漏测。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **DEF-02 [P1][前端可访问性标签缺失 / E2E 未闭环] `import-projects.spec.ts:640` 在「编辑项目普通信息」弹窗填写备注时超时（Chrome + Firefox 共 2 败，AC-03/07/11）**
  - 复现：项目详情抽屉点击「普通信息维护」→「编辑」打开「编辑项目普通信息」弹窗后，执行 `modal.getByLabel('备注（选填）', { exact: true }).fill('保留备注的验证')`（`frontend/e2e/import-projects.spec.ts:714`）。
  - 根因：二轮卡在 `:685`「编辑」按钮未命中；三轮修通后进入弹窗，`ProjectProfileForm.tsx:184-191` 中 `<Form.Item label="备注（选填）">` 未绑定 `htmlFor`/`id`（`Input.TextArea` 亦无 `aria-label`），导致无障碍树中标签与 `textbox` 未关联，`getByLabel('备注（选填）', { exact: true })` 10s 超时（同用例 `:648` 新建弹窗使用 `getAntdFormItem(..., '备注（选填）').locator('textarea')`）。
  - 建议：在 `ProjectProfileForm.tsx` 为表单项补齐 `htmlFor`/`id`（或 `aria-label="备注（选填）"`）以恢复标准标签语义，或在确认无障碍语义后同步校准 `import-projects.spec.ts:714`。
  - 证据：`verify-ndi-java/run-xcxexwCT/results/import-projects-导入字段与模板统一，项目创建和维护只保留备注-{chrome,firefox}/{test-failed-1.png,error-context.md,trace.zip}`、`round3/local_import_projects.log`。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- **DEF-02(1) [P1]**：已闭环——`import-projects.spec.ts:220` 先取消「无效场景（原值）」后选 `FLEXIBLE_PRODUCTION`，PUT 仅含新场景且两字段清空、行 3 `READY` 可选，Chrome+Firefox 全过。
- **DEF-02(3) [P1]**：已闭环——`import-projects.spec.ts:745` Chrome 北京昌平 / Firefox 上海浦东分省、区县全称 `cityId` 一致且 `finally` 停用释放省份不冲突，Chrome+Firefox 全过。
- **DEF-02(4) [P1]**：已闭环——`session/inactivity-administration.spec.ts:17` 业务账号切入「审计记录」后督办闭环 `region` 可见，Chrome+Firefox 全过。
- **DEF-04 [P1]**：已闭环——`AccountSettingsPage.tsx` 改密表单补充 `Escape` 关闭处理，Firefox 与 Chrome 下 `session/account.spec.ts:91` 弹窗关闭、焦点恢复及后续改密全过。
