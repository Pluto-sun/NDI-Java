# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- 对应需求目录：`docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/`
- 保持 `5c8d6cf` 定稿布局；同 Worktree 单写者，逐切片本地提交。
- 主测试接缝：业务 Service 公开方法；前端格式与构建；最终由独立 QA 验收。
- 全国聚合归属及排产 Scope 按 `01-prd` 负责人口径裁决执行。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 阻塞

## 3. 垂直切片清单

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-03` / `listGewuDeviceArchives`、`beginGewuDeviceArchiveUpload`、`completeGewuDeviceArchiveUpload`、`downloadGewuDeviceArchive`、`deleteGewuDeviceArchive` | 原归档库；已定稿入口 | 设备授权、旧部署授权拒绝、所有者范围保持 | `[v]` |
| `SLICE-02` | 无 | `AC-01`、`AC-02` / `listProjectsWithBenchmark`、`createProjectWithBenchmark`、`updateProjectBenchmark`、`getProjectWithBenchmark`、`getProjectStandardIndustries` | 项目主表/字典；项目表单及列表 | 默认值、导入导出、普通编辑、筛选 | `[v]` |
| `SLICE-03` | `SLICE-02` | `AC-04`、`AC-05`、`AC-07` / `getProjectNationalSummary`、`getRevenueNationalSummary`、`getProductionNationalSummary`、`getRevenueAnnualOverviewWithNationalProvinces`、`getSchedulingAnnualOverview` | 复用项目/计收/排产聚合；列表指标与省分图 | 全国聚合专用授权、明细隔离、补零、失败态 | `[v]` |
| `SLICE-04` | 前序切片 | `AC-06`、`AC-08`、`AC-09`、`AC-10`、`AC-11` | UI 定稿既有文件 | 定点检查、前端构建；交独立 QA 浏览器验收 | `[ ]` |

## 4. 开发自测记录
- `SLICE-01`：`GewuArchiveServiceTest` 先红（设备查看被旧部署授权拒绝），修复后 3 项通过。
- `./mvnw -q test -Dtest=GewuArchiveServiceTest,ApplicationArchitectureTest` 通过。
- `SLICE-02`：项目 Query/Service/字典/导出/Excel 接缝与架构测试 45 项通过；前端 `format:check`、`build` 通过。V84 未执行真实数据库迁移，交 QA 验证。
- `SLICE-03`：全国统计与排产范围先红后绿；全国汇总、Excel 及架构定点 27 项通过；`node tests/cockpit-negative-amounts.test.mjs` 先复现负值被截断，修复后通过；前端 `format:check`、`build` 通过。
- 本任务不运行全量 IT 或完整浏览器 E2E；开发自测不替代独立 QA。
