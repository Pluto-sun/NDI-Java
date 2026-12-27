# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-revenue-unique-key-product-name/`
- **最高层测试接缝（理想 1 个）**：`POST /api/v1/revenue/entries`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | V2 | AC-01～AC-04 | revenue_entry，RevenueFields、RevenueMapper、RevenueService、RevenueError | 新建、查库、并发及升级验证 | [ ] |
| `SLICE-02` | 01 | AC-01～AC-03 | revenue_entry、revenue_recognition_request，RevenueSourceMapper、RevenueSourceService | 来源提交、直改与在途审批复核 | [ ] |
| `SLICE-03` | 02 | AC-01～AC-05 | revenue_import_task、revenue_entry，RevenueImportService、RevenueExcel、frontend/src/features/revenue/ImportRevenuePage.tsx | 文件内、跨批、确认竞争与静态 E2E | [ ] |

### 切片 01
- `Source.businessKey()` 追加规范化产品名。沿用现有输入清洗和必填规则，异常行候选与历史空值单测独立于正常新建。
- `findExistingDuplicates` 的 JSON_TABLE 增加 `$[6]`（VARCHAR(2000)），按 UTF-8 字节计算 SHA-256 对比生成列。核对 create 预查和唯一冲突映射，修正 RevenueError.conflict() 旧账期提示，保留版本冲突语义。
- 扩展 RevenueFieldsTest 和 RevenueIT 的 RevenueBusinessKeyScenarios，覆盖同名竞争单胜、异名并发双成功、数字化与智能化跨类碰撞、网络化重复、软删重建。
- 修正 ApplicationHarnessIT 固定单条迁移断言，验证 V1、V2 成功顺序及 ddl-auto=validate。用 SharedMySqlIT 独立 schema 验证 V1 含历史行升级，比较原 JSON、索引列序及 Java/SQL 摘要，覆盖缺键、JSON null、占位符、大小写、中间空格与长中文。

### 切片 02
- `duplicate` 绑定 key.get(6)，保留排除自身和网络化短路。update、approve 两处提示统一字段名，审批冲突保留撤销指引。
- RevenueIT 分组验证自身不变、只改产品名、切换分类、送审后第三方占键再通过时拒绝且无部分写入，覆盖直改与审批写入竞争。

### 切片 03
- 核对 duplicateCandidate、duplicateKey、existingDuplicates 和确认重查。TabularImportEngine 两处文件内及库内错误可提供默认文案扩展点，仅计收覆盖，保留其他域原提示。
- 同步页面、Excel 模板说明与 frontend/e2e/revenue.spec.ts 旧断言，保留网络化豁免及选填键提示。静态检查规格与类型，不启动浏览器。
- RevenueIT 覆盖同批异名、修正重检、跨批重复、跨 500 行分块、预检后竞争和网络化并存。增删测试同步 scripts/test_registry.py。

## 4. 交付边界
- 接口路径、载荷、错误码及权限不变，无增量 operationId。Gate1 跳过 UI 设计。
- DDL 以 src/main/resources/db/migration/V2__revenue_product_name_business_key.sql 为准。旧 V99 库须已按项目流程切换至 V1 基线。STORED 加列可能重建表，发布前评估锁表窗口和空间，按高风险 DDL 审批。
- V2 复用可空生效标记，仅扩展原键。异名数据写入后恢复旧索引可能冲突，回退前先查旧键分组，禁止直接删行。
