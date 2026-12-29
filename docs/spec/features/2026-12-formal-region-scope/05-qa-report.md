# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立黑盒验收）
- **验收分支 / 冻结 SHA**：`feat/2026-12-formal-region-scope` @ `d1501a3fc473c4e842e6f488908f249d95c6e714`
- **验收结论**：**【验收通过】**（P0/P1 清零）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-formal-region-scope/03-schema.sql, DDL:src/main/java/db/migration/V7__formal_region_backfill.java, DDL:src/main/resources/db/migration/V6__formal_region_scope.sql, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-formal-region-scope/qa-artifacts/`

## 1. 四层验证矩阵与门禁实测

执行 `TESTCONTAINERS_RYUK_DISABLED=true bash scripts/verify-gate.sh formal,opportunities --e2e`（耗时 8m45s，退出码 0，无失败无跳过）：

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 后端单测 58 类 259/259（含 `FormalRegionTest` 12/12）；MySQL IT 2 类 165/165（`FormalProjectIT` + `OpportunityIT`，含 V5→V7 迁移幂等与权限矩阵）；`qa-artifacts/verify-gate.log` |
| 端到端 E2E（PC） | PASS | 前端单测 30 文件 68/68、`format:check` 与 `build` PASS；Chromium desktop 1440×850 `LOCAL_ACTOR` 9 规格 61/61、`SESSION` 4 规格 6/6；`qa-artifacts/verify-gate.log` |
| 视觉还原度 | N/A | 本期无 UI 改动（复用现有页面与 `canEdit`/`canEditNumber` 只读态），按任务要求跳过视觉审图 |
| 交付合规（offline 零 CDN） | PASS | `git diff --stat main..HEAD` 仅 23 文件（后端与规格），无前端与外部 CDN 资源引入；临时容器/卷/锁/5 端口均已清零（`qa-artifacts/cleanup-check.log`） |

## 2. 业务验收标准（AC-01 ~ AC-08）核验矩阵

| 编号 | 验收项 | 结果 | 核验要点与证据路径 |
| :--- | :--- | :---: | :--- |
| AC-01 | 复用公共归一化工具 | PASS | `FormalRegion.java` 统一调用 `ProvinceCityMatcher.shortProvinceName` 与 `match`，无第二套实现；`FormalRegionTest` 12/12 覆盖全称/简称、联通组织前后缀、唯一包含、省本部/具体组织/歧义/空值/禁用/清旧 ID；`qa-artifacts/main-formal.diff`、`TEST-com.pluto.ndi.formal.FormalRegionTest.xml` |
| AC-02 | Flyway 增量迁移与幂等回填 | PASS | `V6__formal_region_scope.sql` 建双列与 `ix_formal_source_province_active`、`ix_formal_source_city_active`；`V7__formal_region_backfill.java` 游标分批幂等回填；`FormalProjectIT$RegionMigration` 在隔离 MySQL 8.4 tmpfs 通过 V5→V7、`flyway.validate()`、`ddl-auto=validate`、重跑 0/1/0 业务字段不变及 `EXPLAIN ANALYZE` 命中双索引无 LIKE；`qa-artifacts/verify-gate.log` |
| AC-03 | 全写入入口实时落库 | PASS | 新建、编辑（含改来源清旧 ID）、导入、转签、计收自动建项/回算及旧 V5 单源快照撤销重算双 ID 全链路通过 `FormalMapper.apply` / `FormalRevenueSyncMapper` / `FormalHistoryMapper.restore` 落库，纯自动补录放行旧空市且限本市归属；`FormalProjectIT`（`RegionAccess`、`MergePreview`、`RevenueSyncAndBackfill`）全绿 |
| AC-04 | 省级双口径可见与只读边界 | PASS | `FormalMapper` `READ_SCOPE` 覆盖列表、详情、导出、治理、格物报表与合并查看；来源独中 `canEdit=false`、`canEditNumber=false` 且不透出派生 ID，编辑/改号/锁名/标杆/批删/治理/合并发起与撤销均 403，无审批单与版本变更，`deletionMatches` 独立走 `OWNER_SCOPE`；`FormalProjectIT$RegionAccess` & `MergePreview` |
| AC-05 | 地市双口径可见与只读边界 | PASS | 地市账号可见归属本市及来源命中本市（含 `city_id=NULL` 自动建项），双命中分页前去重，外省与本省他市隔离，来源独中只读且导入覆盖/编辑/越界补录均 403；`FormalProjectIT$RegionAccess` |
| AC-06 | 全国角色与全国聚合例外 | PASS | 全国角色可见范围不变；`service.kpi(admin)` 与省/市账号 `/national-kpis` 返回一致，不受区域 Scope 裁剪；`FormalProjectIT$RegionAccess` |
| AC-07 | 商机域零回归 | PASS | `OpportunityIT` 79/79 与 `opportunities.spec.ts`（LOCAL_ACTOR + SESSION）全绿；`sourceReadDoesNotExpandOpportunityLinks` 验证来源可读不扩大关联商机与 `ConversionLedger.linked` 范围；`qa-artifacts/verify-gate.log` |
| AC-08 | 高危安全与回归门禁 | PASS | 冻结版全量 `verify-gate.sh formal,opportunities --e2e` 0 失败 0 跳过；`check-high-risk.sh` 原样留证（命中 DDL 变更）；隔离环境清理核对通过；`qa-artifacts/check-high-risk.log`、`qa-artifacts/cleanup-check.log` |

## 3. 分级缺陷清单（P0 / P1 / P2）

- **P0（阻断）**：无
- **P1（阻断）**：无
- **P2（建议）**：无

## 4. 本轮已关闭历史缺陷

- 预检阶段 `3d1afa38` 发现的 `FormalProjectIT.java` V5 迁移样本缺少合同金额列触发 `ck_formal_contract_amounts`（3819）问题，已于冻结提交 `d1501a3fc4` 修复并在本轮全量门禁复测通过（已关闭）。
