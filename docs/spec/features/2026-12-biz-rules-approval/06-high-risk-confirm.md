# 高危变更确认

## 1. 命中文件
- 以 main 为基准执行 bash scripts/check-high-risk.sh main，命中当前需求设计文件 03-schema.sql（DDL）。

## 2. 影响面
- 第 1 包仅修改审批撤回及相关测试。沿用登录、CSRF 和 approvals:view，保留原域权限与数据范围。未执行 DDL 或清理。第 3 包钢铁版置空涉及不可逆数据变更。

## 3. 可逆与回滚
- 撤回功能异常时停用入口并回退应用版本。已撤回的申请保留终态与审计，禁止直接恢复待审或重建占位。核对正式项目明细释放时间、编号占位及评审事件。迁移恢复见 04 第 5 节。

## 4. 隔离验证实证
- 第 1 包本地 bash scripts/test-compact.sh ./mvnw -q -Dtest=UnifiedApprovalTest test 通过 5 项。IT 仅编译，隔离库并发、回滚、SESSION 与浏览器待验。未接触真实库。

## 5. 结论
- 第 1 包无需执行破坏性操作。第 3 包迁移前须补齐授权及备份依据，隔离验收后更新本记录及 PR 说明。
