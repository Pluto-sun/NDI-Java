# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- 对应需求：本目录 01-prd AC-01～13、01b-ui-spec 第 2～4 节；基线 5de4de4。
- 主接缝：PC 台账 URL → 应用筛选 → 数据/标签/分页；保存视图仅持久化白名单筛选。
- 无增量 API、DDL、权限键；不改四驾驶舱、Indicators、包3、命令面板及封板视觉文件。
- 视觉沿用白底、联通红 #D61F26、布局底 #F5F6F8、细边 #EAECEF、次文 #666；系统字体和既有 Token。
- 左对齐紧凑标题 → 全国 KPI → 单行筛选 → 标签/视图工具 → 表格 → 分页，无嵌套 Card。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单
| 切片 | 依赖 | AC | 页面/文件 | 最低成本自测 | 状态 |
| --- | --- | --- | --- | --- | --- |
| SLICE-01 核心经营 | 无 | 01～11、13 | /revenue、/scheduling；shared/ui 筛选状态/视图；各域 KPI 数据适配 | 纯函数 URL/存储隔离/合计定点测试；格式、构建；更新既有经营 E2E，不运行浏览器 | [v] |
| SLICE-02 能力 | 01 | 01、03～11 | /capability/gewu、/capability/gewu-devices、/capability/agent-reviews、/capability/wangwu、/capability/agents-live、/capability/agents-development | 复用状态契约，按页面加最小字段/动作断言；格式、构建 | [v] |
| SLICE-03 待办与管理 | 02 | 01、03～11 | /revenue/organizations、/approvals、/notifications、/admin/historical-snapshots、/admin/reminder-recipients、/admin/list-columns、/admin/backups、/admin/inactivity、/admin/reviewer-provinces、/admin/accounts | URL/刷新及既有业务定点断言；格式、构建 | [v] |

## 4. 页面适用登记
| 页面 | KPI / 合计 | 筛选、视图、刷新与操作 |
| --- | --- | --- |
| /revenue | 全国六项 / 本页金额（元） | 月份、多选、文本；保留认定与导出 |
| /scheduling | 全国六项 / 本页金额（万元） | 月份、多选、文本；保留导入、删除 |
| /capability/gewu | 沿用业务指标 / 可加数量 | 部署筛选与权限操作 |
| /capability/gewu-devices | 沿用业务指标 / 可加数量 | 设备筛选与权限操作 |
| /capability/agent-reviews | 无新增 KPI / 无可加指标不合计 | 评审筛选与审批 |
| /capability/wangwu | 沿用业务指标 / 可加数量 | 部署筛选与权限操作 |
| /capability/agents-live | 沿用业务指标 / Token 可加项 | 月份与智能体筛选 |
| /capability/agents-development | 无新增 KPI / 可加数量 | 保留转上线 |
| /revenue/organizations | 无 / 无 | 组织查询与归属操作 |
| /approvals | 无 / 无 | 保留分组及审批深链 |
| /notifications | 无 / 无 | 消息过滤、已读、跳转 |
| /admin/historical-snapshots | 无 / 可加金额 | 历史筛选与导入 |
| /admin/reminder-recipients | 无 / 无 | 收件人配置，无筛选则不造视图 |
| /admin/list-columns | 无 / 无 | 列配置，无筛选则不造视图 |
| /admin/backups | 无 / 无 | 备份任务、刷新 |
| /admin/inactivity | 无 / 无 | 督办筛选与操作 |
| /admin/reviewer-provinces | 无 / 无 | 审核人分配 |
| /admin/accounts | 无 / 无 | 账号过滤与权限操作 |
- 两个样板 /projects、/admin/permissions 不改变视觉；项目保存视图与标签功能接续 SLICE-03，权限矩阵不造合计。

## 5. 增量契约与接续
- 共享状态工具接受各页面白名单/值校验；非法参数丢弃并提示，保留已知分页；应用条件、删标签及清空回首页。
- Saved Views key 隔离账号、路由、版本；只存筛选，显式应用才改 URL；损坏与不可用存储提示降级，不自动覆盖 URL。
- SLICE-01 将计收/排产数据组件迁入本 feature，删除 shared/ui/ListNationalKpis.tsx，不留转导出。
- 既有 data-testid、业务 E2E 与按浏览器隔离的种子保留；旧顶部指标/容器断言按 01b 第4节替代。
- 各片只静默定点单测、静态检查、格式及构建；不跑浏览器、全量集成。
- 三片完成后协调人另派单主浏览器预检，再交 ndi-qa 按 AC-12 六组合验收；未经运行不标视觉通过。
- 每片本地提交后交接 SHA、检查与余片；禁止 push、PR、合并。

- SLICE-01 自测：Node 定点 5/5（含旧逗号参数、大额分币精度），format:check/build；E2E 仅更新与静态枚举，未浏览器运行。

- SLICE-02 自测：Node 定点 7/7、format:check/build；六页 URL/保存视图/刷新 E2E 与既有健康检查同步，仅静态枚举，未运行浏览器。
- 能力合计：格物部署/设备汇总本页可加数量；万悟/智能体仅本页记录数，Token 月历史不在列表响应中，不推算；评审无合计。
- 后续预检：六页各 ≥8 行、双占比、三尺寸纵滚/表内横滚、固定动作；六页视图、标签/历史回显、损坏存储；保留转上线/评审/导入与组织权限回归。

- SLICE-03 自测：Node 定点10/10（日期非法值及空筛选先红后绿）、format:check/build、文档预算；E2E仅静态枚举，未运行浏览器。
- 已接入组织、审批、消息、七管理页及项目样板；备份无业务筛选、列配置为编辑器，仅刷新不造保存视图；管理表不造合计，补录月表合计条目数/万元。
- 待收尾预检：上述11页及审批/消息所有业务分组的刷新、URL/视图/标签/历史回显、存储损坏；三尺寸几何、首屏8行、矮屏纵滚、固定操作、阶段迷你表展开零嵌套，仍未视觉验收。
