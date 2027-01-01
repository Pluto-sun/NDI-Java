# 高危变更确认

## 1. 命中文件
- 以 main 为基准执行 bash scripts/check-high-risk.sh main，命中当前需求设计文件 03-schema.sql（DDL）。
- 第 3 包新增 db/migration/V202701011019__formal_revenue_status.sql、V202701011020__retire_steel_industry_product.sql。

## 2. 影响面
- 第 1 包仅修改审批撤回及相关测试。沿用登录、CSRF 和 approvals:view，保留原域权限与数据范围。未执行 DDL 或清理。第 3 包钢铁版置空涉及不可逆数据变更。
- 第 3 包仅回填状态不同的正式项目，完成状态影响批删和合并源准入。商机仅清空钢铁版并替换同名 CHECK，保留 P08 和月度快照。

## 3. 可逆与回滚
- 撤回功能异常时停用入口并回退应用版本。已撤回的申请保留终态与审计，禁止直接恢复待审或重建占位。核对正式项目明细释放时间、编号占位及评审事件。迁移恢复见 04 第 5 节。
- 迁移前须获负责人明确批准、暂停相关写入并按 ID 备份原状态和产品，验证可恢复性。DDL 隐式提交，失败核对约束和 Flyway 记录再补跑。回退先恢复旧 CHECK，再核对 ID 恢复原值及状态，配套回退应用。

## 4. 隔离验证实证
- 第 1 包本地 bash scripts/test-compact.sh ./mvnw -q -Dtest=UnifiedApprovalTest test 通过 5 项。IT 仅编译，隔离库并发、回滚、SESSION 与浏览器待验。未接触真实库。
- 第 3 包定向单测 FormalRevenueSyncCalculatorTest、OpportunityRulesTest、ProjectImportWorkbookWriterTest 共 26 项通过。静态迁移检查通过，IT 仅编译，未连库或执行迁移，顺序、乱序、重试及恢复待隔离验证。

## 5. 结论
- 第 1 包无需执行破坏性操作。第 3 包迁移前须补齐授权及备份依据，隔离验收后更新本记录及 PR 说明。
