# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立黑盒 QA 验收）
- **验收结论**：**【验收通过】**（P0=0，P1=0，P2=0）
- **冻结提交 SHA**：`c1e70cff3ebeb59a5b5c9e7caf049bc36cc63d2f`（分支 `feat/2026-12-gewu-devices-standalone`）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：
  `HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-gewu-devices-standalone/03-schema.sql, DDL:src/main/resources/db/migration/V9__retire_gewu_deployment_permissions.sql, AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/permission-coverage.unit.mts, AUTH/SEC:frontend/e2e/session/fileEntries.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/dto/CurrentIdentity.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java, AUTH/SEC:src/main/resources/db/migration/V9__retire_gewu_deployment_permissions.sql, AUTH/SEC:src/test/java/com/pluto/ndi/identity/RolePermissionKeyTest.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-gewu-devices-standalone/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 隔离 MySQL tmpfs 实测 V1..V8→V9 升级：`default`/`grant` 均精准清除 51 条 `capability.gewu:*`，保留 35 条 `capability.gewu_devices:*` 与 10 条 `cockpit.gewu:view`（`qa-artifacts/v8-to-v9-migration.log`）；旧接口 `/capability/gewu-deployments` 404、`/record-deletions/GEWU` 400；跨省 API 列表 0 条、详情 404/403、单删/批删 403；Excel/CSV 导出与导入模板真实解包验格通过（`qa-artifacts/admin-template.xlsx`、`admin-export.xlsx`、`leader-export.xlsx`、`admin-export.csv`）。 |
| 端到端 E2E（PC） | PASS | 隔离栈 Chromium desktop 1440×850 复用正式用例：LOCAL_ACTOR 9/9 通过（`verify-ndi-java/run-NyznMm6I`）、SESSION 2/2 通过（`verify-ndi-java/run-s01qNjqz`）；补充省级账号跨省列表隔离与 UI 导入越权拦截无泄密验证，表格横向可滚不压扁（`cw:1174, sw:3772`），零 console error / 异常 4xx/5xx。 |
| 视觉还原度 | PASS | 本期无新增 UI 稿（`01-prd.md` 跳过 UI 阶段）；审阅 1440×850 2×2 拼图（`qa-artifacts/qa-collage-2x2.png`），按钮层级、侧栏退役项、列对齐与空态/报错提示符合项目视觉约定。 |
| 交付合规（`offline`） | PASS | `git diff main...HEAD -- frontend/src src/main` 零公网 CDN / 外部脚本 / 硬编码调试地址；隔离验证全程离线地图 fixture，退出后容器与端口（13317/18080/18081/15173/19000）已彻底清理。 |

## 2. AC-01 ~ AC-06 逐项验收结论
| AC | 结论 | 核心验证点与证据 |
| :--- | :---: | :--- |
| AC-01 | PASS | 侧栏无「已部署格物项目清单」；`/capability/gewu`、`.../import`、`.../:id` 重定向至 `/capability/gewu-devices`；`/admin/permissions` 与 `/admin/list-columns`（10 张台账/11 套模板）已退役 `GEWU`/`GEWU_DEPLOYMENTS`；V8→V9 迁移清理干净（`run-NyznMm6I`、`v8-to-v9-migration.log`）。 |
| AC-02 | PASS | 明细导入全新项目自动在 `capability_gewu_deployment` 建档并生成明细；列表、详情及 Excel/CSV 导出完整展示省/市/客户/项目/接口人/行业及全部设备字段（`run-NyznMm6I`、`admin-export.xlsx`）。 |
| AC-03 | PASS | 同批同名新项目省/市/客户一致仅建 1 条主项并共享 `deployment_id`，冲突行预检拦截报错（`run-NyznMm6I` `capability.spec.ts:313`）。 |
| AC-04 | PASS | 同名已有项目复用主项且接口人/行业仅补空不覆盖（`admin-export.xlsx` 3 行均保留首补 `补空接口人`/`装备制造` 未被二次导入覆盖）；省级账号 API（列表 0、详情 404/403、删除 403、导出无外省行）及 UI 导入预检拦截且不泄露外省省/市/客户名（`qa-collage-2x2.png`、`leader-export.xlsx`）。 |
| AC-05 | PASS | 单删/批删保留仍有有效明细的主项；最后一条删除同事务软删主项并记 `GEWU_DEPLOYMENT_DELETED` 审计，修正省/市/客户重导同名项目成功重建（`run-NyznMm6I`、`precheck-4799/deletion.tsv`）。 |
| AC-06 | PASS | 存量明细筛选编辑、附件多图上传预览下载、Excel/CSV 导出、格物压缩包归档（含 SESSION 登出清空）及格物驾驶舱入口（`cockpit.gewu:view`）全部正常（`run-NyznMm6I`、`run-s01qNjqz`、`admin-template.xlsx`）。 |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- （无未关闭缺陷）

## 4. 本轮已关闭历史缺陷（每条 1 行）
- （无）

## 5. 补充说明与范围边界
- Dev 预检证据 `precheck-4799/` 起点为最后代码提交 `2245c63`（HEAD `c1e70cff` 仅补文档），经同 SHA 复验一致。
- 本轮桌面验证覆盖 Chromium desktop（1440×850 及 1280×720/1120 较窄桌面），未连接生产真实库或外部驾驶舱服务。
