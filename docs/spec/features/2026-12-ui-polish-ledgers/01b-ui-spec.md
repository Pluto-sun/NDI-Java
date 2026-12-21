# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线

- 模式 A 已通过闸门 2，负责人点选后的工作树为封板依据。工作树 `2026-12-ui-polish-ledgers`，分支 `feat/2026-12-ui-polish-ledgers`。
- 细调前自检截图，存于主仓 `.orca-artifacts/2026-12-ui-polish-ledgers/ui-preview/{chrome,firefox}-{projects,permissions}-{1920,1280}.png`，共 8 张。
- AC-03～05、12 细调前实测如下，供回归比较，按 Chrome / Firefox 排列。行数为完整可见数据行，权限按各分组累计。主区和文档横溢出均 0px，嵌套 Card 均 0。

| 路由 | 视口 | KPI 与筛选高度占比 | 表头顶部占比 | 行数 |
| --- | --- | --- | --- | --- |
| /projects | 1920×1080 | 9.2% / 9.1% | 24% | 13 |
| /projects | 1440×850 | 11.7% / 11.6% | 30.5% | 9 |
| /projects | 1280×720 | 13.8% / 13.7% | 36% | 7 |
| /admin/permissions | 1920×1080 | 无顶部 KPI 与筛选 | 27.8% | 8 |
| /admin/permissions | 1440×850 | 同上 | 35.4% | 6 |
| /admin/permissions | 1280×720 | 同上 | 41.7% | 6 |

## 2. 冻结样式的前端文件清单（相对 frontend/src）

| 目录 | 文件与职责 |
| --- | --- |
| `shared/ui/` | `LedgerPageShell.tsx` 平面分区与紧凑边距，`FilterForm.tsx` 展开态标记 |
| `shared/ui/` | `KpiStrip.tsx` 统一展示与状态，移除 `ListNationalKpiStrip.tsx`，`ListNationalKpis.tsx` 暂留计收、排产数据适配 |
| `shared/list-columns/` | `PersonalizedTable.tsx` 可选 sticky 和跨可见列的 Table.Summary |
| `features/projects/` | `ProjectsPage.tsx` 标题动作、筛选、刷新与合计，`projectsLedger.css` 响应式布局和数值样式 |
| `features/projects/components/` | `ProjectNationalKpis.tsx` 由 `shared/ui/ProjectNationalKpis.tsx` 迁入，`ProjectColumns.tsx` 编号复制和金额列 |
| `features/admin/` | `RolePermissionsPage.tsx`、`rolePermissions.css` 角色选择及概览，`PermissionMatrix.tsx` 对齐矩阵分组 |

### 2.1 公共壳和指标

- 其余 18 页按业务需要接入 LedgerPageShell 的 compact 模式。上下 10px、左右 14px，分区间距 8px。标题左对齐，业务动作靠右，依次放指标、筛选、反馈或选择提示、表格工具栏及分页。
- 沿用 Layout.Content 独立纵滚，栅格子区允许收缩，宽表只在表内横滚。按 AC-03、04 分别检查宽屏双占比与矮屏末行、分页及固定操作可达性。
- 沿用 Antd 的 colorPrimary、colorPrimaryBg、colorBgContainer、colorBorderSecondary、colorTextSecondary、borderRadius、fontSizeSM/LG。白底细边、无大投影，数值用等宽数字。
- 浅色全国指标按项等分。项目 4 栏各显示项目数（个）和金额（万元），计收和排产各 6 栏，保留各自单位与年度口径。明细过滤不重算全国指标。
- 阶段分布默认折叠且不影响指标。展开后视口 ≥1600px 一行 4 表，其余桌面 2×2，间距 12px。阶段金额表头简写“金额(万)”，占比列 96px，36px 进度条与百分数同行。

### 2.2 筛选栏与响应式规则

- FilterForm 默认最多 4 项，查询、重置、展开同行靠右，横纵间距 12px / 8px。展开使用 ndi-filter-row-expanded，复用 Antd Select、DatePicker，草稿和已生效条件分离。
- 下表为项目页视口宽度规则。其他页面根据实际字段数安排末行动作，避免照搬项目页的跨列数。

| 视口宽度 | 折叠 | 展开 |
| --- | --- | --- |
| <1440px | 4 等分字段＋按内容定宽的动作 | 3 等分 |
| 1440～1599px | 同上 | 4 等分 |
| ≥1600px | 5 等分，末格放动作 | 5 等分，项目页 11 项，末行动作跨 4 格 |

### 2.3 明细与矩阵

- 复用 PersonalizedTable、ListPagination 和 TableActionCell，Table small、sticky 表头、固定右操作列。铺开时按权限最多直出 2 项，余项进更多。加载用 Skeleton，失败原位重试，空结果单独提示。
- 项目名下方显示 12px 次要编号，超长省略并提示全文。Typography.copyable 复制原值，图标默认 #BFBFBF，悬停、键盘聚焦、按下用品牌红，成功态沿用组件反馈。
- 金额列在表头标单位，项目“预计总金额（万元）”宽 144px，表头与数值右对齐，数值不折行。合计行横滚时文字靠左保留 12px。
- 权限左栏 230px，间距 12px，右栏占剩余空间。角色代码单行左对齐，超宽省略并用 title 展示全文，禁止任意断词撑高角色项。角色说明允许自然折行。
- 页面权限矩阵横滚宽度 760px，固定首列占 32%，其余操作列等宽居中。分组保持独立单层 Card，审批表沿用吸顶表头，权限勾选、锁定和保存逻辑不变。

## 3. 界面倒逼的后端数据与接口诉求

- 无新增接口、入参、出参或权限键。AC-10 用“本页合计（当前筛选，本页 N 条）”，N 取本页记录数。仅汇总可加金额或数量，保留单位。项目 totalAmount 逐条按百分之一万元取整后累加还原，空值排除，全空显示破折号，空页不显示合计。
- 细调前两浏览器前两页各 20 条，逐行复算 17,143 与 16,248.7 万元，刷新保留第 2 页。权限仅测试草稿勾选与撤回，未保存。

### TODO(DEV)

- ProjectsPage 保存视图为禁用入口。按账号、路由和版本隔离，补保存、应用、删除、损坏降级及 URL 优先规则（AC-08）。
- 补齐生效标签逐项移除与清空、URL 校验和历史回显，换条件回首页（AC-06、07）。
- 铺开其余 18 页时按 AC-01 登记适用项，将计收、排产请求迁至各 feature，切换两处导入后删除 ListNationalKpis 过渡文件（AC-02），再做同域回归。

## 4. 旧契约废止清单

- 废止旧壳以 Card 包裹筛选及整张主表、子模块再套 Card 的写法。沿用 LedgerPageShell 插槽和单层分区，禁止负边距造成整页横滚。
- 废止 ListNationalKpiStrip、项目独立指标卡及 shared 项目转导出。展示统一走 KpiStrip，项目数据组件从本域直接导入，驾驶舱 Indicators 不参与。
- 废止阶段表默认展开、整组指标收起和固定 2×2。保留 projects-national-kpis，先点“展开阶段分布”再查 4 表。
- 废止无范围、无单位的“合计”、本页冒充全量及未知按零计算。权限等无可加指标的管理表不设合计。
- 废止分散筛选和操作列实现，以及依赖外层 Card、完整动态标题和旧金额表头的断言。改用 projects-filter-form、project-actions-{id}、项目列表分页、列标识和矩阵语义标签。
