# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（独立黑盒复测，`6e8fb002` → `8a0b8bb6`）
- **冻结 SHA**：`8a0b8bb6d0312fdc00e7943d8a2af91af4d9e559`
- **验收结论**：**【验收不通过】**（DEF-01 与 DEF-03 已闭环；仍存 2 项 P1 阻断缺陷、共 8 条 E2E 失败）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/administration.spec.ts, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/browser-file-entries.spec.ts, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/gewu-archives.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/insecure-http-auth.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/production.spec.ts, AUTH/SEC:frontend/e2e/session/revenue-cockpit.spec.ts, AUTH/SEC:frontend/e2e/session/revenue.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.css, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/LoginNameDialog.tsx, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/DeviceFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx`
- **二轮证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-all-modules/qa-artifacts/round2/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与定向 `*IT` | PASS（沿用） | 二轮 diff（32 文件）零后端/SQL/Flyway/OpenAPI 改动，沿用首轮通过证据 `qa-artifacts/backend_tests.log` |
| 静态门禁与前端构建 | PASS | AC-01/02/08/09/10 及零公网 CDN 全过（最大 `.tsx` 295 行，4 项机械门禁与 8 份废弃 CSS 均 0 命中）；`format:check && build` 与 24 项前端单测全过；`round2/static_audit.log`、`round2/frontend_build.log`、`round2/frontend_tests.log` |
| `LOCAL_ACTOR` E2E（Chrome + Firefox） | FAIL | 9 规格共 78 用例：**71 通过 / 5 失败 / 2 跳过**（Chrome 36 过/2 败/1 跳，Firefox 35 过/3 败/1 跳）；`gewu-devices-agent-reviews`、`intelligence-capability`、`pack2-antd-health`、`import-limits`、`import-preview-pagination`、`import-revenue-device-dec07`、`message-center`、`role-permission-local-actor` 双浏览器全过；失败全在 `import-projects`；`round2/local_e2e.log`、`verify-ndi-java/run-9WdmfUWW` |
| `SESSION` E2E（Chrome + Firefox） | FAIL | 7 规格共 20 用例：**17 通过 / 3 失败 / 0 跳过**（Chrome 9 过/1 败，Firefox 8 过/2 败）；`administration`、`approval-self-review`、`import-wizard`、`role-permissions`、`role-permission-messages` 双浏览器全过，`account` 仅 Chrome 过；`round2/session_e2e.log`、`verify-ndi-java/run-RH3ZFzMJ` |
| 视觉巡检与 DEF-03 复核（双浏览器 × 三视口） | PASS | 19 路由（含 `/projects`、`/workbench`）× `1440×1000`/`1440×850`/`1280×720` × Chrome/Firefox 共 114 次检测 0 横滚、品牌红 `#D61F26`、SESSION 0 测试入口、格物单 Empty、0 Antd 警告、0 异常 4xx/5xx；DEF-03 三处均修复；`round2/blackbox_audit.log`、`round2/screenshots/`、`verify-ndi-java/run-J528rr29` |

## 2. DEF-01 / DEF-02 / DEF-03 复核结论
- **DEF-01（闭环）**：`gewu-devices-agent-reviews.spec.ts` 双浏览器 14/14 通过，冷刷新抽屉入视口、嵌套取消、「修改」可点击持久化及单 Empty 均恢复正常。
- **DEF-03（闭环）**：`/admin/permissions`（1280×720 角色编码 `PROVINCE_INTELLIGENT_LEADER` 右余 19-20px 无溢出）、`/admin/accounts`（筛选「角色」单行无折行）、`/projects/new`（1280×720 校验 Alert 底栏完整可操作，双浏览器 `pack2-antd-health:150` 全过）。
- **DEF-02（未完全闭环）**：首轮 56 败收敛至 8 败（含新增 Firefox 改密弹窗 Escape 缺陷 DEF-04），仍阻断合入。

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **DEF-02 [P1][前端逻辑缺陷/E2E 未闭环] `import-projects` 与 `session/inactivity-administration` 仍存 4 处失败（7 败，AC-03/07/11）**
  - (1) `import-projects.spec.ts:220`（Chrome+Firefox，2 败）：预检修正弹窗选「未填写」清空 `应用场景` 后，行 3 仍报「应用场景未识别：无效场景」，致「选择第 3 行」复选框持续 `disabled` 超时（`:345`）。证据：`verify-ndi-java/run-9WdmfUWW/results/import-projects-预检修正使用字典选项并联动省市-{chrome,firefox}/test-failed-1.png`
  - (2) `import-projects.spec.ts:620`（Chrome+Firefox，2 败）：项目详情抽屉「普通信息维护」的「编辑」按钮带图标，`getByRole('button', { name: '编辑', exact: true })` 未匹配超时（`:685`）。证据：`verify-ndi-java/run-9WdmfUWW/results/import-projects-导入字段与模板统一，项目创建和维护只保留备注-{chrome,firefox}/test-failed-1.png`
  - (3) `import-projects.spec.ts:695`（仅 Firefox，1 败）：双浏览器串行复用同库时 Chrome 分配直辖市接口人未清理，Firefox 前置调用 `PUT /api/v1/admin/users/.../reviewer-provinces` 报 `409 IDENTITY_REVIEWER_PROVINCE_CONFLICT`（`:730`）。证据：`verify-ndi-java/run-9WdmfUWW/results/import-projects-直辖市地市须填写实际区县，预检修正可选择区县-firefox/test-failed-1.png`
  - (4) `session/inactivity-administration.spec.ts:17`（Chrome+Firefox，2 败）：业务账号新增进展后，管理员 `/admin/inactivity` 页 `getByRole('region', { name: '督办审计记录', exact: true }).getByText('督办闭环', { exact: true })` 不可见超时（`:156`）。证据：`verify-ndi-java/run-RH3ZFzMJ/results/inactivity-administration--76871-督办层级、重复发送去重，业务账号只读审计并通过进展闭环-{chrome,firefox}/test-failed-1.png`
- **DEF-04 [P1][前端兼容缺陷] Firefox 下 `/account`「修改密码」弹窗聚焦密码框时按 Escape 无法关闭（1 败，AC-04/AC-12）**
  - 复现：SESSION 登录 `/account` → 打开「修改密码」弹窗 → 在「当前密码」输入内容后按 `Escape`（`session/account.spec.ts:89-91`）。
  - 预期：弹窗关闭并恢复焦点至触发按钮（Chrome 通过）。实际：Firefox 下弹窗保持打开（`toHaveCount(0)` 实得 `1`），阻断后续改密校验与撤销会话验证。
  - 证据：`verify-ndi-java/run-RH3ZFzMJ/results/account-正式登录、资料保存、重新加载、退出及修改密码撤销其他设备会话-firefox/test-failed-1.png`

## 4. 本轮已关闭历史缺陷（每条 1 行）
- **DEF-01 [P1]**：已闭环——格物部署详情抽屉嵌套取消并冷刷新后入视口，「修改」可点击持久化，双浏览器 14/14 通过。
- **DEF-03 [P2]**：已闭环——`/admin/permissions` 1280×720 角色编码无溢出、`/admin/accounts`「角色」无折行、`/projects/new` 校验底栏无裁切。
