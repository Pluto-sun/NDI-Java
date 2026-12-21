# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-ui-polish-ledgers`（精修包2，来源群：ndi-前端优化）
- **是否涉及界面改动**：是；纯前端，零后端。
- **状态**：闸门1口径已确认；本轮仅更新并本地提交此 PRD，不实现、不 push、不建 PR、不触发下游；由协调人交接 ndi-ui。
- **工作基线**：独立工作树 `2026-12-ui-polish-ledgers`，分支 `feat/2026-12-ui-polish-ledgers`；2026-12-21 起草时 fetch 后本地 main、origin/main 与 HEAD 均为 `900e7a5`，已含包1 `f02734d`。
- **需求证据**：主仓 `.orca-artifacts/backlog/2026-12-ui-polish-ledgers.md`；`.orca-artifacts/ui-full-audit/{audit-report,component-dedup-audit}.md`。
- **证据时效**：审计基线为 `41d5b40`，其旧包编号不作为本期边界；下面缺陷数为历史测量、须在当前基线复验，不代表已复现或已修复。

## A. 界面与交互改动清单

**端别与范围清单（全部路由已确认）**：PC 桌面、浅色联通红商务风，沿用现有本地 Antd 6 与品牌 Token；禁公网 CDN、字体及脚本。

| 范围 | 路由 / 页面 | 本次增量 |
| --- | --- | --- |
| 核心台账 | `/projects`、`/revenue`、`/scheduling`、`/revenue/organizations` | 首屏瘦身、统一 KPI/筛选/表格；项目顶部4张阶段迷你表默认折叠、不占首屏，展开零 Card 套 Card |
| 能力台账 | `/capability/gewu`、`/capability/gewu-devices`、`/capability/agent-reviews`、`/capability/wangwu`、`/capability/agents-live`、`/capability/agents-development` | 同一列表母版、筛选状态和表格能力 |
| 待办与消息 | `/approvals`、`/notifications` | 列表布局与适用的筛选、操作列能力 |
| 系统管理列表 | `/admin/historical-snapshots`、`/admin/reminder-recipients`、`/admin/list-columns`、`/admin/backups`、`/admin/inactivity`、`/admin/reviewer-provinces`、`/admin/permissions`、`/admin/accounts` | 管理表/矩阵布局、筛选与操作能力按页面适用接入，不强造无业务依据的 KPI/合计 |
| 公共组件 | `frontend/src/shared/ui/` 及列表表格适配层 | 唯一 KPI 展示真源、升级已有公共壳；覆盖上述路由内的列表子表，不扩展到详情/弹窗 |

**复用增量**：
- `ListNationalKpiStrip` / `ListNationalKpis` / `ProjectNationalKpis` 展示层收敛为 `shared/ui/KpiStrip.tsx` 唯一实现；数据请求与映射归 `features/{projects,revenue,production}/components/`，shared 不调用业务 API。
- `shared/ui/KpiStrip.tsx` 仅合并上述浅色台账3个旧 KPI 实现；不复用或调整驾驶舱 Indicators，严禁改动包1四大驾驶舱任何文件。
- 升级 `LedgerPageShell` 的极致紧凑标题行、KPI、筛选、标签、工具栏与表格插槽，消除 Card 套 Card；不另造平行页面壳。
- 升级 `FilterForm`：默认仅首行最多4项，更多条件默认折叠；Antd Select/DatePicker，禁原生 select 和 input type=date；显示已生效筛选标签。
- 升级 `TableActionCell`：含多个操作的列表统一最多2个直出操作，其余进更多菜单，沿用权限可见性；操作列固定右侧。
- 复用 `PersonalizedTable` / `ListPagination`，底层统一 Antd Table `size="small"`、sticky 表头、适用文本列 ellipsis（悬停可查看完整值）、关键编号 copyable、局部刷新及 Skeleton。
- 金额/数量列表增加 `Table.Summary`，明确单位、空值与合计范围；无可加总指标的管理表不伪造汇总。

**待销项历史证据**：项目顶部85.8%、督办59.6%、权限46.5%、计收40.3%；项目4处/权限7处 Card 套 Card；项目/计收/排产6px、格物部署1280宽18px整页横溢出。

## B. 功能与业务逻辑清单

- **布局规则**：1920×1080 默认状态，双重计量：①KPI+默认单行筛选区域高度/视口高度；②视口顶端至主表表头上沿距离/视口高度；两项各以≤30%为目标、各以≤35%为硬上限。标题行与KPI极致紧凑，防止标题、工具栏另占高度；准备≥8条数据时首屏自然展示≥8条完整数据行。
- **矮屏规则**：1440×850、1280×720右侧主内容自然纵滚，表尾、分页及操作可达，不靠截断或强行压缩字号达标；不要求矮屏也强塞8行。主区零横滚，宽表只允许表格容器内部横滚，右固定操作列不遮挡内容。
- **筛选规则**：草稿与已生效条件分离；应用后同步 URL、标签、数据，换条件回第一页；标签逐项移除与清空即时生效。刷新、复制链接、浏览器前进后退均回显已生效条件，未知/非法参数安全忽略并提示。
- **Saved Views**：按账号+路由+版本隔离 localStorage，可命名保存、应用、删除；仅存筛选与必要排序，不存业务行数据/凭据；URL 条件优先，不自动以本地视图覆盖分享链接；存储不可用或损坏时降级默认筛选并提示。
- **刷新与加载**：工具栏局部刷新保留筛选、排序、分页和视图；初次/换筛选加载显示 Skeleton，失败可原位重试，空结果显示明确空态，互不误报。
- **合计规则**：零后端，默认“本页合计（当前筛选，本页 N 条）”；只对可加总金额/数量求和，按字段单位显示，空值不计、不把未知当0。本页合计与全国 KPI 分开标注，禁止将分页数据冒充全量；权限矩阵等管理表不强造金额合计。
- **权限与业务规则**：保留现有接口、权限键、组织 Scope、认定/审批与导入导出语义；全国 KPI 仍沿用既有当年全国口径，不随明细筛选伪造重算。URL/Saved Views 不得扩大可见范围。
- **现状抽查**：git grep 显示 LedgerPageShell/FilterForm/TableActionCell 分别命中19/10/12个文件（含定义，非页面数）；只抽查这两个公共壳与 ProjectsPage，后者仍从 ListNationalKpis 引入 ProjectNationalKpis，默认展示 KPI；上述为复用依据而非全站运行验收。
- **闸门1确认口径**：上述全部路由纳入；模式A唯一代表页为 `/projects` 与 `/admin/permissions`，分别销项4处与7处Card套Card；项目阶段迷你表默认折叠；双重计量各≤35%；默认本页合计，零后端。
- **交接顺序**：由协调人交接，`ndi-ui` 采用模式A，直改真实公共壳及唯一两个代表页 `/projects` 与 `/admin/permissions`（4处与7处Card套Card）。使用 `frontend-design`、`frontend-react-standards` 检查，格式与构建通过后由负责人本地终端启动5174点选。
- **UI封板**：负责人点选确认后生成 `01b-ui-spec.md`，附旧契约废止清单（旧 KPI 实现/转导出、顶部迷你表默认展开、分散筛选/操作列及受影响测试选择器的替代契约），封板 commit；不得静默破坏深链接、权限与既有业务契约。
- **后续开发与QA**：封板后 `ndi-developer` 将全站其余列表同步母版，并做同域 E2E 定向预检；最后 `ndi-qa` 验收。截图与 trace 仅放主仓 `.orca-artifacts/2026-12-ui-polish-ledgers/`，不入库；本轮不启动上述流程。

## C. 业务验收标准（AC）

- [ ] `AC-01`：范围表所有列表逐页登记适用能力/不适用理由；不新增后端、迁移、权限键与公网资源，既有授权范围和业务动作保持正确。
- [ ] `AC-02`：三个旧 KPI 展示实现与并行转导出退出使用，浅色台账唯一展示真源为 shared/ui/KpiStrip；业务 API 仅在各 feature 数据组件，现有 KPI 数值、年度、全国口径正确；包1四大驾驶舱文件零改动。
- [ ] `AC-03`：1920×1080、100%缩放、默认筛选折叠、无临时提示时，逐列表记录 KPI+筛选占比和表头顶部占比，均目标≤30%、硬上限≤35%；数据≥8条时完整可见≥8行，不能用截图裁切或隐藏表头达标。
- [ ] `AC-04`：1440×850及1280×720，右侧主内容可自然纵滚至最后一行及分页；主内容与document的scrollWidth≤clientWidth，宽表横滚限定表内，操作列和主按钮完整可达，销项历史6px/18px溢出。
- [ ] `AC-05`：列表内容区 `.ant-card .ant-card` 命中为0，销项项目4处与权限7处；阶段迷你表默认折叠、不占项目首屏，展开后仍无Card嵌套，权限矩阵勾选/保存语义不变。
- [ ] `AC-06`：所有有筛选的列表默认首行≤4项，多余默认折叠；无原生select/type=date；展开、搜索、重置可用，已生效标签可逐个移除及一键清空，移除后数据和页码正确更新。
- [ ] `AC-07`：至少以月份+多选+文本组合筛选验证 URL 分享、刷新、前进/后退回显；应用/移除/清空均同步URL与列表；非法参数无崩溃，不改变账号可见范围。
- [ ] `AC-08`：Saved Views 保存后重载可恢复并应用，支持删除；跨账号/路由不串用；显式URL优先，损坏或不可用localStorage可降级且列表可继续使用。
- [ ] `AC-09`：统一 Antd Table small、sticky表头、文本ellipsis完整提示；宽表内部横滚时右操作列固定且可点击，多个操作复用TableActionCell，最多2个直出、其余更多，越权操作不出现。
- [ ] `AC-10`：项目号/合同号等存在的关键编号可一键复制原始完整值并反馈；金额/数量Table.Summary默认标注“本页合计（当前筛选，本页 N 条）”，按明确单位及范围计算，以手工样本核对本页合计、空值与分页切换，不以本页合计冒充全国或全筛选合计。
- [ ] `AC-11`：初次加载和换筛选有Skeleton，空态、错误重试可区分；局部刷新不整页重载，保留已生效筛选、排序与分页，无布局横溢出。
- [ ] `AC-12`：Chrome与Firefox分别在1920×1080、1440×850、1280×720完成全部范围页几何检查及代表交互回归；本地固定上述六组合为验收范围，Edge不阻断。记录占比、可见行数、嵌套数与横溢出像素证据。
- [ ] `AC-13`：UI按模式A完成公共壳与唯一两个代表页/projects及/admin/permissions、frontend-design/frontend-react-standards检查及format:check/build，负责人本地5174点选确认；01b附旧契约废止清单后封板，再开发其余列表、同域E2E预检、QA，顺序不得跳过。

## D. 本期不做（Out of Scope）

- 包3：详情抽屉原地编辑、新建/编辑弹窗与表单、导入向导表单精修；不重构详情/弹窗壳，不扩到账号设置、登录/本地选人页。
- Ctrl/Cmd+K、包1四大驾驶舱任何文件改动（含Indicators复用、布局与地图重设计）、后端/API/表结构/安全或授权规则调整、移动端、大规模历史重构。
- 本轮仅更新并本地commit此PRD；不改代码、不push、不创建PR、不发起或重复交接下游任务。
