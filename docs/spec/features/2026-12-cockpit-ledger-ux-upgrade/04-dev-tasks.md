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
| `SLICE-04` | 前序切片 | `AC-06`、`AC-08`、`AC-09`、`AC-10`、`AC-11` | UI 定稿既有文件 | 源码核对与前端构建完成；交独立 QA 浏览器验收 | `[v]` |

## 4. 开发自测记录
- `SLICE-01`：`GewuArchiveServiceTest` 先红（设备查看被旧部署授权拒绝），修复后 3 项通过。
- `./mvnw -q test -Dtest=GewuArchiveServiceTest,ApplicationArchitectureTest` 通过。
- `SLICE-02`：项目 Query/Service/字典/导出/Excel 接缝与架构测试 45 项通过；前端 `format:check`、`build` 通过。V84 未执行真实数据库迁移，交 QA 验证。
- `SLICE-03`：全国统计与排产范围先红后绿；全国汇总、Excel 及架构定点 27 项通过；`node tests/cockpit-negative-amounts.test.mjs` 先复现负值被截断，修复后通过；前端 `format:check`、`build` 通过。
- 本任务不运行全量 IT 或完整浏览器 E2E；开发自测不替代独立 QA。

## 5. QA 交接与 AC 覆盖
- 本地提交：`36f8c99`（SLICE-01）、`fce61b6`（SLICE-02）、`928ae17`（SLICE-03）；SLICE-04 为本交接提交。
- `AC-01/02`：实体/请求/查询/普通编辑/导入导出/列配置与 UI 字段贯通；V84 保留旧字典行但停用，存量项目统一其他，历史快照不更新。九项代码 P01～P09，默认 P09。
- `AC-03`：前端定稿入口已在设备明细；后端五项归档操作均对齐设备权限，所有者和管理员约束保留。
- `AC-04/05/07`：三列表全国汇总独立授权；计收补 nationalProvinces；排产按 year 年度查询、保持 Scope，31 省补零并按计收降序；有映射归省，无映射仅入全国总额，保留负金额。
- `AC-06/08/09/10/11`：保留 UI 定稿的缩放滚动、深色滚动条、港澳台静默轮廓、业务浮窗、全宽与高级分析下线；仅源码核对，真实浏览器效果交 QA。
- 已执行后端命令：`./mvnw -q test -Dtest=GewuArchiveServiceTest,ApplicationArchitectureTest`；`./mvnw -q test -Dtest=ProjectQueryTest,ProjectServiceTest,ProjectContextServiceTest,ProjectExportFieldTest,ProjectCsvWriterTest,ProjectExportRowServiceTest,ProjectImportWorkbookWriterTest,ProjectExcelReaderTest,ApplicationArchitectureTest`；`./mvnw -q test -Dtest=RevenueNationalSummaryTest,SchedulingOverviewServiceTest,ProjectNationalSummaryTest,ProjectExcelReaderTest,ProjectImportWorkbookWriterTest,ApplicationArchitectureTest`；列目录补齐后再次定点 `ApplicationArchitectureTest`，均通过。
- 已执行前端命令：`cd frontend && npm run format:check && npm run build`；`node tests/cockpit-negative-amounts.test.mjs`，均通过。既有 Vite 大包体积提示为警告，不影响构建。
- 机械检查：`git diff --check` 通过；OpenAPI YAML 可解析、18 个 operationId 唯一；文档预算通过。
- 高危初筛：`HIGH_RISK=YES`，命中增量 schema、V84 DDL；另有归档权限键迁移及全国聚合授权例外，须负责人确认。
- 未自行 push、合入、清理 Worktree；未运行全量 IT、完整浏览器 E2E或生产部署；当前没有实现阻塞，独立 QA 尚未执行。
- QA 优先验证：真实 MySQL 执行 V84 后九项字典、存量回填与快照保留；缺列/未映射/空白导入默认值及失败行修正；共创字段单独编辑与乐观锁；新列可配置、导出跟随筛选。
- QA 权限验证：只有列表查看权、没有驾驶舱权的非全国账号可见全国指标，明细/导出仍受限；排产驾驶舱仍按该账号 Scope；非省分金额不强归省；格物设备编辑用户可上传、部署编辑独享用户被拒绝。
- QA 浏览器验证：SESSION 模式及 1920/1280 桌面视口、31 省标签与排序、负值及零分母、浮窗深链接/关闭返回、地图静默区域、驾驶舱滚动；失败网络显示提示，不残留示例指标。
- 请协调者调 `ndi-qa` 独立验收；截图/trace 写主仓库 `.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/`，不入 Git。

## 6. QA 首轮返工（两片串行，保留 05 原始验收报告）
- 前端片：P1-1 五类导入改为路由背景+向导单一 Modal，关闭仍等待暂存，项目回退 `/projects`；P1-2 当前字典/标签、年度过滤、下线入口与经营总览轮询用例对齐，保留权限、并发、防迟到响应、视口、排序及提示覆盖；P2-2 参考图 02 使用全称，恢复通栏省名全称并限制长标签的文字宽度，其他样式不变。
- 前端证据：`node tests/import-route-modal.test.mjs`、`node tests/cockpit-negative-amounts.test.mjs` 均先红后绿；`format:check`、`build` 通过；Playwright 仅 `--list`，LOCAL_ACTOR 154 项/SESSION 25 项收集成功，未宣称浏览器通过。
- 后端片：待处理 P1-3 集成测试旧夹具与 P2-1 缺年份错误状态，另同步 P2-2 省分全称接口；不执行全量 IT 或完整浏览器 E2E。
- 证据限制：主仓未发现 `ui-preview/`，现有 `refs/02-scheduling-cockpit-layout.jpg` 明确显示“广东省”等全称；Edge 未安装，未擅自安装；V84 覆盖风险保持待负责人确认。
