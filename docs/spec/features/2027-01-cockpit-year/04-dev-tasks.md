# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2027-01-cockpit-year/`
- **最高层测试接缝（理想 1 个）**：两舱 GET 与台账 GET。纯测覆盖年度窗口、聚合及下钻，隔离 SQL 由 QA 验证。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 | 无 | AC-01、AC-02、AC-05 / revenueAnnual、revenueAnnualAlias | revenue_entry、formal_project、RevenueCockpit.tsx | 跨年、非法年份、签约、全国与选省 | [ ] |
| SLICE-02 | SLICE-01 | AC-01、AC-03～05 / wangwuAnnual | intelligence_capability、intelligence_token、WangwuCockpit.tsx | 日期独立、跨年用量、存量、空态 | [ ] |
| SLICE-03 | SLICE-02 | AC-04、AC-05 / liveList、developmentList、liveExport、developmentExport | 同上、IntelligencePages.tsx | 下钻与导出同条件、权限、刷新竞态 | [ ] |
| SLICE-04 | SLICE-03 | AC-01、AC-02、AC-04 / revenueDashboard、liveDashboard、developmentDashboard、deploymentDashboard | 同上，兼容旧聚合接口 | 旧区间、当年默认、存量 | [ ] |

复用现有表及索引，无增量 DDL。列表全国汇总仍固定当年。
