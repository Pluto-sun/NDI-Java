# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-cockpit-upgrade/`
- **最高层测试接缝（理想 1 个）**：PC 四舱顶栏选省 → 核对同批 GET 和页面结果 → 刷新 → 恢复默认。计收追加同省切产品。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 后端整包 | 无 | AC-02、AC-03、AC-04、AC-06、AC-07，见下方全部操作 | organization_province、商机及快照/动态、revenue_entry、digital_product_mapping、formal_project、production_plan、intelligence_capability、intelligence_token | 纯测 + 四域 HTTP/MySQL IT | [ ] |
| SLICE-02 前端与静态 E2E 整包 | SLICE-01 | AC-01、AC-02、AC-03、AC-04、AC-05、AC-06、AC-07、AC-08，见下方主链 | 01b §2 七处 TODO(DEV)、共享请求层及既有驾驶舱规格 | 纯测 + 固定响应与时钟的浏览器断言 | [ ] |

### SLICE-01 接口落点与验证
- 按 02 实际 Controller 路径接入。共享只读省名解析及校验，业务域提供本舱授权。保留原 Scope，另传绑定参数，不以单省 Scope 替换地市或多角色权限。无 DDL。
- 商机主链 `getProjectDashboard`、`getDashboardActivities`。ProjectDashboardService 的分区、月度实时/快照/补录和人员补全分别验证，跨省新动态占满窗口仍能返回本省动态。
- 同域聚合 `getRecentActivities`、`getWorkbenchOverview`、`getWorkbenchBreakdown`、`getWorkbenchMap`、`getWorkbenchHistory`、`getWorkbenchTrend`、`getWorkbenchStageTrend`、`getWorkbenchAttribution` 同步收窄。回归冲突筛选、空月与数组兼容。
- 计收主链 `getRevenueCockpit`，兼容 `getRevenueAnnualOverview`。RevenueMapper.annualRecognitions 补 source_fields 产品名称与原始元，保留 JSON null 语义。通过 formal 公开接口复用分类及一次性字典快照，不跨模块直连内部 Mapper。
- RevenueAnnualOverviewService 区分默认全国例外与显式交集。FormalGewuReport 过滤合同及冲突明细。验证来源/归属异省、组织桶、地市同行不同市、未归属、全国列表接口不变。
- `getSchedulingOverview` 在 ProductionPlanMapper 和 RevenueSchedulingReport 两路同时过滤，覆盖组织映射、独立计数 SQL、补零及环比。勿调用 nationalForProduction。
- `getWangwuCockpit` 在 WangwuCockpitMapper 入参限省，验证跨省同客户去重、部署与 Token 汇总、空榜。
- 无 Spring JUnit 对照分类函数测字典反向覆盖、禁用、名称兜底、空分类、负数冲销及高精度。授权纯测含多省叠加额外地市、无授权、无业务行。
- 在 OpportunityIT、RevenueIT、ProductionPlanIT、CapabilityIT 现有域加 Nested 场景。逐入口比较缺省基线、授权省命中和空集，断言非法/重复 400、越权/撤权 403 无数据。回归 ApplicationArchitectureTest。

### SLICE-02 主链与静态 E2E
- WorkbenchPage 同批调用商机两项主链，RevenueCockpit、SchedulingCockpit、WangwuCockpit 分别调用对应主链。排产以 02 为准，勿新增 01b 中的排产别名。
- useProvinceScope 首次从主响应取授权，单项先锁定再显式重查，期间不绘制缺省全国结果。切舱/换账号清空重新初始化，禁止本地名单兜底。无授权、撤权或失败清除失效数据并提示，不自动降级为全国。
- 请求键含账号、舱、省及原条件，切省取消或丢弃旧批次，动态与分区不可混省。模拟慢响应、手动刷新、推进 30 分钟，核对全部请求及展示，切回全部确认省参消失。
- annualOverview.ts 与 NationalRevenueBarChart 取消占位推算。纯测十进制比较、同额、负值、零柱与舍入边界。产品切换不请求、不改地图和其他卡片，省切换及刷新保留产品。
- 按 01b 的 testid 固定全国、多省、单省、地市响应，核对搜索、禁选、切舱、31→1→31、全产品 Tooltip 与合计、万元、下钻权限和 UUID、年度条件。商机地图仍不可下钻。
- 四路由各验 1440×850、1440×1000，断言返回按钮移除、顶栏无遮挡、舞台比例及滚动、控制台与外链，外部格物保持原状。静态桩不替代真实授权 IT 与后续 SESSION 验收。
- 两包各自同步 scripts/test_registry.py。后续开发按域核对门禁，涉及权限路径按 AGENTS §7 留证，QA 另做真实联调与桌面矩阵。
