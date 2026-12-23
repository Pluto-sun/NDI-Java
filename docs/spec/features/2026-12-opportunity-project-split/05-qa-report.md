# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（独立复测）
- **冻结提交**：`342d1d009ea1359a6dd7218b2886b4c576498280`（较首轮 `01a33bf` 增量修复 10 个代码/测试文件）
- **验收结论**：**【验收通过】**（P0/P1 清零，首轮 8 项缺陷 DEF-01~08 全部关闭，无新增阻断缺陷）
- **高危初筛回执**：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-opportunity-project-split/03-schema.sql, DDL:src/main/resources/db/migration/V86__opportunity_ledger.sql, DDL:src/main/resources/db/migration/V87__formal_projects.sql, DDL:src/main/resources/db/migration/V88__formal_import_preview.sql, DDL:src/main/resources/db/migration/V89__opportunity_conversion.sql, DDL:src/main/resources/db/migration/V90__benchmark_and_digital_mapping.sql, DDL:src/main/resources/db/migration/V91__formal_project_role_permissions.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/role-permission-local-actor.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/project-export-download.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/role-permissions.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ProjectApprovalPermissions.java, AUTH/SEC:src/main/java/com/pluto/ndi/projects/dto/OpportunityExportFilter.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/main/resources/db/migration/V91__formal_project_role_permissions.sql, AUTH/SEC:src/test/java/com/pluto/ndi/identity/AllocationPermissionTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/FormalPermissionMigrationIT.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationIT.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionIT.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-opportunity-project-split/qa-artifacts/`

## 1. 四层验证矩阵

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | **PASS** | 后端单测 **331/331 PASS**（`backend-unit-r2.log`）；6 个定向 IT **97/97 PASS**（`FormalPermissionMigrationIT` 2/2、`FormalBatchIT` 9/9、`FormalProjectIT` 6/6、`IdentityAdministrationIT` 13/13、`IdentitySessionIT` 12/12、`ProjectApprovalIT` 55/55，`backend-it-r2.log`）；隔离 SESSION 黑盒探针验证 V86–V91 Flyway、V91 审计与角色默认权限、workbench 阶段过滤与历史快照保留、AC-05/07/08 免审直通/锁名/删除审计/撤权重登与非免审审批全部通过（`probe-run-r2.log`）。 |
| 端到端 E2E（PC Chrome / Firefox） | **PASS** | 定向复测 3 份 E2E（跳过 Edge），**Chrome**（`e2e-r2-chrome.log`）与 **Firefox**（`e2e-r2-firefox.log`）均 **100% PASS**：`module-navigation` + `project-filters` 2/2 PASS、`session/role-permissions` 3/3 PASS。其余未改动用例沿用首轮双浏览器通过证据（`e2e-local.log`、`e2e-session.log`、`e2e-firefox-local.log`、`e2e-firefox-session.log`）。 |
| 视觉还原度与核心页抽查 | **PASS** | 2×2 拼图 `montage-r2.png`（1440×912）一次性审图：工作台概览（仅 4 个现行阶段）、正式项目列表（新建/导入/编辑/锁名标识与来源省分列正常）、商机列表（默认跟进中筛选）、数字化产品映射字典（「最近更新」列已展示上海本地时间 `2026年12月23日 22:44`）。全 4 页 `1440×850` 零横向溢出、表格高度正常、零控制台报错与异常 4xx/5xx。 |
| 交付合规（`DELIVERY_MODE=offline`） | **PASS** | 前端 `npm run format:check && npm run build` 通过；第二轮仅改 1 个业务 TSX（引入本地 `dateTime` 工具），无公网 CDN/外部字体/远程脚本（沿用首轮全量离线核查结论）。 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- （无；P0/P1/P2 均已清零）

## 3. 本轮已关闭缺陷（DEF-01 ~ DEF-08 逐项复测）

| 编号 | 原级别 | 复测结果 | 第二轮验证依据 |
| :--- | :---: | :---: | :--- |
| **DEF-01** | P1 | **CLOSED** | `ProjectApprovalIT` 55/55 PASS；探针实测 `GET /api/v1/projects/workbench/overview` 仅返回 `[SOLUTION_EXCHANGE, BIDDING, CONVERTED, LEGACY_SIGNED]`，移除 `SIGNED/COLLECTION`，且 `project_monthly_snapshot` 历史快照保留（`snapshots=6, oldStagePreserved=1`）；`montage-r2.png` 工作台视觉一致。 |
| **DEF-02** | P1 | **CLOSED** | `FormalPermissionMigrationIT` 2/2 PASS（覆盖新装/存量补齐 `GROUP_REVIEWER` `projects:edit/delete`、`SYSTEM_ADMIN` `projects:create/edit`，保留正式/商机同动作软删撤权与缺 `projects:view` 不补现行、审计及幂等重放）；`FormalBatchIT` 9/9 PASS；探针实测 V91 `MIGRATED` 审计 2 条、双角色 4 项权限齐全、`SYSTEM_ADMIN` 新建、`GROUP_REVIEWER` 覆盖/锁名/免审删除（`DELETE:DIRECT` 审计）及软删复用、撤权 403 与恢复重登全部通过。 |
| **DEF-03** | P2 | **CLOSED** | `IdentityAdministrationIT` 13/13 PASS（已适配 V90 `digital_mappings:delete`）。 |
| **DEF-04** | P2 | **CLOSED** | `ProjectApprovalIT` 55/55 PASS（默认跟进中与显式 `stageMode=all` 均通过）。 |
| **DEF-05** | P2 | **CLOSED** | `module-navigation.spec.ts`（默认落 `/projects`）Chrome & Firefox 均 PASS。 |
| **DEF-06** | P2 | **CLOSED** | `project-filters.spec.ts`（展开高级筛选校验负责人清空及 CSV 导出）Chrome & Firefox 均 PASS。 |
| **DEF-07** | P2 | **CLOSED** | `session/role-permissions.spec.ts`（撤权 403 后取消确认放弃修改并登出重登）Chrome & Firefox 均 PASS。 |
| **DEF-08** | P2 | **CLOSED** | 映射字典「最近更新」列使用 `dateTime()` 格式化，DOM 与 `montage-r2.png` 均展示上海时间 `验收管理员 · 2026年12月23日 22:44`，无原始 ISO-8601 UTC 字符串。 |

## 4. 未改动项沿用首轮证据说明
- 商机行业版（AC-02）、商机转正式项目含一商机多合同（AC-03）、归属省分权限隔离与不反向建商机（AC-04）、全国汇总 KPI（AC-06）、独立标杆授权/越权 403/即时撤权（AC-09）、数字化产品映射 CRUD 与权限（AC-10）、`ProjectImportWizardIT`（10/10）、`AllocationIT`（3/3）及未改动 E2E 均未触及业务变更，沿用首轮 `01a33bf` 通过证据（`probe-results.json`、`backend-it.log`、`e2e-*.log`、`montage-01/02-*.png`）。

## 5. 可复用脚本与关键证据路径（均位于 `qa-artifacts/`）
- **第二轮黑盒探针**：`ac01_11_probe_r2.mjs`（日志：`probe-run-r2.log`、`probe-results-r2.json`）
- **第二轮 2×2 拼图**：`montage-r2.png`（源图：`screenshots-r2/01~04-*.png`）
- **第二轮测试日志**：`backend-unit-r2.log`、`backend-it-r2.log`、`e2e-r2-chrome.log`、`e2e-r2-firefox.log`
