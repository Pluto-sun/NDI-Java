# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（Stage 1 + Stage 2）
- **冻结 SHA**：`e6ca164`（分支 `feat/2026-12-admin-permissions-columns-product-filter`）
- **验收结论**：**【验收不通过（打回修复）】**（存在 1 项 P1 后端缺陷阻断 CI `verify` 与合入）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V99__formal_merges_and_governance_permissions.sql, AUTH/SEC:docs/spec/features/2026-12-admin-permissions-columns-product-filter/01-prd.md, AUTH/SEC:docs/spec/features/2026-12-admin-permissions-columns-product-filter/02-design.md, AUTH/SEC:docs/spec/features/2026-12-admin-permissions-columns-product-filter/04-dev-tasks.md, AUTH/SEC:frontend/e2e/admin-permissions-columns-product-filter.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:frontend/tests/permission-coverage.test.mjs, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ApprovalPolicyService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSorting.java, AUTH/SEC:src/main/resources/db/migration/V99__formal_merges_and_governance_permissions.sql, AUTH/SEC:src/test/java/com/pluto/ndi/identity/RolePermissionKeyTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/FormalPermissionMigrationIT.java, AUTH/SEC:src/test/java/com/pluto/ndi/shared/filter/ListSortingTest.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-permissions-columns-product-filter/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | **FAIL** | 后端单测 306/306 PASS；前端单测 7/7 + `format:check` + `build` PASS；受影响定向 IT（7 类 134 用例）**131 PASS / 3 ERROR**（`FormalProjectIT` 49/49、`RolePermissionMigrationIT` 1/1、`FormalPermissionMigrationIT` 4/4、`RevenueIT` 45/45 全绿；`ProductionPlanIT`、`GewuDevicesAndAgentReviewsIT`、`AllocationIT` 各 1 ERROR，见 `DEF-01`）。日志：`qa-artifacts/backend-it.log` |
| 端到端 E2E（PC 桌面端） | **PASS** | Chromium desktop 1440×850：LOCAL_ACTOR 16/16 PASS、SESSION 6/6 PASS、SESSION 黑盒探针 15/15 PASS（`qa-artifacts/session-probe-result.json`，`verify-ndi-java/run-gWJ41y2l`）；Firefox desktop 1440×850：黄金用例及 5 份核心回归 16/16 PASS，零控制台报错、表格高度正常（`qa-artifacts/firefox-e2e.log`，`verify-ndi-java/run-bU7vzhxU`）；本机无 Edge 按约定跳过 |
| 视觉还原度（拼图审图） | **PASS** | 4 张 1440×850 静默截图拼合为 2×2 拼图（`qa-artifacts/collage-round1.png`，1440×850）人工审图通过：`/admin/permissions`（两行新权限+10 项锁定页）、`/admin/list-columns`（11 张台账+默认折叠标签+三开关对齐）、`/projects`（联通红品牌层级、所属产品多选标签、表头排序、表格滚动区未压扁）及 `CITY_REPORTER` 越权回退页均无视觉偏移或排版缺陷 |
| 交付合规（`DELIVERY_MODE=offline`） | **PASS** | 变更涉及前端目录及 `frontend/index.html` 零外部 `http(s)://` CDN/字体/脚本引用；隔离 MySQL/MinIO 均采用 tmpfs 且收尾无残留容器与端口占用 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

### [DEF-01] 级别：P1 | 归属分类：`[后端缺陷]`
- **标题**：不可排序例外列降级契约不一致，导致 3 条受影响后端集成测试失败（阻断 `mvnw verify`）
- **受影响用例**：
  1. `com.pluto.ndi.integration.ProductionPlanIT#productionPlanWhitelistSortingAndUnsortableFallback`（L399）
  2. `com.pluto.ndi.integration.GewuDevicesAndAgentReviewsIT#gewuDeviceAndAgentReviewSupportWhitelistSortingAndSafeFallback`（L941）
  3. `com.pluto.ndi.projects.AllocationIT#benchmarksAndProjectsSupportWhitelistSortingAndSafeFallback`（L198）
- **复现步骤**：在冻结 SHA `e6ca164` 执行 `./mvnw -DskipUnitTests -Dit.test=ProductionPlanIT,GewuDevicesAndAgentReviewsIT,AllocationIT verify`。
- **预期结果**：传入 4A 不可排序例外字段（`PRODUCTION` 的 `remark`/`category`、`GEWU_DEVICE` 的 `物模型 TDL`、`PROJECTS` 的 `category`）时安全降级为默认排序且不抛异常；传入非法注入串（如 `invalid; DROP TABLE x`）时返回 400 `BusinessException`。
- **实际结果**：3 条用例均因 `ListSorting.expression(ListSorting.java:24)` -> `ListFilters.invalid(ListFilters.java:72)` 抛出 `BusinessException: 请求参数不符合要求`（HTTP 400）而报错退出，未区分合法不可排序例外列与非法注入字段。
- **外置证据路径**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-admin-permissions-columns-product-filter/qa-artifacts/backend-it.log`

## 3. 本轮已关闭历史缺陷（每条 1 行）
- （无）
