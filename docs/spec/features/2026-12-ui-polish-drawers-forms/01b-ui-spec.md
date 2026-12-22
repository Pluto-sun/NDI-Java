# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：feat-2026-12-ui-polish-drawers-forms / feat/2026-12-ui-polish-drawers-forms，43a97bf，Gate 2 已获负责人确认。
- **定稿截图路径（本地归档，不入 Git）**：主仓 .orca-artifacts/2026-12-ui-polish-drawers-forms/ui-preview/，grid.png 按行对应 view、edit、first、modify 四张 1280×720 原图，metrics.txt 为几何记录。
- 点验使用 127.0.0.1:5174 连接本机 8080，预览已停止。广东省分填报人进入 /projects?coCreationBenchmark=false&page=1，首行详情 → 编辑普通信息。
- 广东接口人（演示）进入 /revenue?state=UNRECOGNIZED 或 /revenue?category=数字化&state=RECOGNIZED，列表点认定或详情内点首次认定、修改认定。

## 2. 冻结样式的前端文件清单（相对 frontend/src）

- shared/ui/OverlayShell.tsx、overlay.css 提供 DetailDrawerShell、FormModalShell、OverlayActions、FormFooter、FieldGroup、useDirtyFormGuard。输入层禁遮罩退出，取消、关闭、Esc 共用退出保护，提交中禁止退出。
- app/theme.ts 统一 Form 标签字号、颜色和间距。shared/ui/FormSection.tsx 统一分组标题、说明及动态六列栅格，shared/ui/Select.tsx 仅在薄壳内提供默认占位。
- 宽层 860–960px，短字段三列，名称两列。按余数收成双列，只有多行文本跨整行。中层 640–720px 双列。字段间距 12px，标签底距 4px，分组细线，正文按需纵滚，操作区独立固定。
- shared/ui/LedgerRouteModal.tsx 保留背景、查询和返回路径，三个新建入口共用 960px 弹窗。features/capabilities/CapabilityRoute.tsx 统一六个能力详情的标题动作与 960px 抽屉，导入旁路不变。
- shared/list-columns/PersonalizedTable.tsx、shared/ui/ledgerFilters.ts 区分默认空态与筛选无匹配，后者可重置。StatusTag 成功绿、处理中蓝、待办橙、失败红、停用灰，保留状态文字。
- app/App.tsx 保留首轮展开时折叠按钮下增 14px，折叠后恢复。浅色沿用 ndiTheme，驾驶舱不覆盖。

### PRD A 表逐项核对（源码覆盖，以下省略 features/ 与 .tsx）

| 路由 | 详情及编辑 | 独立输入层 |
|---|---|---|
| /projects | projects/ProjectDetailPage、ProjectProfileForm、components/ProjectOverviewTab、ProjectProgressTab。普通信息原位编辑，进展有草稿或更正时显示底栏操作 | /new → CreateProjectPage，ProjectPeoplePanel、ProjectRequests、MajorChangeForm、components/ProjectExportModal |
| /scheduling | production/ProductionDetailPage 原位切换 | /new 共用 PlanForm、components/PlanAmountsCard |
| /revenue | revenue/RevenueDetailPage、RevenueSourceForm，编辑期间锁定来源页签 | /new → CreateRevenuePage，共用 RevenueFieldsForm。列表与详情复用 components/RecognitionFormModal |
| /revenue/organizations | 行配置 | RevenueOrganizationsPage 归属省份 |
| /approvals、/notifications | approvals/ApprovalDetailPage 只保留原有决策 | shared/approval/ApprovalDecisionDialog、shared/projects/components/InactivityNoticeCard 转发 |
| /capability/gewu、gewu-devices | capabilities/GewuDeploymentDetailPage、GewuDeviceDetailPage 主记录原位编辑 | DeploymentEditor、DeviceEditor 兼顾父部署子明细，GewuArchiveUpload、ArchiveQueue 上传 |
| /capability/wangwu、agents-live、agents-development | RecordDetail、RecordEditor 共用详情与编辑 | 按业务命名新增与保存操作，TokenPanel 月度与截图、PromoteLiveModal 转上线 |
| /capability/agent-reviews | ReviewDetail、ApplicationForm | ReviewList 新增，ReviewDecision 完成或退回 |
| /admin/accounts | admin/AccountsPage、AccountEditor 新建与编辑共用 720px 抽屉 | PasswordResetForm |
| /admin/reminder-recipients、reviewer-provinces | 行配置 | ReminderRecipientsPage、ReviewerProvincesPage 配置与交接 |
| /account | 个人设置页保留 | auth/LoginNameDialog、AccountSettingsPage 登录账号与密码 |
| /admin/permissions、backups、historical-snapshots、list-columns、inactivity | 保留页内配置及只读列表 | 纯确认不套表单壳 |

## 3. 界面倒逼的后端数据与接口诉求
- **新增/变更查询入参**：无。沿用现有权限、客户端和版本号。
- **新增/变更出参字段与枚举**：无。
- **新增按钮与交互动作**：编辑普通信息、取消、保存，脏退出确认，认定继续复用审核流程。

## 4. 旧契约废止清单
- 废止新建路由旧 Modal、1120px 能力抽屉、设备主记录二次弹窗、详情操作全部堆底的约定。列表与深链路径不变。
- 废止表单内 sticky 操作条、正文末尾提交按钮及依赖表单子节点定位按钮的选择器。底栏通过 form 属性提交，校验保留在原表单。
- 废止名称单行通栏、短字段固定双列、分组套边框、灰底标签和各自拼写的筛选空态。首轮 grid.png 仅作交互参考，来源编辑参见 dense-grid.png，表单定稿见 standard-wide-grid.png 和 standard-compact-grid.png。
- 保留删除、确认、附件和截图预览、顶栏消息、专用阻塞窗。旧 shared/ui/Modal 仅余 RolePermissionsPage 两处、BackupsPage 一处确认，Dev 迁清引用再删。10 个 Excel 导入向导及月度分支不变。

## 5. 点验与后续清单
- 定稿核查新增计收、格物部署、开发中与已上线智能体、万悟部署，1920×1080 和 1280×720 共十组，横溢和行尾差均为零，底栏位置稳定。standard-metrics.json、standard-interaction.txt 与 standard-report.md 归档在上述目录。
- 本轮 Chrome LOCAL_ACTOR 在 5174 验证 /revenue/new 及 /revenue?state=UNRECOGNIZED → 首行详情 → 修改来源信息。dense-grid.png 上下为 1920×1080、1280×720，左右为新增与来源编辑。原图 dense-{new,edit}-{1920,1280}.png。
- dense-metrics.json 记录四组横溢 0、展开选填后正文单滚及滚动前后底栏坐标不变。取消后继续编辑保值，Esc 放弃退出。dense-projects.txt、dense-capabilities.txt 为 1280×720 定向补查，非全站验收。
- 未向日常库提交。待补权限、真实成功及失败、无候选人、设备非空、浏览器返回与精确滚动恢复、SESSION、Firefox。公共保护按输入事件判脏，改回原值、自定义控件和草稿恢复需 Dev 补值比较。
- Gate 2 后 Dev 首切片按 PRD B、AC-04 治理脚本、验证技能、集测基类和根规范，MySQL 512m、MinIO 256m tmpfs，--rm 与 docker rm -fv，核查正常和异常无遗留卷。
- AC-14 根路径和登录默认项目列表，无权回退首个可见业务台账，深链与查询优先。AC-15 五驾驶舱复用 ndi-cockpit-tab 并 focus，同源不加 noopener。AC-16 仅首次按最终路由展开分组，此后尊重手动选择。
- Dev 接续浏览器返回保护、旧 Modal 清理及分片 E2E 同步，QA 按 AC-08 至 AC-13 补验。本轮仅本地提交，不推送、不转交。
