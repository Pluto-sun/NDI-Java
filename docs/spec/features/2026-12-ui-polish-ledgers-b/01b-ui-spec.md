# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- 负责人已在 5174 点验通过，预览已停止。当前分支 fix/2026-12-ui-polish-ledgers-visual，基线 986593406f71493b28db97005d3cecc2cce86669。本轮仅授权本地提交，全程禁止 push。
- 沿用主仓 .orca-artifacts/2026-12-ui-polish-ledgers-b/，本轮拼图在 ui-preview/round-2/。每张左上固定 /projects，按右上、左下、右下列出其余三格。
- 01 计收、排产、组织归属。02 智能体评审、格物部署、格物设备。03 万悟、已上线智能体、开发中智能体。
- 04 权限、列表列配置、账号。05 历史快照、督办接收人、备份。06 督办、接口人范围、个人设置。
- 07 审批、通知、顶栏弹窗。08 计收、排产、快照月份面板。09 格物设备月份、评审、顶栏弹窗。
- 原图视口均为 1920×1080，2×2 拼图 1440×812。

## 2. 冻结样式的前端文件清单
- 路径相对 frontend/src，完整清单见本次提交，b2-files.txt 只覆盖第二轮。main.tsx 初始化 Day.js 中文，保留 ConfigProvider zhCN。
- styles/tokens.css、app/antdTheme.ts、shared/ui/LedgerPageShell 统一浅色台账。页面宽度 100%，无上限，左右 16px，区间 12px，圆角 6px，控件 32/26px，紧凑表格内边距 7×10px。
- LedgerPageShell 内的 ConfigProvider 配置清除图标。兼容下拉仅允许存在可用空选项的非必填字段清除。个人资料姓名及邮箱支持清空。暗色页面不加载浅色局部主题。
- shared/ui/ActionButton、ActionLink、StatusTabs、TableToolbar、MonthPicker 和 MultiMonthPicker 统一列表操作、状态、视图和月份。查询实心红，新增导入红描边，导出及次操作灰框，危险操作红色描边。
- features/capabilities/visibleColumn 按固定操作列前剩余空间显示文字，不改变列偏好。数字列右对齐并按原精度分组，项目、排产、评审使用万元，计收保留元。
- features/approvals/TopbarMessageCenter 与 app/shell.css 只改消息面板，移除内容绝对定位及第二层阴影，计数同高。
- 列配置页仍采用 240–300px 选框，按主区自然滚动，保留拖动、选择及保存。

- shared/imports/ImportWizardModal 与 importWizard.css 统一导入外壳，ImportWizardPage 接入映射流程，features/capabilities/MonthlyTokenImportDialog 保留独立预检。shared/ui/ImportStepsShell 按流程显示步骤。
- shared/ui/LedgerPagination、FilterForm、ledgerState、ledgerFilters 与各域列表及请求封装负责分页和筛选。shared/ui/feedbackService 与 main.tsx 管理全局反馈。
### 【旧契约废止清单】
- 废止固定内容最大宽度、旧留白和独立工具栏的几何断言。按台账主区、标题行和表格语义定位。中文月份面板按 1月 至 12月 查找，值仍为 YYYY-MM，不依赖英文缩写、原生 month 输入框或旧下拉选项。
- /projects 的计划、历史、申请和资料月份沿用单选，列表不新增月份筛选。/scheduling、/revenue 的表单仍为单选，下述多选仅用于列表。
- 通用定位建议优先使用 role 和可访问名称。新增和导入仍是 link 或 button，按原路由及文案定位，废止 primary-button、secondary-button、ant-btn-primary 等外观选择器。勿依赖图标或子元素层级。
- /projects 保留 projects-create-link。保存视图从独立工具条移入记录标题行，在“列表视图工具”group 内查找 combobox“保存的视图”和刷新按钮。
- /scheduling 排产月份由 MonthMultiSelect 改为多选 MonthPicker。用“排产月份”定位日期输入，在可见月份面板点月份，关闭面板再查询。重复 month 参数不变，保留 production-create-link。视图定位同项目。
- /revenue 费用账期同上，仍读取 month、feeMonth，查询输出 month 数组。保留 revenue-create-link。视图定位同项目，汇总独立保留。
- /revenue/organizations 无月份替换，视图并入标题副区。筛选提交使用 button“查询”。
- /capability/agent-reviews 视图由 aria-pressed 按钮改为“评审记录视图”group 下的 tab，以 aria-selected 断言。保留 view 和翻页重置，待评审仍受权限控制。视图工具定位同项目。
- /capability/gewu、/capability/wangwu、/capability/agents-live、/capability/agents-development 均改标题行视图工具，新增和导入按名称定位。开发中转上线表单原有月份 DatePicker 复用 MonthPicker，仍传 YYYY-MM。
- /capability/gewu-devices 起止统计月份原已是 MonthPicker，按“起始统计月份”“结束统计月份”区分，编辑用“统计月份”，详情用“统计月份筛选”，视图工具同项目。设备导入及上传压缩包保留原入口。
- /admin/historical-snapshots 补录月份原为单月 DatePicker，改共用 MonthPicker，查“补录月份筛选”，清空仍移除 month。
- /admin/accounts、/admin/reminder-recipients、/admin/inactivity、/admin/reviewer-provinces 在“列表视图工具”group 定位视图；查询按原文案定位，账号新建与督办发起为描边。
- /admin/list-columns 选择列表按 combobox，刷新在标题右上，滚动主区。/admin/permissions、/admin/backups、/account 按原名称找保存、创建及刷新，不依赖实心样式。
- /approvals 项目审批和计收审核切换改 tab。/notifications 项目督办的待处理、处理历史改 tab。两页保留业务分类 Tabs 和视图工具。
- 复用 ImportPreviewTable 的导入页（项目、计收、排产、能力及快照）预检状态改 tab，名称含计数，建议按名称前缀定位。/capability/agents-live/import?type=monthly-token 同理。
- 全站顶栏以 button 名称“消息与审批”前缀打开，查唯一 menu“消息与审批入口”及两个授权 menuitem。计数取对应项内文本，废止旧弹层绝对定位和徽标颜色断言。
#### 导入 DOM 与 E2E
- 十路前缀为 /projects、/revenue、/scheduling、/admin/historical-snapshots 和 /capability 下的 gewu、gewu-devices、wangwu、agents-live、agents-development、agent-reviews，均追加 /import。
- 单一 dialog 宽 960px，视口两侧至少留 24px，点击遮罩不关闭。标题和 Steps 固定，正文 .import-step-content 是唯一纵滚区。上一步、下一步、确认导入按名称在 dialog 内找，原生 Footer 不在 import-wizard 测试标识内部。
- 工作表和表头行按名称定位，宽比 1:2，间距 16px。映射四列占 16%、10%、34%、40%，说明换行。预检表标题两行省略，悬停可读全文，标签独立。分页贴底，预检每页 10 行，保留上一页、下一页。
- pack2-antd-health.spec.ts:129–130 的旧步骤改为上传文件、字段映射、预检与导入，完成后末项显示导入结果。保留 import-upload-prompt。月度 Token 保留 monthly-token-import、上传文件、校验修正、导入结果，按统计年份和工作表预检，无字段映射。
- import-projects.spec.ts:76、384、625、878 及 gewu-devices-agent-reviews.spec.ts:319 的“第二步：预检与导入”改为“第三步：预检与导入”。import-projects.spec.ts:443 预检恢复提示为第 3 步，映射恢复仍为第 2 步。
#### B3 分页、筛选和反馈
- 废止按 totalPages 反推页大小和只找上一页、下一页的定位。以 navigation「业务名分页」为范围，依次断言共 N 条、combobox「每页条数」、Ant 页码、多页时「跳至」输入框。页面从 1 开始，URL 从 0 开始，首项可省略 page。切换 20、50、100 回首页。
- 保存视图不存 page、size。查询、重置、清空筛选及应用视图均回首页并保留当前每页条数。评审保留 view，项目重置按钮名「重置筛选」。文本 Enter 测试应等列表加载完成，检查一次列表 GET，跳过日期、下拉与输入法合成。组织归属在前端筛选。
- 计收「当前筛选汇总」region 移入标题操作区，保留明细数、未认定、已认定、待审核和生效金额。万悟、开发中及已上线智能体不再渲染空 tfoot，格物、设备、项目、计收、排产、历史快照有数据时保留原数值合计及零值。
- 废止在表格内部查找 5 秒成功条。迁移页面按全局 status 和原文查 3 秒消息，错误继续按原位 Alert 查。按 dialog 名称和对象或选中条数定位危险确认，检查红色按钮及取消无写请求，排产保留 production-delete-modal。

## 3. 界面倒逼的后端数据与接口诉求
- 查询沿用 page、size 和原筛选字段，部分前端请求将写死的 20 改为当前 size。出参、枚举、权限、数据模型与写入动作不变。未改 E2E、后端或暗色驾驶舱源文件。
## 4. 验证与限制
- b2check.log、b2build.log 和 git diff --check 通过。Vite 提示部分包超过 500kB，未改分包策略。
- b2verified.json 记录 Chromium、本地 SYSTEM_ADMIN、21 页 × 1920×1080 / 1440×850 / 1280×720 共 63 组。外壳实测均为 16px，主区和工具栏无横溢出，未发现嵌套 Card。
- 项目、计收、排产、组织归属的 Form 内部 Ant Row 负边距触发局部宽度探针，未超出外壳。能力表测起始、中段、最右三个位置。评审 1920 首屏固定操作前未检出部分遮盖列。
- b2flow.log 实测排产、计收选择二月及四月、查询和清空，URL 保留两个 month 后清空。评审草稿切换写入 view=DRAFT。四个月份面板显示 1月 至 12月。
- 消息面板 352×179，单个 Popover，内容容器等高，审批 0 与通知 45 均为 22px 高圆角徽标。
- 第二轮仅布局和上述只读路径。未操作保存、删除、导入、备份、审批等写流程，未做受限角色、SESSION、跨浏览器、暗色驾驶舱回归。历史快照、审批通知等空态不代表有数据时的验证。
- 一次目检 09 张拼图，标题、查询层级、记录工具栏和中文月份可见，铃铛下无第二层白框。督办接收人集团单行区留白仍较多，备份未启用。当前角色不具备的新增入口未实测。
## 5. B3 增量交接
- LedgerPagination 统一 48px、8px × 14px、1px 上边线。接入项目、计收、排产、组织归属、六类能力台账、账号、备份、接口人、督办项目、省分督办配置、历史快照、审批及通知业务分栏。接口按原 size 参数请求，整表返回的列表前端切页。详情、表单、导入弹窗、草稿卡片等内部列表保留原分页。
- 根 AntdApp 统一 top 64、最多 3 条。消息顶部居中 3 秒，通知右上 4.5 秒，含错误详情或操作的通知 duration 为 0。反馈实现为 shared/ui/feedbackService.ts，因 macOS 不区分大小写，feedback.ts 和原 Feedback.tsx 的省略扩展名引用实测触发 TS1261、TS1149。避免改动 57 处引用及禁改页面。
- confirmDanger 复用受控 AppModal，覆盖通用批删、排产删除、格物部署删除。成功提示覆盖这些路径及计收认定、评审草稿、账号、接口人、列配置、督办接收人、组织归属。备份敏感提示、校验、权限操作说明及未迁移表单仍原位显示。
- 独立 Vite 15383，Chromium 本地管理员，拦截非 GET。b3final.log 记录十页检查及六次批删取消，b3jump2.log 记录项目跳至第 3 页再切 50 回首页和五页三档宽度。1920×1080、1440×850、1280×720 下项目、计收、排产、格物、万悟分页与表格宽差及纵向间距均 0，主区无横溢。矮屏计收、排产及能力筛选可换行。
- b3admin.log 补查管理、审批、通知和两张智能体表。b3feedback2.log 用隔离组件替换页面入口、保留真实根配置，验证消息上限及 status、通知常驻和普通通知退出。未做真实写入、受限角色、SESSION、Firefox、Edge、全量 E2E、非空快照或保存视图全流程。
- 收口将延迟首次请求限定为能力台账，未改通用 useLiveQuery。b3scope.log 的固定等待在构建并行时出现过早读数，b3size.log、b3review.log 改等 HTTP 响应后复验，评审 Enter 一次 GET、HTTP 200，合成事件 0 次，万悟、设备及评审切 100 返回 200。快照空态已显示分页。
- b3verified-build.log 最终 format:check、build 通过，保留 Vite 大包告警。git diff --check 通过。未改后端或 E2E，无新增接口。
## 6. 导入验证与本地收口
- 证据见 ui-preview/import-wizard/ 的 handoff.md、measurements.log、contact-1440.jpg 和 contact-1920.jpg。隔离 LOCAL_ACTOR、Chromium，十路入口及月度 Token 打开通过。项目导入两档 1440×850、1920×1080 实走 23 行样本，字段通过 12 行、失败 11 行。
- 长表头、长标题、展开规则、翻页及失败筛选已查。三步纵滚区数为 0、1、1，无横溢、裁切或标题与标签重叠，滚动前后顶底位置不变。未确认真实导入，未覆盖其他入口完整流程和结果页。
- 本轮 format:check、build 通过，见 commit-build.log。Vite 大分块提示保留。截图和日志仅在本地归档。

## 7. 下一阶段交接给 ndi-developer（以下尚未实现）
同工作树新开独立短 Worker，先完成以下三项，再同步 E2E。
1. 检查全站路由型详情和编辑抽屉的 navigate，含排产打开和返回，双向保留 location.search。带筛选和分页打开、关闭时，背景列表不得闪回全量。
2. TableActionCell 改无边框文字链，排产删除改红色文字或收入 ⋮，按动作数统一 72/116/148px 三档。检查操作列可见性和危险确认。
3. ListSortingControl 无可排序字段时同时隐藏置灰排序入口和“暂无可排序字段”，有可排序字段时保留功能。
4. 按【旧契约废止清单】同步受影响 E2E。仅用 Chrome 单主浏览器轻量抽样，核心用例不超过 15 条，覆盖上述三项、筛选分页、中文月份、视图、消息反馈及导入。禁止全站几何全扫。
5. 研发本地提交后交 ndi-qa 做 Chrome + Firefox 定向验收，跳过 Edge。全程禁止 push，不创建 PR。
