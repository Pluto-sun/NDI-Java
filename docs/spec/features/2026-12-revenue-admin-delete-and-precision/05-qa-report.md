HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-revenue-admin-delete-and-precision/03-schema.sql, DDL:src/main/resources/db/migration/V85__revenue_amount_precision.sql, AUTH/SEC:frontend/e2e/revenue-category-and-month-filter.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/revenue.spec.ts, AUTH/SEC:frontend/src/features/revenue/components/DeleteFilteredRevenue.tsx, SQL_KEYWORD:DDL变更

# 测试验收报告（05-qa-report）

- **测试轮次**　第 1 轮独立 QA，2026-12-23，冻结 `dfbd011718ac2fb53afb8bb471b102d7fc915ca2`，起始状态与 diff 均空。
- **验收结论**　待修复。五项 AC 主链路实测通过，无已确认 P0/P1 产品缺陷。原套件仍有 6 次失败，复跑结果单列。
- **高危初筛回执**　首行是 `bash scripts/check-high-risk.sh` 原文。人工复核永久跨页物理删除、权限实时校验和 V85 三列扩容均属高危。本报告不授权合入。
- **本地证据目录（不入 Git）**　`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/revenue-admin-delete-and-precision/qa-artifacts/dfbd011/`，下文均为相对路径。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | `./mvnw -q test` 266/266。先列 it-list 再按 it.sh 定向 verify，RevenueIT 35、RevenueBusinessKeyIT 7、RevenueAmountMigrationIT 1，均通过无跳过。HTTP、Service、Mapper 及 SQL 回查见 it.log、三份 IT.txt、probe.log。 |
| 端到端 E2E（PC） | FAIL | helper 串行 Chrome、Firefox，均 Doctor PASS。SESSION 的 revenue、approval-self-review 6/6。LOCAL_ACTOR 的 revenue、revenue-category-and-month-filter、revenue-list-design、revenue-cockpit 36/42。原样隔离复跑 fresh 2/2，外置等价复验 recheck 4/4。各目录含 results、截图及 trace。 |
| 视觉还原度 | 部分 | 分支无同期 01b、废止清单或 ui-preview，无法逐像素比对。按 PRD、真实 DOM 及 E2E 核验 1440×850、1280×720 列表横滚、末行操作、分页可达，驾驶舱四视口内部滚动，见 local/results、fresh/results、probe/firefox-preview.png。 |
| 交付合规 | PASS | frontend 下 npm run format:check && npm run build 通过。增量无公网资源，traces.py 扫描请求无外站。匿名 401、未带 CSRF 的 403、校验 400、冲突 409 与故障注入 500 均有对应场景，控制台问题见下。 |

### 逐 AC 验收
- AC-01 通过。非管理员无入口，集团具备 view 与 delete 仍两接口 403。管理员已登录时分别撤销一项授权均 403 且保留 23 条。无条件、空白、仅排序分页、全分类、全状态及非法分类均双 400。无条件按钮禁用有提示。见 session.log、probe.log、local 第 4/25 项。
- AC-02 通过。第二页按已应用关键词预检全部 23 条，数字化 11、智能化 12、网络化 0，显示不可恢复。尾空格禁用且服务端 400，精确输入可执行。条件、命中集、同 ID 版本漂移与重放均 409。见 probe.log、RevenueIT.filteredDeletion*。
- AC-03 通过。审计写入故障触发 500，23 条、精确合计和审计数均回滚。恢复后 UI 提示实删 23 条，列表清零、全国 KPI 恢复，SQL 核人、时间、条件与实删数。IT 另验主表、历史、申请、通知零残留，未命中网络化认定 20 保留，同键 Excel 重导 1 行。见 probe/、it.log。
- AC-04 通过。表单 123.45 与 12.123456789012345 建单、详情、来源编辑、认定、审批、生效历史及 CSV 回读，16 位小数拦截。计收 Excel 文本、原始数值、科学计数、失败原值回读、负值冲减及超限行错误见 RevenueIT.exactAmounts*、local 第 9/19/21、30/40/42 项。混合冲减实导 6 行合计 -740702.07，趋势图另用原套件模拟月度数据。
- AC-05 通过。列表字符串精确求和 135.573456789012345，23 条合计 278.839506147283935，全国分项万元按整数缩放核对，末尾零去除。V84→V85 保留 NULL、9999999999999999.99、-123.45 及旧 JSON，三列 DECIMAL(31,15)，基线无同号迁移，旧版编辑 409。见 grants、it.log、probe.log。
- 边界补验　双端 9999999999999999.999999999999999 原值回读，详情两字段精确显示千分位，17 位整数、16 位小数和 1e-16 均 400。首版探针误用无分隔符期望（bound.log），更正后 limits.log 零失败，见 limits/*-max.png。20 行满页可滚至末行，无页面横溢。
- 复现入口　证据根下 run、it.sh、recheck.sh、qa-dfbd011.cjs、bound-final.cjs，探针经 helper --exec，所有 trace 均在各轮目录，cleanup 核实端口、锁、容器释放，卷无增量。
- 隔离与范围　仅临时调整 IT 基类并已还原。MySQL 512m、MinIO 256m 均 tmpfs、自动删除且无开发卷，见 temporary.patch、inspect。启动前核锁、五端口与资源。未验五分钟自然过期、生产数据量 DDL 锁时、Edge、实际部署；未执行无关 IT。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- T01 P2 [测试脚本] 双端 revenue.spec.ts:267，集团导入两行后切填报人。预期唯一可见明细表，实际固定表头与数据表同名导致 strict mode 失败。local 第 10/31 项。外置定位含 tbody 的表后，原有两行和省市权限断言通过。
- T02 P2 [测试脚本] 双端 revenue.spec.ts:558，新增时三化未选。脚本期望 --，实际与基线 RevenueFieldsForm.tsx:66 一致为“请选择三化分类”。local 第 15/36 项。精确匹配现文案后必填、网络化限制与导入修正均通过。T01/T02 见 recheck/recheck.diff、recheck.log，仓内脚本未改。
- T03 P2 [测试数据隔离] 同库先 Chrome 后 Firefox，revenue-cockpit.spec.ts:184 期望 13 省，实际含本地演示省共 14。local 第 27 项 error-context.md，fresh 第 1 项新库保持 13 断言通过。
- T04 P2 [测试稳定性] Firefox revenue.spec.ts:381 数科新建，期望可选费用账期，月账期 Enter 后 helper 再发 Escape，放弃修改弹窗拦截点击。local 第 34 项 trace、antd-helpers.ts:300–306，fresh 第 2 项原样通过，未稳定复现。
- U01 P3 [前端控制台] 打开计收详情应无组件告警，实际 Ant Design Descriptions 行 span 总和不匹配，金额可读。见 local-net、session-net 及 local 第 9 项 trace。
- U02 P3 [静态资源] Chrome 首次加载应无资源错误，实际 favicon.ico 404，未阻断业务。见 pre-errors、local 第 1 项 trace。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- 首轮无历史项。复验未替代原始失败，测试问题待仓内修复。
