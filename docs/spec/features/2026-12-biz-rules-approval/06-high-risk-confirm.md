# 高危变更确认

## 1. 命中文件
- `bash scripts/check-high-risk.sh main` 返回 `HIGH_RISK=YES`。DDL 与 SQL_KEYWORD 命中设计及迁移
  - `docs/spec/features/2026-12-biz-rules-approval/03-schema.sql`
  - `src/main/resources/db/migration/V202701011019__formal_revenue_status.sql`
  - `src/main/resources/db/migration/V202701011020__retire_steel_industry_product.sql`
- AUTH/SEC 按路径命中过滤、排序、字段兼容和浏览器测试
  - `frontend/e2e/ledger-details-and-anchored-filters.spec.ts`
  - `frontend/e2e/session/capability.spec.ts`
  - `frontend/src/features/projects/components/ProjectFilterBar.tsx`
  - `src/main/java/com/pluto/ndi/shared/filter/ListSortFields.java`
  - `src/main/java/com/pluto/ndi/shared/filter/ListSorting.java`
  - `src/main/java/com/pluto/ndi/shared/filter/LiveAgentFields.java`

## 2. 影响面
- 四域撤回沿用登录、CSRF、approvals:view 与原域校验，仅本人待审可撤回。已上线智能体屏蔽退役计收字段及别名，历史 JSON 保留。
- 1019 按四产品签约额的 94% 重算差异状态，影响正式项目批删与合并源准入，金额和完成率不变。
- 1020 按 01-prd 第 35 行及 AC-06 将商机「钢铁版」置 NULL，再替换 ck_opportunity_product。保留 P08 钢铁和历史月度快照。

## 3. 可逆与回滚
- 置空后无法从 NULL 推断原值。生产执行前须取得负责人明确批准，暂停相关写入，按 ID 备份原产品、计收状态和旧约束定义，核对行数并试恢复。
- 数据或约束不符时停写。DDL 隐式提交，先核对 Flyway 历史、实际约束与影响行，再决定补跑或回退。回退先恢复旧 CHECK，再按 ID 还原产品和状态，逐项核对备份及行数，配套回退应用并复核读写。
- 撤回异常时停用入口并回退应用，保留终态及动作记录，核对编号占位、通知和审计，禁止直接改回待审。

## 4. 隔离验证实证
- 主仓 `.orca-artifacts/2026-12-biz-rules-approval/precheck-99a71cad/report.md` 记录隔离 MySQL 预检。verify-gate.sh 六域及 shared 单测 420/420，IT 首轮 491/493，修正测试后两例各复验通过，未整轮重跑。
- 空库顺序、存量乱序补跑及重复 SQL 验证通过。计收八组对照仅在顺序库完成，乱序库未造正式项目。商机验证置空、保留其他值和 P08、拒写钢铁版。
- 同一需求目录下的 `qa-artifacts/e2e-*.log` 对应冻结 9e150ab，Chromium 1440×850 下 LOCAL_ACTOR 10/10、SESSION 2/2。05 所列旧暂存恢复、逐域通过与撤回并发、商机动作写入失败回滚三项 P2 未专项覆盖。

## 5. 结论
- 两份迁移均为新增，未改历史迁移，无额外删表、删列、物理清数据或放宽鉴权。按项目分级常规高危放行。本次未核实生产执行批准及备份恢复证据，本记录不授权部署。
