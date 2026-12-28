# 测试验收报告（05-qa-report）

- **需求代号**：`2026-12-revenue-region-scope`（计收角色区域隔离，纯后端无 UI，高危路径）
- **测试轮次**：第 1 轮（同 SHA 差量独立复验）
- **冻结基线**：分支 `feat/2026-12-revenue-region-scope` / Commit `fdb8a4b`（`fdb8a4bbc2d81f3eb4c4439c09af3d734d6a8228`）
- **验收结论**：**【验收通过】**
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V4__revenue_region_scope.sql, SQL_KEYWORD:DDL变更`
- **门禁证据核验**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-revenue-region-scope/verify-gate.md`（SHA 与 `fdb8a4b` 完全一致）

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 复核 `verify-gate.md`（`fdb8a4b`）：后端单测 152/152、集成测试 166/166（含 `RevenueIT`、`WorkflowIT`）、`ProvinceCityMatcherTest`、前端单测 72/72、格式与构建、文档预算全部通过；MySQL 8.4 空库与 V3→V4 迁移实测 `STORED` 生成列无降级 |
| 端到端 E2E（PC/H5） | N/A | 纯后端权限与 DDL 需求，零前端/UI 改动，按规范跳过浏览器与审图 |
| 视觉还原度 | N/A | 无 UI 改动 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 变更 21 文件仅含后端 Java、Flyway V4 SQL、测试与规格文档，零公网 CDN 依赖 |

## 2. 业务验收标准（AC-01~AC-08）独立核验
| AC | 结论 | 源码 / 迁移 / 测试核验要点 |
| :--- | :---: | :--- |
| `AC-01` | PASS | `V4__revenue_region_scope.sql` 幂等新增 `city_id`、`recognized_province_id`（MySQL 8.4 `STORED` 生成列，零降级）、两张复合索引与外键；零 `CREATE TRIGGER`；`RevenueIT$RegionScopeMigration` 实测 V3→V4 升级及 `recognition` 更新实时同步 |
| `AC-02` | PASS | `ProvinceCityMatcher` 与 V4 SQL 保持三级归一化口径一致（全称/简称→去省名与组织前后缀→省内唯一包含）；省本部/具体组织/空值/异省/多地市歧义均置 `NULL` 且保留原始 `source_fields` 文本；覆盖 `ProvinceCityMatcherTest` 与 `RevenueIT` |
| `AC-03` | PASS | `RevenueAccessService.scoped` 与 `RevenueMapper.readScope` 对 `CITY_REPORTER` 严格限定 `specific_organization=FALSE AND province_id=:p AND city_id=:c`，缺 `provinceId`/`cityId` 恒 `FALSE`；统一覆盖列表/详情(403)/导出/审批单/消息/`readableIds`/本域驾驶舱 |
| `AC-04` | PASS | `RevenueMapper.applyCityFallback` 在新增/导入/编辑来源及来源审批通过时对地市角色留空或未匹配自由文本自动兜底本市 `city_id`（省级/全国留空仍为 `NULL`），保留原文；跨省/具体组织/本省他市拦截，导入预检返回友好可修正提示（非 403）；删改校验原记录属本省本市 |
| `AC-05` | PASS | `PROVINCE_REPORTER`/`PROVINCE_DIGITAL_LEADER`/`PROVINCE_INTELLIGENT_LEADER` 经 `provinceReadScope` 可见来源本省 + 具体组织映射本省 + `recognized_province_id` 三路并集（含无地市与省本部）；跨省认定归属记录经 `canWriteSource` 严格只读不可编辑来源或删除；解除组织映射后未认定记录不可见、已认定归属记录仍只读可见；跨省 `ACCOUNT` 或签待办审批不受误伤 |
| `AC-06` | PASS | 全国 5 角色恒 `TRUE`，`INTERFACE_REVIEWER` 保持既有 `reviewerScope`；多角色（省+市、接口人+地市）在读写路径均按实时授权取并集，经 `RevenueAccessScopeTest` 与 `RevenueIT$RegionScope` 验证 |
| `AC-07` | PASS | `RevenueAnnualOverviewService`（`national-summary` 与驾驶舱 `nationalProvinces`）及 `RevenueSchedulingReport` 通过 `Access.nationalOf` 保持全国汇总例外，省/市账号仍返回完整 31 省口径 |
| `AC-08` | PASS | `RevenueSourceMapper.update` 实时同步 `city_id`，`STORED` 列自动同步 `recognized_province_id`，变更来源地市或认定归属省后省/市可见性立即切换；`readScope` 省/市分支零 JSON 提取、零 `LIKE` 扫描 |

## 3. 门禁证据与差量复验结论
- **门禁复核**：`verify-gate.md` 记录 Commit `fdb8a4b` 与当前冻结 HEAD 一致，无遗漏项、无跳过项、无脏状态。
- **静态红线**：V4 SQL 零触发器；省/市 `readScope` 零 `JSON_*` 与零 `LIKE`；`RevenueMapper.annualRecognitions` 已改为直接关联 `recognized_province_id`；`git diff main...HEAD` 21 文件全部收敛在需求范围内，无越界改动。

## 4. 当前未关闭缺陷清单（P0/P1 阻断合入）
- 无（P0: 0 / P1: 0 / P2: 0）

## 5. 本轮已关闭历史缺陷
- 无
