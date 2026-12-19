# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立黑盒验收）
- **冻结 SHA**：`6e8fb002d6f404d7d5923d7a7dbed5bb9c8aec96`
- **验收结论**：**【验收不通过】**（存在 2 项 P1 阻断缺陷、1 项 P2 视觉瑕疵，待修复后复测）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/account.spec.ts, AUTH/SEC:frontend/e2e/session/administration.spec.ts, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/browser-file-entries.spec.ts, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/gewu-archives.spec.ts, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/insecure-http-auth.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/revenue-cockpit.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permission-messages.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.css, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/LoginNameDialog.tsx, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/auth/account-settings.css, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/DeviceFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-all-modules/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 后端单测与定向 `*IT` | PASS | `./mvnw -q test` 及 8 份定向 `*IT`（`IdentitySessionIT` 等）全过；`qa-artifacts/backend_tests.log` |
| 静态门禁与前端构建 | PASS | AC-01/02/08/09/10 全过（最大 `.tsx` 295 行，4 项机械门禁与 8 份废弃 CSS 均 0 命中，24 项前端单测全过）；`qa-artifacts/static_audit.log` |
| 端到端 E2E（Chrome + Firefox × 三视口） | FAIL | `pack2-antd-health`（1440×1000/1440×850/1280×720 + 4 驾驶舱）、`message-center`、`role-permission-local-actor` 全过；`LOCAL_ACTOR` 9 规格 34 过/40 败/2 跳（`verify-ndi-java/run-k3FJGFMN`）；`SESSION` 6 规格 4 过/16 败（`verify-ndi-java/run-xjGjnltX`） |
| 视觉巡检与离线交付合规 | PASS（含 P2） | 18 路由 × 3 视口 × Chrome/Firefox 零横滚、品牌红 `#D61F26`、SESSION 零测试入口、格物单 Empty、零 Antd 废弃警告、零公网 CDN；`qa-artifacts/blackbox_audit.log` 与 `screenshots/` |

## 2. AC-01～12 实测核对矩阵
| AC | 结果 | 核验摘要 |
| :--- | :---: | :--- |
| AC-01 零后端/零依赖 | PASS | `git diff main..HEAD` 仅前端与规格文档（191 文件），0 后端/SQL/依赖改动 |
| AC-02 过渡兼容与四驾驶舱 | PASS | 保留 `styles.css`、`CockpitBoard.tsx`、`@tanstack/react-table`；4 驾驶舱双浏览器无报错 |
| AC-03 十路导入与三步向导 | PARTIAL | 10 条导入路由渲染 `Steps` 三步与 `Upload.Dragger`；但项目/排产/计收导入 E2E 入口未同步 |
| AC-04 登录/账号/SESSION 安全 | PASS | 登录页双栏 `#D61F26`，SESSION 态 `app-switch-actor-btn` 与 `actor-picker` 均为 0 |
| AC-05 能力指标全模块 | FAIL | 格物单 Empty、评审与万悟正常；格物部署详情嵌套取消刷新后 `格物设备明细`「修改」按钮位于视口外（P1） |
| AC-06 五组审批与消息中心 | PARTIAL | `message-center` 通过；`session/approval-self-review` 与 `role-permission-messages` 双浏览器失败 |
| AC-07 系统管理 9 路由 | PARTIAL | 角色权限保存持久化与快捷勾选草稿通过；`session/administration` 与 `inactivity-administration` 失败 |
| AC-08 巨石与超限拆解 | PASS | 本包修改/新增 `.tsx` 均 ≤300 行（最大 `ReviewList.tsx` 295 行） |
| AC-09 机械门禁与废弃 CSS | PASS | 原生 date/month/file、confirm/alert、裸 fetch、跨 feature 引用、8 份废弃 CSS 均 0 命中 |
| AC-10 构建与零 Antd 警告 | PASS | `format:check && build` 0 报错；双浏览器运行时 0 Antd 6 废弃 Prop 警告 |
| AC-11 E2E 契约同步 | FAIL | 多份受影响 LOCAL_ACTOR 与 SESSION 核心规格未与 Antd 6 DOM/虚拟列表同步（P1） |
| AC-12 双浏览器三视口健康 | PARTIAL | 18 路由三视口均 `scrollWidth <= clientWidth`；存在 1 处抽屉视口外（P1）与 3 处窄屏排版瑕疵（P2） |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **DEF-01 [P1][前端逻辑缺陷] 格物部署详情抽屉在嵌套取消并刷新后「修改」按钮位于视口外不可点击（AC-05/AC-12）**
  - 复现：`/capability/gewu` 点「新增明细」→ 取消「新增设备明细」弹窗 → `reload()` → 点击 `格物设备明细` 首行「修改」。
  - 预期：详情抽屉正常呈现于视口内，表内「修改」可点击。
  - 实际：Chrome 与 Firefox 均报 `element is outside of the viewport` 超时；截图显示面包屑为「格物部署详情」但抽屉未在视口可见，DOM 中仍存在 `dialog "格物部署详情"`。
  - 证据：`verify-ndi-java/run-k3FJGFMN/results/gewu-devices-agent-reviews-格物设备从操作区新增，明细修改、月份筛选和主汇总隔离-{chrome,firefox}/test-failed-1.png`
- **DEF-02 [P1][前端逻辑缺陷] 多份受影响 E2E 规格及 `antd-helpers.ts` 未与 Antd 6 DOM 与虚拟滚动同步（AC-11）**
  - 复现：按 `verify-ndi-java` 在 Chrome 与 Firefox 运行任务指定 9 份 `LOCAL_ACTOR` 规格（40 败）与 6 份 `SESSION` 规格（16 败）。
  - 预期：受影响 LOCAL_ACTOR 与 SESSION 核心 E2E 在 Chrome + Firefox 全部通过。
  - 实际：双浏览器一致失败，集中为 5 类未同步：(1) `import-projects`/`import-preview-pagination`/`session/import-wizard` 仍查旧 `link "项目导入"/"新建项目"`（32 败）；(2) `selectAntdOption` 未兼容 Antd 6 `Select` 虚拟列表，无法选出视野外「本地演示省」致 `session/administration` 与 `session/approval-self-review` 计收超时（4 败）；(3) `session/account` 的 `getByRole('alert')` 同时命中过期提示与密码错误提示、`session/role-permission-messages` 的 `menuitem` 误命中侧栏 21 项、`session/role-permissions` 与 `import-revenue-device-dec07` 仍用带 `*` 的旧 label、`session/inactivity-administration` 依赖缺失的 `role="region"`（10 败）；(4) `gewu-devices-agent-reviews:103` 查旧 `dl.facts`、`intelligence-capability` 中 `agents-live` 的 `getByRole('img')` 撞关闭图标、`agents-development` 查旧 `<option>` 与 `<details>`（6 败）；(5) `session/approval-self-review:14` 在 `/projects/new` 提交时报「项目名称至少需要 2 个字符。」未跳转（2 败）。
  - 证据：`qa-artifacts/local_e2e.log`、`qa-artifacts/session_e2e.log`、`verify-ndi-java/run-k3FJGFMN`、`verify-ndi-java/run-xjGjnltX`
- **DEF-03 [P2][视觉偏移] 局部窄屏与弹窗校验态排版细节瑕疵（AC-12）**
  - 现象：(1) `/admin/permissions` 在 `1280×720` 下 `PROVINCE_INTELLIGENT_LEADER` 右侧轻微溢出角色卡片；(2) `/admin/accounts` 筛选区「角色」标签纵向折行；(3) `/projects/new` 弹窗底部出现校验 Alert 时，底栏操作按钮被底边轻微裁切。
  - 证据：`qa-artifacts/screenshots/admin-permissions-chrome-1280x720.png`、`verify-ndi-java/run-xjGjnltX/results/administration-.../test-failed-1.png`、`.../approval-self-review-.../test-failed-1.png`

## 4. 本轮已关闭历史缺陷（每条 1 行）
- （无）
