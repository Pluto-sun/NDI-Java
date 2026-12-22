# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-ui-polish-drawers-forms`
- **是否涉及界面改动**：是，PC 桌面，Gate 1 已确认，需求冻结。
- 基线为 origin/main `d3c247834aec0cfbe75faa76e53a1444d6b00c55`。核对根 AGENTS.md、docs/spec/baseline 下 00-client-repo-map.md、system-map.md。入口以本版源码为准。
- 主仓 .orca-artifacts 下 backlog/2026-12-ui-polish-drawers-forms.md、ui-full-audit/audit-report.md §2.4–2.5、component-dedup-audit.md S1–3/B7 提供问题线索。旧报表含导入、旧宽度与旧壳命名，执行本次冻结范围。

## A. 界面与交互改动清单
- **端别与路由**：以下均相对 frontend/src。用 git grep 统计 app/{routes,capabilityRoutes,adminRoutes}.tsx 的 path= 各 21、12、10 行，含动态模板与跳转。下表“详情”均指列表路径追加 /:id，“新建路由”追加 /new。行号指对应同名 tsx 文件。
- **分类**：详情整页需转抽屉 0，已有详情抽屉 10（4 个直接 DetailDrawer + 6 个 CapabilityRoute），另有账号新建/编辑抽屉 1。新建路由弹窗 3。设备子明细查看为局部弹窗，不重复计详情深链。
- **弹窗口径**：git grep 在 src 非测试 tsx 统计 JSX 开标签。AppModal 35 处扣除 ImportRowDialog、ImportWizardModal、ImportWizardPage 各 1 后余 32（能力 18、项目含督办及导出 6、计收 3、个人 2、排产/审批共用决策/批删各 1）。含预览、确认和备用分支，不等于 32 个独立表单。
- 旧 shared/ui/Modal 在管理 5 页共 6 个调用点（输入 3、确认 3）及 LedgerRouteModal 1 个回退点（承载上述 3 个新建路由）。以下按业务合并复用入口，确认和只读预览不强套表单壳。

|模块及列表路径|查看、编辑与迁移|新增、编辑弹窗与共用证据|
|---|---|---|
|项目 /projects|routes:197–245，ProjectsPage:296 → ProjectDetailPage:85，概览普通信息 ProjectProfileForm:118 由二次弹窗改抽屉原位编辑，保留进展、资料、审计及原权限|新建路由 CreateProjectPage。负责人 ProjectPeoplePanel:154、阶段推进 ProjectRequests:224、重大变更 MajorChangeForm:130 分别保留独立任务。ProjectExportModal:29 保留导出|
|排产 /scheduling|routes:148–191，ProductionListPage:292 按可写性编辑或详情，ProductionDetailPage:95 原位编辑|新建路由，复用排产字段和校验，列表删除确认 :228|
|计收 /revenue|routes:100–144，RevenueListPage:287 → RevenueDetailPage:161，来源原位编辑 RevenueSourceForm:120 的弹窗分支不另开|新建路由。列表 :227 与详情 :275 复用 RecognitionFormModal 首次/修改认定，:288 复用 ApprovalDecisionDialog|
|计收组织 /revenue/organizations|组织行配置，无详情路由|RevenueOrganizationsPage:221 配置归属省份|
|审批 /approvals|routes:254–284，ApprovalDetailPage:135 查看及按权通过、驳回（意见必填）等原有决策，不提供业务资料编辑|:265 撤销复用 ApprovalDecisionDialog，无新建|
|通知 /notifications|NotificationsPage:131 督办卡，保留既有跳转|InactivityNoticeCard:137 转发督办，与顶栏消息窗隔离|
|格物 /capability/gewu|capabilityRoutes:151–216，GewuDeploymentDetailPage:43 原位编辑|GewuDeployments:257 复用 DeploymentEditor 新增。详情 :74 内 GewuDeviceDetails:142–221 子记录查看、增改、删除|
|设备 /capability/gewu-devices|GewuDevicesPage:144 → GewuDeviceDetailPage:95，编辑明细复用 DeviceEditor，主记录改为原位|DeviceEditor:25 同时承接父部署下新增/修改。GewuArchiveUpload:153 上传压缩包与删除确认独立于向导|
|万悟 /capability/wangwu|capabilityRoutes:73–130，RecordDetail:47–59 查看转编辑|RecordList:236 与详情共用 RecordEditor，:138 新增弹窗。下两行共用此列表、详情、编辑器|
|已上线 /capability/agents-live|同万悟，另有月度记录|TokenPanel:161/244/287 月度新增与编辑同窗、截图上传和预览|
|开发中 /capability/agents-development|同万悟，保留完成状态与双权限门槛|RecordList:131 和 RecordDetail:32 共用 PromoteLiveModal 转上线|
|评审 /capability/agent-reviews|capabilityRoutes:43–70，ReviewDetail:52/88 编辑申请|ReviewList:293 新增与编辑复用 ApplicationForm，ReviewDecision:28 完成/退回，列表与详情共用草稿删除确认，详情 :215 提交确认|
|账号 /admin/accounts|adminRoutes:96，AccountsPage:246 新建与编辑共用 AccountEditor 抽屉|:264 设置账号密码|
|督办 /admin/reminder-recipients|adminRoutes:63，按行配置|ReminderRecipientsPage:179 接收人|
|接口人 /admin/reviewer-provinces|adminRoutes:86，按行配置或交接|ReviewerProvincesPage:163 两模式同窗|
|权限 /admin/permissions、备份 /admin/backups|adminRoutes:91/73，保留页内权限编辑和备份列表|RolePermissionsPage:243/273 恢复默认、脏切换，BackupsPage:200 完整备份确认|
|历史 /admin/historical-snapshots、列 /admin/list-columns、督办 /admin/inactivity|adminRoutes:49/68/81，未命中独立详情或增改浮层|保留页面配置和列表行为|
|个人 /account|adminRoutes:108，保留整页设置|LoginNameDialog:16 修改登录账号、AccountSettingsPage:171 修改密码，保留重新登录|

- 跨域 CapabilityAttachments:143/171 预览与删除、useBatchDelete:127 确认沿用 AppModal；旧 Modal 在范围内清空引用再删，保留 useBlockingOperation 专用阻塞行为。沿用既有路由，根路径、登录落点和侧栏行为按 B 节调整。
- 排除 10 条 ImportWizardModal 导入路由（项目、排产、计收、历史快照、格物、设备、万悟、已上线、开发中、评审各自追加 /import）。已上线含 ?type=monthly-token 分支（IntelligenceImport:11–14），连同切换、修正和确认一并保护。
- **改动明细**：在 src/shared/ui/ 建立 DetailDrawerShell、FormModalShell、useDirtyFormGuard。复用现有 Drawer/AppModal 基础，合并 LedgerRouteModal 与 CapabilityRoute 重复背景、关闭、动作挂载逻辑，保留导入旁路。共用一套分组、字段、Footer，去掉嵌套 Card、灰底 bordered 标签及重复按钮。
- 标杆 RevenueDetailPage:140–206 的标题动作、920px、来源原位切换。右抽屉常规 640–720px，复杂 860–960px，固定顶栏放标题、状态、动作，正文 Skeleton 后仅一个独立纵滚区，固定 Footer 放关闭或取消、保存。弹窗同样固定头尾，无页面双纵滚和横溢。
- StatusTag 胶囊按语义统一（成功绿、处理中蓝、待办橙、失败红、停用灰，保留文字）。EmptyState 无记录“暂无数据”，有生效筛选且无匹配“当前筛选无匹配”并可一键重置。空值 —，零值照显，编号复制图标默认浅灰，金额沿用元/万元及 tabular-nums。
- 宽屏短字段双列等宽，备注长文跨列，统一必填星、字段级校验和错误定位。成功复用 2b App 顶部居中 message 3s，危险动作 confirmDanger()。

## B. 功能与业务逻辑清单
- **默认落点**：访问根路径 `/` 或登录成功且无明确目标时默认进入 `/projects`。没有项目查看权限时按现有菜单顺序进入首个有权限的业务台账。明确深链优先，保留路径和查询串，仍执行原权限守卫。
- **侧栏驾驶舱**：ModuleNavigation:76–125、CockpitLink:4–7 所列项目管理 `/workbench`、计收 `/workbench/revenue`、排产 `/workbench/scheduling`、格物 `/external/gewu/`、万悟 `/workbench/wangwu` 五个入口共用同源命名标签。首次新开，后续在同一标签切换目标，原业务页不跳转。
- **侧栏分组与间距**：首次按最终路由初始化展开项，之后尊重手动展开和折叠。侧栏折叠按钮与“联通格物”品牌 Logo 的间距在 main 基线上增加 12–16px。
- **状态机与规则**：列表查看 → 原位编辑 → 保存回详情或取消还原。独立新建、认定及子任务保留弹窗。打开、详情翻页、保存、关闭和浏览器返回均透传 location.search，保持已应用条件、当前分页及滚动位置，刷新当前查询，不闪回全量。直达或刷新深链能独立加载，关闭回对应有权列表。
- 有输入的抽屉和弹窗一律 maskClosable={false}。干净时关闭、取消、ESC 直接退出当前层，脏时先确认，继续编辑保留输入，放弃后才离开。提交 loading 防重复，服务端错误在原位 Alert，保值不关窗。成功清脏，申请提交不提前改正式数据。
- **权限与校验**：沿用路由守卫、角色、组织、记录状态、字段及审批约束。只读直达也不可编辑、提交或越权请求，无查看权限走现有拒绝路径。LOCAL_ACTOR 与 SESSION 身份、缓存、草稿隔离，后者无切换账号入口。
- 接口增改 0。git grep -hoE '/api/v1/[a-z-]+' 对 frontend/src 非测试 ts/tsx 得 capability 15、admin 8、revenue 7、production 5、projects 2、auth 2、list-columns 和 record-deletions 各 1，均为前缀出现次数。审批见 shared/projects/api.ts:381–407 相对路径。保持封装客户端及 CSRF 重试。
- **未核实项**：仅静态检索并抽查 ProjectDetailPage、RevenueDetailPage、RecognitionFormModal 三处。动态分支实际可达性、设备非空态、角色数据、焦点与滚动恢复、真实错误及各视口表现待分片验证。旧报告不作本版通过证据。
- **流转**：UI 模式 A 实装公共壳、侧栏间距微调及 AC-01/02 两个样板，不加载 frontend-design。末尾交 2×2 拼图肉眼检查，停在 Gate 2 等负责人本地 5174 点验。封板后 Dev 按首切片要求开工，接续 AC-14 至 AC-16 导航逻辑并分片推广。
- **仅 Dev 首切片要求**：scripts/run-project-e2e.sh 与 .agents/skills/verify-ndi-java/ 临时 MySQL 使用 `--rm --tmpfs /var/lib/mysql:rw,size=512m`，MinIO 使用 `--rm --tmpfs /data:rw,size=256m`，全部显式销毁用 `docker rm -fv`。后端统一集测基类 MySQLContainer 增加 `.withTmpFs(Map.of("/var/lib/mysql", "rw,size=512m"))`。根 AGENTS.md 补一行禁挂开发库卷、必须 tmpfs 及 docker rm -fv 防匿名卷。
- 各切片静态同步受影响 E2E。Dev 收尾只跑 1 轮 Chrome ≤15 例轻预检，禁止全站几何全扫。QA 定向 Chrome + Firefox，跳过 Edge，至少覆盖 1440×850、1920×1080，另在 1280×720 至少覆盖项目详情与计收认定两个样板，含 960px 复杂抽屉，固定底栏不裁切、无双纵滚。各类新铺抽屉、弹窗均须拼图肉眼审查，证据仅存主仓 .orca-artifacts/2026-12-ui-polish-drawers-forms/。

## C. 业务验收标准（AC）
- [ ] `AC-01` 项目样板从筛选后非首页打开 /projects/:id，960px 详情切普通信息编辑无二次弹窗，保存回详情，进展及审计可达，关闭返回原行。
- [ ] `AC-02` 计收样板从列表和详情分别打开首次/修改认定。RecognitionFormModal:99–222 的审核人、认定金额（元）、通报项目名称、项目状态、对应省分均可回填校验，确认可返回修改，无审核人时不能提交。
- [ ] `AC-03` Gate 1 后展示项目查看、项目编辑、首次认定、修改认定四格拼图，负责人在 5174 验证两样板与侧栏间距并确认 Gate 2 后才推广。
- [ ] `AC-04` Dev 首切片逐项检查 B 节两种 tmpfs、集测基类与根规范，正常结束及异常清理均无遗留匿名卷，不挂开发库卷。
- [ ] `AC-05` A 表 10 条详情、账号抽屉、3 个新建路由及各独立输入弹窗按分类接壳，复用入口行为一致，审批只提供原有决策，导入旁路不变。
- [ ] `AC-06` 1440×850、1920×1080 下常规与复杂宽度合规，1280×720 至少复验项目详情（960px 复杂抽屉）及计收认定两个样板。各受测视口加载、长内容及错误态头尾可见，固定底栏不裁切，正文独滚，无双纵滚、横溢、嵌套 Card、灰底标签及重复操作。
- [ ] `AC-07` 检查状态文字与色、空值和零、编号复制、原金额单位与等宽数字。无数据与筛选无匹配分开，重置恢复默认查询。
- [ ] `AC-08` 深链直达、刷新、翻页、保存、关闭和后退保留查询串与列表上下文，无短暂全量请求或画面。
- [ ] `AC-09` 输入层点遮罩不关闭，关闭键、取消、ESC 分测干净直退与脏确认，继续编辑不丢值，放弃只退出当前层。
- [ ] `AC-10` 双列和跨列正确，漏填拦截，连点只发一次，失败 Alert 保值可重试，成功单条顶部消息 3s，危险操作取消不执行。
- [ ] `AC-11` 两认证模式分别核对可写、只读及无权限深链，切换身份不串数据，待审批申请未提前生效。
- [ ] `AC-12` 核对分片 E2E 和单轮预检清单，QA 按 B 节双浏览器多视口逐类记录人工审图结论和缺口，禁止仅凭脚本放行。
- [ ] `AC-13` 核查 D 节保护项、10 个导入入口、离线资源和快捷键均未受影响。
- [ ] `AC-14` 分别验证登录成功与访问根路径 `/` 默认落到 `/projects`，无项目权限时进入首个有权业务台账。带明确深链登录后回原目标并保留查询串，不绕过鉴权。
- [ ] `AC-15` 从侧栏依次点击项目管理、计收、排产、格物、万悟并重复点击。首次仅新开一个标签，后续均调用 `window.open(url, 'ndi-cockpit-tab')` 复用同一命名标签，首次也使用该名称。同源调用不加 `noopener`，每次打开成功后对返回窗口调用 `focus()`，核对目标切换正确、后续标签数不增加、原业务页保持不变。
- [ ] `AC-16` 首次进入仅展开当前路由所属分组，`/projects` 仅展开项目管理，其他业务深链同理。手动展开其他组或折叠当前组后，重渲染与站内路由切换不覆盖手动选择。
- [ ] `AC-17` 同视口对照 main，侧栏折叠按钮与联通格物品牌 Logo 的间距增加 12–16px，按钮仍可正常展开和折叠侧栏。

## D. 本期不做（Out of Scope）
- 不改业务后端、接口、表结构、审批规则与权限模型，后端仅 B 节集测基类例外。
- 仅放宽根路径与登录落点、AppShell 侧栏 AC-15 至 AC-17 所列改动。保护四个暗黑驾驶舱 /workbench* 内部、格物驾驶舱内部、AppShell 其余部分、包 2/2b 台账主布局、ActionButton、MonthPicker、LedgerPagination、TableActionCell、ImportWizardModal、顶栏消息弹窗。无全局样式波及，不扩改登录和退出确认。
- 100% 离线，不引入公网 CDN、远程字体或脚本，不增加 Ctrl/Cmd+K。BA 不重拍全站、不开发、不触发下游。
