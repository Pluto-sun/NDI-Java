# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-revenue-admin-delete-and-precision/`
- **最高层测试接缝（理想 1 个）**：`PC /revenue → RevenueIT`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 | 无 | AC-01～03 previewRevenueDeletion / deleteFilteredRevenue | revenue_entry、request、history、notification、RevenueListPage | 拒绝、漂移、分类清理和重导 | [ ] |
| SLICE-02 | SLICE-01 | AC-04～05 createRevenue / recognizeRevenue / listRevenue / exportRevenue | revenue_entry、审批 JSON、RevenueFieldsForm、RevenueNationalKpis | 精度边界与汇总 | [ ] |
