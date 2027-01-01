# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2027-01-audit-lookup/`
- **最高层测试接缝（理想 1 个）**：`OperationLogService.list/detail/export + GET /api/v1/admin/operation-logs`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 | 无 | AC-01..06 / listOperationLogs, getOperationLog, exportOperationLogs | system_audit_event 只读投影，沿用导出审计 | 码表、检索、导出、单条与批次实时鉴权、失败隔离 | [v] |
| SLICE-02 | 01 | AC-01..05 / 同上 | admin/operationLogs 内 types、api、LogTable、OperationLogsPage、LogFilters | 中文、双 ID、只读分区、未记录、重试和返回定位 | [v] |

- 负责人跳过单独 UI 设计。沿用原业务详情服务和日志权限，逐条独立事务，日志不保存当前值。
- 优先稳定 UUID。仅 PROJECT_CREATED 缺 ID、目标与已记录 projectNo 一致且精确匹配唯一未删商机、创建时间不晚于事件时回查。登录名、可复用编号、任务和批次 ID 不推断关联。历史记录中的批量明细按授权裁剪。
- 本片仅定向纯单测。实际 MySQL 分页、跨省撤权及浏览器回归留后续验收。
