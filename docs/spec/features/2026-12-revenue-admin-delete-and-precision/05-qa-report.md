HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-revenue-admin-delete-and-precision/03-schema.sql, DDL:src/main/resources/db/migration/V85__revenue_amount_precision.sql, AUTH/SEC:frontend/e2e/revenue-category-and-month-filter.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/revenue.spec.ts, AUTH/SEC:frontend/src/features/revenue/components/DeleteFilteredRevenue.tsx, SQL_KEYWORD:DDL变更

# 测试验收报告（05-qa-report）

- **测试轮次**　第 2 轮独立短复测，2026-12-23，冻结 `aa8f07bfc9cc84bab48844df8fc2d11512046a54`，起始工作树干净。
- **验收结论**　**【验收通过】**。本轮计收范围无已确认 P0 或 P1，T01～T04、U01 关闭。U02、T05 留跟踪，未授权合入。
- **高危初筛回执**　首行是 `bash scripts/check-high-risk.sh` 原文。相对 dfbd011，仅详情字段排版、两份 E2E 和首轮报告变化，无公共源码、鉴权或 DDL 改动。需求整体仍涉及跨页物理批删、实时权限校验及 V85 三列扩容，须人工审批。
- **本地证据目录（不入 Git）**　`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/revenue-admin-delete-and-precision/qa-artifacts/`。本轮默认 aa8f07b/，同名目录链接至 helper 原始截图和 trace，首轮为 dfbd011/。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | AC-01～03 沿用首轮 probe.log、session.log、it.log 的越权拒绝、漂移冲突、物理删除与回滚。AC-04～05 沿用首轮 RevenueIT、RevenueAmountMigrationIT、limits.log，二轮另核双端详情 API 回读与 DOM。 |
| 端到端 E2E（PC） | 复跑通过 | 仓内原用例经 run.sh repeat chrome、firefox 串行各跑 6 条，首跑 Chrome 5/6、Firefox 3/6。首轮原失败的六个浏览器场景本次首跑 5/6。二轮全部超时项经 again.sh 新库原样重跑 Chrome 1/1、Firefox 3/3，未放宽断言或超时。见 repeat-*.log、fresh-*.log。 |
| 视觉还原度 | 功能通过 | 无同期 01b 或 ui-preview，按实际 DOM 核验。1440×850 双端详情、驾驶舱四视口及明细内部滚动通过。见 live/*-detail.png、repeat-*/results。 |
| 交付合规 | PASS | npm run format:check && npm run build 通过，见 build.log。增量无公网引用，traces.py 扫描未见外站请求。预期匿名 401、权限 403、校验 400，图标 404 见 U02。 |

- 外置验证单列。demo.sh repeat 预置仅本地演示省后，经 helper --exec 调原年度快照 1/1（Chrome）。live.sh 经同一 helper 执行 /tmp/aa8f07b-detail.cjs，SESSION 双端 2/2。retest.sh 静态详情通过，图标失败。见 repeat-demo.log、live.log、static.log，均未抵扣原失败。
- 各轮启动前检查锁、五端口和容器，Doctor 均通过。仅用自动删除的 tmpfs MySQL 512m、MinIO 256m，未挂开发卷。见 inspect、cleanup。
- 未重跑全量、无关 IT、Edge，未验预检自然过期、生产数据量 DDL 锁时及实际部署。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- U02 P3 [静态资源] 首次打开站点或请求 /favicon.ico 应正常取得离线图标，实际 Chrome 首访报错、双端请求 404。入口本轮未改，未阻断业务。见 static.log、live.log、repeat-chrome-net。
- T05 P2 [测试稳定性] 按 run.sh 运行时应在原时限内完成。Chrome 详情返回列表已显示 1 条，末次行数检查处超 45 秒。Firefox 详情金额、集团导入说明等待 5 秒仍在加载，十五位导入选择文件超 10 秒，trace 有模块加载警告。见 repeat-*/results 下 error-context.md、trace.zip 及 repeat-firefox-net。新库复跑 4 项均通过，未定位超时根因，见 fresh-*。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- T01 P2 [测试脚本] 固定表头与数据表同名，限定含 tbody 后确认两行，填报人无新增和导入入口，填报人及负责人任务接口均 403。见 repeat-chrome 第 3 项、fresh-firefox 第 2 项。
- T02 P2 [测试脚本] 原占位期望与页面不符，现精确匹配“请选择三化分类”，合同必填、网络化禁手建及导入修正通过。见双端 repeat 第 5 项。
- T03 P2 [数据隔离] 原含演示省时实得 14 省，现以演示省替河北，新库双端及预置库 Chrome 均为 13，逐省精确行头各 1。见双端 repeat 第 1 项、repeat-demo。
- T04 P2 [测试稳定性] 首轮 Firefox 放弃修改弹窗拦截，开发修前仅复现省份加载超时。现等待表单可见，按打开状态失焦，核两个月值、面板收起和无弹窗，双端通过。见 repeat 第 4 项、*-actions、ddcea84-e2e/red-firefox.log。
- U01 P3 [前端控制台] 原长字段前有空列时报跨度告警，现补满余列。双端 33 字段顺序与接口一致，共 22 行，长项独行，两处 9,999,999,999,999,999.999999999999999 精确显示，无详情告警。见 live.log、live/。
