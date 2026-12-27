HIGH_RISK=YES | 命中: DDL:src/main/resources/db/migration/V2__revenue_product_name_business_key.sql, SQL_KEYWORD:DDL变更

# 测试验收报告（05-qa-report）

- **测试轮次** 第 1 轮独立 QA，2026-12-27
- **验收结论** 【验收通过】AC-01～05 定向通过，无产品阻断。V2 DDL 仍须高危审批，未执行部署。
- **冻结** `088942ecbe6df861a704bb5c717a06274446852c`，起始工作区干净，main...HEAD 共 18 文件，+453 / -39。
- **本地证据目录（不入 Git）** `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-revenue-unique-key-product-name/qa-artifacts/`

## 1. 四层验证矩阵

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | RevenueIT 67/67，ApplicationHarnessIT 4/4，RevenueFieldsTest 9/9，零跳过。见 targeted.log、xml/ |
| 端到端 E2E（PC） | PASS | Doctor PASS，LOCAL_ACTOR Chromium 1440×850，9/9。列表滚动区、分页、横向滚动及返回通过。见 browser/run.log、browser/results/ |
| 视觉还原度 | N/A | 当前需求无新增布局，免审图。目录仅有 PRD 和任务，无增量 UI 或 OpenAPI 文件 |
| 交付合规 | PASS | 9 份 trace 仅见本机请求，无公网 CDN、控制台错误或 5xx。400×7 必填、403×2 权限、409×2 重复符合预期。部分 GET 取消或未完成，未影响断言。见 trace-review.log |

### AC 矩阵

| AC | 结果 | 断言及证据 |
| :--- | :---: | :--- |
| AC-01 | PASS | 数字化与智能化跨类、同六项异名可新建、直改、审批、导入，大小写不同可并存。见 productNameSeparatesActiveEntries、sourceKey、importRechecksNames 系列 |
| AC-02 | PASS | 首尾空格同名阻断，同键并发单胜，异名双胜。送审后占键拒批且原记录、申请、历史不变，可撤销。直改与审批竞争单胜。见 RevenueIT XML |
| AC-02 导入 | PASS | 505 行中前 500 行有效，后两行命中库内，末三行缺名必填且后两条批内重复。预检后抢占拒绝确认，修正后成功。七项提示见 :345、:517 断言，:517 标题仍写四字段 |
| AC-03 | PASS | 网络化新建、来源修改、库内与同批重复放行，转回数字化重新校验。见 sourceKeyAllowsNetwork、:1688、:2018 |
| AC-04 | PASS | 独立 schema V1 写 10 行再升 V2，JSON 保持，缺键、JSON null、--、N/A、大小写、内外空格和长中文逐行比对 Java/SQL SHA-256。validate 通过，STORED 生成列为唯一索引第七列，生效标志第八。见 BusinessKeyMigration、schema.txt |
| AC-05 | PASS | :2018 精确断言七字段、网络化豁免和选填空键。模板填写说明见 importGuideListsSevenFieldsAndExemptsNetwork，37 列及 5 项验证见 RevenueIT |

### 执行边界

- 先用 `bash scripts/verify-gate.sh revenue,admin --list` 核对登记。helper 自动执行 Doctor 后启动浏览器。
- `.agents/skills/verify-ndi-java/helpers/run.sh e2e/revenue.spec.ts --grep '计收列表创建|集团三步导入|创建和导入统一|数字条款归一|导入可修正缺失|计收列表长文本|网络化重复源行|已认定来源修改|网络化重复行在' --project=desktop`
- 经 test-compact 执行 `./mvnw -Dtest=RevenueFieldsTest -Dit.test=RevenueIT,ApplicationHarnessIT verify`。技能示例的 -DskipUnitTests 未限制 Surefire，意外启动 60 个 Running 条目，已在 IT 前中止，未计入结论。见 maven.log。
- 仅隔离 tmpfs 实例，未换库重试。容器、监听、锁已释放，无新增卷，见 cleanup.log、vol.before/after。
- 未做完整回归、独立架构验收、SESSION、Firefox、Edge、生产数据升级及锁表评估。模板通过生成文件检查，未手工下载。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

无产品缺陷。测试标题偏差按任务约定以断言为准。

## 3. 本轮已关闭历史缺陷

无。
