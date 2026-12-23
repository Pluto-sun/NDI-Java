# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮
- **冻结提交**：`01a33bf5c06a52e0db42baa5a7250afd8e8d49ed`
- **验收结论**：**【验收不通过】**（存在 2 项 P1 阻断缺陷：DEF-01、DEF-02；6 项 P2 缺陷）
- **高危初筛回执**：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-opportunity-project-split/03-schema.sql, DDL:src/main/resources/db/migration/V86__opportunity_ledger.sql, DDL:src/main/resources/db/migration/V87__formal_projects.sql, DDL:src/main/resources/db/migration/V88__formal_import_preview.sql, DDL:src/main/resources/db/migration/V89__opportunity_conversion.sql, DDL:src/main/resources/db/migration/V90__benchmark_and_digital_mapping.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/project-export-download.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ProjectApprovalPermissions.java, AUTH/SEC:src/main/java/com/pluto/ndi/projects/dto/OpportunityExportFilter.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/AllocationPermissionTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionIT.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-opportunity-project-split/qa-artifacts/`

## 1. 四层验证矩阵

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | **FAIL** | 后端单测 **237/237 PASS**（`backend-unit.log`）；7 个定向 IT **104/107 PASS**（`FormalBatchIT` 8/8、`FormalProjectIT` 6/6、`IdentitySessionIT` 12/12、`ProjectImportWizardIT` 10/10、`AllocationIT` 3/3；`IdentityAdministrationIT` 12/13、`ProjectApprovalIT` 53/55，`backend-it.log`）；AC-01~11 SESSION 黑盒探针 **23/28 PASS**（AC-02/03/04/06/08/09/10/11 通过，含 `AC-09` 独立标杆授权后仅见本省、越权 403、即时撤权同会话立即 403；AC-01/05/07 受 DEF-01/02 影响，`probe-results.json`）。 |
| 端到端 E2E（PC Chrome / Firefox） | **FAIL** | **Chrome**（`e2e-local.log` / `e2e-session.log`）：LOCAL_ACTOR **8/10**、SESSION **2/3**；**Firefox**（`e2e-firefox-local.log` / `e2e-firefox-session.log`，跳过 Edge）：LOCAL_ACTOR **8/10**（`run-ODfXuaHD`）、SESSION **2/3**（`run-tfqy4xdZ`）。双浏览器结果完全一致，无 Firefox 特有回归，失败项均为 DEF-05/06/07。 |
| 视觉还原度（对照 `ui-preview/`） | **PASS（1 项 P2）** | 2 张 2×2 拼图（`montage-01-ledgers.png`、`montage-02-admin-approvals.png`，1440×906）对照 `01b-ui-spec.md` 与 `ui-preview/grid-02/03`：`1440×850` 与 `1280×720` 全 6 路由零横向溢出、菜单归并/黑字详情入口/保存视图居左/来源省分列均达标；发现 1 项 P2 时间戳格式偏移（DEF-08），并视觉实锤 DEF-02 权限缺口。 |
| 交付合规（`DELIVERY_MODE=offline`） | **PASS** | 核查 `git diff main...HEAD` 下 `frontend/src/`、`frontend/index.html`、`src/main/` 变更范围：零公网 CDN/外部字体/远程脚本，零硬编码本地调试地址。 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

| 编号 | 级别 | 归属分类 | 缺陷描述与复现步骤 | 预期 vs 实际 | 证据路径 |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **DEF-01** | **P1** | `[后端缺陷]` | **AC-01 驾驶舱/工作台仍返回已废除阶段**：运行 `ProjectApprovalIT#workbenchUsesCurrentApprovedValuesAndExplicitTerminationFilter` 或请求 `GET /api/v1/projects/workbench/overview`。 | **预期**：仅返回 4 个非终止阶段（`SOLUTION_EXCHANGE`/`BIDDING`/`CONVERTED`/`LEGACY_SIGNED`），移除 `SIGNED` 与 `COLLECTION`。<br>**实际**：返回 6 个阶段（含 `SIGNED`、`COLLECTION`）。 | `ProjectApprovalIT.txt:1144`、`probe-results.json`（`AC-01-WORKBENCH-NO-OLD-STAGES`） |
| **DEF-02** | **P1** | `[后端缺陷]` | **AC-07/AC-05 默认权限缺口导致免审角色无法直通正式项目写操作**：新库执行 V86–V90 后以 `GROUP_REVIEWER` 调 `OVERWRITE`/`PATCH unified-name`，或以 `SYSTEM_ADMIN` 调 `POST /api/v1/formal-projects`；查看 `/admin/permissions`。 | **预期**：`GROUP_REVIEWER` 与 `SYSTEM_ADMIN` 默认具备 `projects:create/edit/import/delete` 免审直通权限。<br>**实际**：`V87__formal_projects.sql:55` 复制 `opportunities:*`，致 `GROUP_REVIEWER` 缺 `projects:edit/delete`、`SYSTEM_ADMIN` 缺 `projects:create/edit/import`，均返回 `403`（UI 亦隐藏新增/置灰编辑）。 | `probe-results.json`（`AC-07-GROUP-REVIEWER-DEFAULT-PERMS`、`AC-05-*`）、`montage-01-ledgers.png`、`montage-02-admin-approvals.png` |
| **DEF-03** | **P2** | `[后端缺陷]` | **存量 IT 未适配 V90 `digital_mappings:delete`**：运行 `./mvnw verify -Dit.test=IdentityAdministrationIT`。 | **预期**：角色默认权限断言适配 V90 赋予 `GROUP_REVIEWER` 的 `digital_mappings:delete`。<br>**实际**：line 241 `[GROUP_REVIEWER] expected: 0L but was: 1L`。 | `IdentityAdministrationIT.txt:241` |
| **DEF-04** | **P2** | `[后端缺陷]` | **存量 IT 未显式传 `stageMode=all`**：运行 `./mvnw verify -Dit.test=ProjectApprovalIT`。 | **预期**：按 AC-01 默认仅返回跟进中阶段，查含终止项需显式传 `stageMode=all`。<br>**实际**：line 1437 `totalElements expected:<2> but was:<1>`。 | `ProjectApprovalIT.txt:1437` |
| **DEF-05** | **P2** | `[前端逻辑缺陷]` | **存量 E2E 仍断言旧首页 `/opportunities`**：在 Chrome/Firefox 运行 `module-navigation.spec.ts`。 | **预期**：按 AC-11 断言默认首页 `/projects`。<br>**实际**：应用正确落于 `/projects`，旧测试断言 `/\/opportunities$/` 超时。 | `e2e-local.log`、`e2e-firefox-local.log`（`run-ODfXuaHD`） |
| **DEF-06** | **P2** | `[前端逻辑缺陷]` | **商机高级筛选点击「重置筛选」后「商机负责人」控件消失**：在 Chrome/Firefox 运行 `project-filters.spec.ts`（展开高级筛选→填负责人→点重置筛选→读输入框）。 | **预期**：重置后可校验「商机负责人」清空且交互契约一致。<br>**实际**：line 116 `getByLabel('商机负责人')` `element(s) not found` 超时（重置时收起或卸载高级区）。 | `e2e-local.log`、`e2e-firefox-local.log`（`run-ODfXuaHD`） |
| **DEF-07** | **P2** | `[前端逻辑缺陷]` | **SESSION 在线撤权报 403 后弹窗关闭超时**：在 Chrome/Firefox 运行 `session/role-permissions.spec.ts`。 | **预期**：撤权报 403 后正常关闭排产弹窗并继续登出重登。<br>**实际**：line 93 `antd-helpers.ts:504` 等待 dialog hidden 超时 10s。 | `e2e-session.log`、`e2e-firefox-session.log`（`run-tfqy4xdZ`） |
| **DEF-08** | **P2** | `[视觉偏移]` | **映射字典「最近更新」列暴露原始 ISO-8601 UTC 字符串**：进入 `/admin/digital-product-mappings` 新增/编辑记录后查看列表「最近更新」列。 | **预期**：按 `ui-preview` 与权限页惯例展示本地格式化时间（如 `YYYY-MM-DD HH:mm`）。<br>**实际**：直接展示 `验收管理员 · 2026-12-23T14:08:20.634152Z`。 | `montage-02-admin-approvals.png`（`05-digital-mappings-1440x850.png`） |

## 3. 本轮已关闭历史缺陷
- （无）

## 4. 可复用脚本与关键证据路径（均位于 `qa-artifacts/`）
- **AC-01~11 自动化黑盒探针**：`ac01_11_probe.mjs`（结果：`probe-results.json`、`probe-run.log`）
- **2×2 视觉审图拼图**：`montage-01-ledgers.png`、`montage-02-admin-approvals.png`（源图：`screenshots/01~07-*.png`）
- **验证日志**：`stage1-summary.md`、`backend-unit.log`、`backend-it.log`、`e2e-local.log`、`e2e-session.log`、`e2e-firefox-local.log`、`e2e-firefox-session.log`
