# 项目变更总日志（仅限人类阅读 / HUMAN ONLY）

> **⚠️ AI AGENT / BOT 绝对禁读声明**
> 本文件仅供人类项目负责人追溯历次架构变更与交付记录。
> 任何 Bot 严禁读取、搜索、解析或汇总本文件内容；写入仅允许调用 `bash scripts/append-changelog.sh`。

### 2026-12-15 | [快捷通道] 万悟驾驶舱顶部四项指标等宽铺满
- **分支 / 需求目录**：`Pluto-sun/fix/wangwu-four-metrics`（`无`）
- **核心变更**：移除组件总数占位及页脚未接入提示，四项指标等宽铺满整行。
- **架构与迁移注意点**：保留后端 components 字段与兼容断言，无数据迁移。
- **验收结论**：前端格式检查、构建、隔离 Chromium 桌面原用例 3 项和补充布局核验 1 项均通过。

### 2026-12-16 | [标准闭环] 角色权限配置与顶栏消息入口
- **分支 / 需求目录**：`Pluto-sun/role-permission-closeout`（`docs/spec/features/2026-12-role-permission-config`）
- **核心变更**：角色权限持久配置、逐请求实时授权、五组审批与顶栏消息导航；收回评审草稿、设备明细、排产单删默认删除权。
- **架构与迁移注意点**：V80–V83 涉及权限、会话快照、设备软删与导出 Scope；HIGH_RISK=YES 已获 item16 e122 合入授权；生产回滚未演练。
- **验收结论**：独立 QA 验收通过，单测119/119、集成149/149、SESSION9/9、LOCAL_ACTOR3/3；仅合入 main，未生产部署。

### 2026-12-16 | [快捷通道] 项目与计收授权自审修复
- **分支 / 需求目录**：`Pluto-sun/fix/approval-self-review`（`无`）
- **核心变更**：项目和计收合法发起者可选择本人审批，权限与Scope保留
- **架构与迁移注意点**：无DDL；HIGH_RISK=YES，item19负责人e158批准合入main，不含生产部署；回滚不撤销已完成审批记录
- **验收结论**：90项定点、119单测及SESSION 2条通过，架构用例不累加

### 2026-12-16 | [标准闭环] 驾驶舱与台账真实数据接入（本地开发交付）
- **分支 / 需求目录**：`feat/2026-12-cockpit-ledger-ux-upgrade`（`docs/spec/features/2026-12-cockpit-ledger-ux-upgrade`）
- **核心变更**：新增共创标杆与九项行业迁移，归档权限对齐设备台账；全国指标与年度省分图接入真实接口，保留定稿布局并支持负金额。
- **架构与迁移注意点**：V84 将存量项目行业归为其他，保留历史快照；全国聚合为明确授权例外，排产驾驶舱保持组织范围；HIGH_RISK=YES，待负责人确认。
- **验收结论**：定点后端及架构测试、前端格式构建和负值图表用例通过；未执行全量 IT 或完整浏览器 E2E，待 ndi-qa 独立验收；未部署。

### 2026-12-16 | [标准闭环] 驾驶舱台账 QA 首轮返工（本地两片）
- **分支 / 需求目录**：`feat/2026-12-cockpit-ledger-ux-upgrade`（`docs/spec/features/2026-12-cockpit-ledger-ux-upgrade`）
- **核心变更**：修复五类导入双层浮窗及项目关闭回退，更新当前年度和行业契约测试；缺 year 改为400，省分全称恢复，审查并更新13类集成测试夹具。
- **架构与迁移注意点**：V84 数据覆盖与全国聚合授权口径未改变，继续待高危确认；Edge环境限制保留。
- **验收结论**：20项定点单测及架构、9项选定IT、前端format/build和组件回归通过；179项浏览器规格仅收集，待独立QA复验，未运行全量IT或完整浏览器E2E。

### 2026-12-17 | [标准闭环] 驾驶舱与台账体验升级（项目标杆与行业规范、全国聚合、格物归档权限对齐及浮窗/矮视口布局）
- **分支 / 需求目录**：`feat/2026-12-cockpit-ledger-ux-upgrade`（`docs/spec/features/2026-12-cockpit-ledger-ux-upgrade`）
- **核心变更**：落地项目共创标杆与 P01～P09 九项标准行业；三列表全国聚合指标与计收驾驶舱 31 省视图（排产驾驶舱保持账号 Scope）；格物压缩包归档权限对齐 capability.gewu_devices:view/edit；业务详情/新增/导入居中浮窗保留深链接，/projects 与 /revenue 矮视口保证表格最低高度并启用浏览器级纵向滚动，港澳台地图轮廓静默展示。
- **架构与迁移注意点**：含 Flyway V84 迁移（新增 project_project.co_creation_benchmark NOT NULL DEFAULT FALSE，停用旧 41 项行业并新增 P01～P09，存量 industry_code 归 P09，历史快照不回刷）；格物归档写权限调整为 capability.gewu_devices:edit；全国聚合例外仅影响汇总卡片/视图，明细与导出仍按组织 Scope；发布前须做好全量逻辑备份。
- **验收结论**：第 7 轮独立 QA 验收通过（冻结 HEAD eaf174031c31151c61af7891dc6190b5fcf6864a，报告 8b40a8902d5da1b7f63dbd77085ff006b1c0177e），负责人已确认高危变更并批准收口合入。

### 2026-12-17 | [快捷通道] 统一 IT MySQL 基座并并行 CI
- **分支 / 需求目录**：`chore/speedup-it-and-ci`（`无`）
- **核心变更**：共享单例 MySQL；普通库迁移一次且每例恢复；仅测试侧关闭调度；CI 前后端并行保留汇总门禁
- **架构与迁移注意点**：生产业务代码和迁移不变；经批准专测保留独立 schema，38 批单独统计；保留必要上下文
- **验收结论**：全量 test 135 与 verify 135+261 全通过、零跳过；verify 589.56s→202.75s，MySQL41→1，池22→16，无30秒强杀

### 2026-12-17 | [快捷通道] 增强 verify-ndi-java 自定义探针入口
- **分支 / 需求目录**：`chore/speedup-it-and-ci`（`无`）
- **核心变更**：增加 Bash 3.2 --exec、Doctor、就绪环境导出、PID 树清理、互斥锁及端口预检；默认桌面1440×850
- **架构与迁移注意点**：保留原 Playwright 入口及 SESSION/LOCAL_ACTOR；只操作本次隔离服务，证据零入库
- **验收结论**：只读健康检查退出0、SESSION失败码37保留且无端口/容器/锁残留；原SESSION UI 1/1；前端格式构建通过

### 2026-12-17 | [标准闭环] 开发中智能体转上线、权限快捷勾选与组织归属页布局收口
- **分支 / 需求目录**：`feat/2026-12-agent-promote-org-layout`（`docs/spec/features/2026-12-agent-promote-org-layout`）
- **核心变更**：已实现单条原子转上线、角色四权限草稿快捷勾选及组织归属页全高滚动
- **架构与迁移注意点**：复用现有表，无增量 DDL；转化分别实时校验源编辑与目标新增 Scope；默认授权矩阵不变；HIGH_RISK=YES
- **验收结论**：独立 QA 二轮验收通过，Chrome/Firefox SESSION spec 8/8 PASS，P0/P1 清零；待负责人明确高危合入确认，尚未合入、push 或部署

### 2026-12-17 | [标准闭环] 统一十套导入模板与八页省市修正
- **分支 / 需求目录**：`feat/2026-12-import-templates-province-select`（`docs/spec/features/2026-12-import-templates-province-select`）
- **核心变更**：按导入授权裁剪省市，简称唯一匹配并联动地市，兼容新旧表头，区分月份与完整日期。
- **架构与迁移注意点**：沿用既有权限和表结构，无迁移或回填。
- **验收结论**：二轮验收通过，P0/P1 清零，后端 481/481、浏览器定向复测 18/18 通过。

### 2026-12-18 | [标准闭环] 包 A 台账与账号界面规范统一
- **分支 / 需求目录**：`feat/2026-12-ui-standards-overhaul`（`docs/spec/features/2026-12-ui-standards-overhaul`）
- **核心变更**：统一筛选、详情和导入修正，账号展示只读角色与组织范围，批删按勾选 ID 执行。
- **架构与迁移注意点**：业务和管理员 filtered 接口下线，管理员支持勾选删除项目，无 DDL 或回填。
- **验收结论**：第三轮验收通过，P0/P1 清零，Edge 经批准跳过，高危推送合入已批准。

### 2026-12-19 | [标准闭环] 包 1：Ant Design 6 底座与项目/计收/排产核心台账重构
- **分支 / 需求目录**：`feat/2026-12-antd-core-ledgers`（`docs/spec/features/2026-12-antd-core-ledgers`）
- **核心变更**：引入 antd@^6 与 @ant-design/icons（零 CDN/商业字体）；拆解 App.tsx 外壳与联通红主题底座并隔离 styles.css；下沉三项共享（shared/types、notificationEvents、uploadToPresignedUrl）；沉淀 5 个通用薄壳并改造 ListNationalKpis 与 PersonalizedTable；重构拆解 projects/revenue/production 三大核心台账及沉淀 frontend/e2e/antd-helpers.ts
- **架构与迁移注意点**：纯前端改造，零后端/DDL/OpenAPI 改动；保留 styles.css、CockpitBoard.tsx 与 @tanstack/react-table 兼容包 2/3 未迁移页面；未装 echarts 且未动驾驶舱跨引用；高危命中前端 package.json 依赖与 session/auth/filter 前端路径，已获负责人审批
- **验收结论**：ndi-qa 首轮黑盒验收签署【验收通过】（P0/P1 清零，AC-01~10 全通，Playwright Chromium 19/19 与三视口/包 2&3 探针全绿，0 Antd 6 废弃警告；Firefox/系统 Chrome 因沙箱受阻经负责人裁决放行，Edge 跳过）

### 2026-12-19 | [标准闭环] 包2 多模块 Ant Design 6 改造
- **分支 / 需求目录**：`feat/2026-12-antd-all-modules`（`docs/spec/features/2026-12-antd-all-modules`）
- **核心变更**：统一三步导入、账号顶栏、能力指标、审批消息与系统管理交互，同步浏览器规格。
- **架构与迁移注意点**：保留驾驶舱兼容层，无新增依赖、后端或数据库迁移。
- **验收结论**：独立 QA 第四轮通过，P0/P1 清零，33 条 AUTH/SEC 路径已获负责人批准。

### 2026-12-20 | [标准闭环] 包3四驾驶舱 Antd 与 ECharts 收口
- **分支 / 需求目录**：`feat/2026-12-antd-cockpits-final`（`docs/spec/features/2026-12-antd-cockpits-final`）
- **核心变更**：四驾驶舱双主题与图表改造，全站旧样式及废弃资产清零
- **架构与迁移注意点**：纯前端无 DDL；离线本地打包；HIGH_RISK=YES 已获负责人 item50 e761 批准 PR 合入，禁止部署
- **验收结论**：第五轮独立 QA 验收通过，AC-01～08 全通过，P0/P1 清零

### 2026-12-20 | [标准闭环] 精修包1首切片：壳层与阶段映射工程收敛
- **分支 / 需求目录**：`feat/2026-12-ui-polish-cockpits`（`docs/spec/features/2026-12-ui-polish-cockpits`）
- **核心变更**：抽离认证公共壳，统一阶段元数据，删除7旧死文件与7转发垫片；侧栏折叠持久化、主区双滚轴及路由异常重试；同步受影响测试导入
- **架构与迁移注意点**：零后端/DDL/权限规则改动；保留冻结暗黑16:9舞台与项目地图无下钻；后续参数/PNG与浏览器回归另切片
- **验收结论**：定点单测、格式、构建与文档预算通过；未跑浏览器E2E及全量IT，AC-02可点击层级与后续驾驶舱回归未验收

### 2026-12-20 | [标准闭环] 精修包1切片2：台账参数与高清图表导出
- **分支 / 需求目录**：`feat/2026-12-ui-polish-cockpits`（`docs/spec/features/2026-12-ui-polish-cockpits`）
- **核心变更**：计收排产省分地图/柱图及万悟地图下钻按目标权限与UUID字典对齐；TechPanel高清PNG、现有面包屑链接及冻结驾驶舱断言同步
- **架构与迁移注意点**：零后端DDL改动，不恢复项目地图下钻；离线地图验收夹具补省名；万悟状态环节客户维度缺后端筛选契约，历史高级分析测试覆盖需重订
- **验收结论**：定点单测3/3及PNG/夹具/壳检查、format/build/文档预算通过；一次Chromium1440x850预检0/3，地图夹具修正后未重跑，不代表QA通过

### 2026-12-20 | [标准闭环] QA-01/02 前端返修
- **分支 / 需求目录**：`feat/2026-12-ui-polish-cockpits`（`docs/spec/features/2026-12-ui-polish-cockpits`）
- **核心变更**：零数据省分按名称解析既有台账 UUID；分类绘图区支持零值点击；迁移 Drawer/Table 废弃 API
- **架构与迁移注意点**：零后端与样式改动，沿用原权限及 Scope
- **验收结论**：定点组件测试、格式及构建通过；待独立 E2E 复验

### 2026-12-20 | [标准闭环] 四大驾驶舱封板与测试收口
- **分支 / 需求目录**：`feat/2026-12-ui-polish-cockpits`（`docs/spec/features/2026-12-ui-polish-cockpits`）
- **核心变更**：独立暗黑16:9驾驶舱、权限下钻与PNG；年度快照仅修真实滚动目标，Chrome/Firefox 2/2通过
- **架构与迁移注意点**：负责人item59 e840批准既有HIGH_RISK=YES及main PR合并，无新增后端或DDL
- **验收结论**：历史QA结论保留；负责人豁免第四轮QA和探针未覆盖项阻断，非全量验证，无部署

### 2026-12-21 | [标准闭环] 包2 PC 台账布局与筛选视图
- **分支 / 需求目录**：`feat/2026-12-ui-polish-ledgers`（`docs/spec/features/2026-12-ui-polish-ledgers`）
- **核心变更**：统一台账指标、筛选与本页合计，按账号、路由和版本隔离视图，矮屏主区自然纵滚。
- **架构与迁移注意点**：权限矩阵调整展示，授权规则不变，无后端或数据库迁移。
- **验收结论**：二轮定向验收通过并记录三项 P2，后续 T03、T04 隔离 Chrome 定向各通过一条。负责人免第三轮 QA，高危审查与合入另行确认。

### 2026-12-22 | [标准闭环] 工业三化平台精修三期：抽屉、表单与工作台导航
- **分支 / 需求目录**：`feat/2026-12-ui-polish-drawers-forms`（`docs/spec/features/2026-12-ui-polish-drawers-forms`）
- **核心变更**：统一详情抽屉、表单退出保护及后台确认窗，精简筛选工具栏，调整默认落点与驾驶舱标签复用，修复连续切换误清本地测试账号。
- **架构与迁移注意点**：无业务接口或数据库迁移。验收容器使用 tmpfs。前端会话、权限及关联测试等 15 个路径触发高危审批，审批前禁止合入。
- **验收结论**：冻结 f240b76 的 Chrome、Firefox 二轮定向验收通过，P0、P1、P2 均为零。仓外格物代理未验，未合入、未部署。

### 2026-12-23 | [标准闭环] 计收管理员跨页筛选删除与金额精度扩展
- **分支 / 需求目录**：`Pluto-sun/feat/revenue-admin-delete-and-precision`（`docs/spec/features/2026-12-revenue-admin-delete-and-precision`）
- **核心变更**：具备查看及删除权限的系统管理员可按有效筛选预检，在五分钟内确认后锁定复核。按命中 ID 同事务物理删除通知、认定历史、审批申请及计收明细，保留审计并支持同键重导。金额支持 16 位整数和最多 15 位小数，接口以十进制字符串传输。
- **架构与迁移注意点**：V85 将 revenue_entry 三列金额扩为可空 DECIMAL(31,15)。上线前备份并验证恢复，评估锁表窗口。已提交删除需从备份或时间点恢复到隔离库后核对补回，重导不能还原审批历史。高精度数据写入后禁止直接缩列，优先向前修复。
- **验收结论**：二轮独立 QA 通过，超时项在新库复跑通过，T05 超时根因及 U02 图标 404 待跟踪。高危变更待人工审批，未合入、未部署。

### 2026-12-23 | [标准闭环] 包 1 商机与正式项目拆分
- **分支 / 需求目录**：`feat/2026-12-opportunity-project-split`（`docs/spec/features/2026-12-opportunity-project-split`）
- **核心变更**：商机转签、正式项目单条与批次审批、标杆独立分配、数字化产品映射。计收自动联动与历史回填未纳入。
- **架构与迁移注意点**：V86–V91 涉及阶段迁移、业务表、会话和权限。V91 补齐免审角色默认权限并保护人工撤权。迁移前须备份并验证可恢复性，回退前停写、保全新增业务和授权变更。
- **验收结论**：冻结 342d1d0 第二轮独立 QA 通过，Edge 未测。HIGH_RISK=YES，待负责人确认，未合入、未部署。

### 2026-12-23 | [快捷通道] 新增测试日志压缩脚本、固化 MinIO tmpfs 隔离并补充 AGENTS 规范
- **分支 / 需求目录**：`Pluto-sun/chore/test-compact-and-minio-tmpfs`（`无`）
- **核心变更**：新增 scripts/test-compact.sh 统一压缩 Maven/Playwright 日志；ApplicationMySqlIT MinIO 容器补齐 /data tmpfs(256m) 与清理说明；更新 AGENTS.md 测试与前端专属约定
- **架构与迁移注意点**：纯测试基建与工程规范优化，无业务代码、前端页面或表结构变更
- **验收结论**：ApplicationIT 通过且无容器/匿名卷残留；test-compact.sh 通过与失败场景均验真

### 2026-12-24 | [快捷通道] 公共壳定位与按域回归门禁
- **分支 / 需求目录**：`Pluto-sun/test-architecture-hardening`（`无`）
- **核心变更**：公共壳默认测试 ID 与前缀、按域验证脚本、动态迁移断言及测试分层规范；同步修复组件测试环境与旧定位。
- **架构与迁移注意点**：无业务、样式、DDL 或依赖变更。SQL 与 Java 迁移分别统计。
- **验收结论**：组件 46、后端单测 235、隔离 2、正式项目单测 2 和集测 18、格式和构建通过。未跑浏览器与全量 IT。

### 2026-12-24 | [标准闭环] 包 2：计收实时双向同步正式项目与驾驶舱切源统一万元
- **分支 / 需求目录**：`feat/2026-12-project-revenue-sync`（`docs/spec/features/2026-12-project-revenue-sync`）
- **核心变更**：新增计收全路径（直认/审批/导入/编辑/改编号/软删/筛选物删）与正式项目同事务双向同步、四类产品映射、五态冲销矩阵、跨省归属冲突标记、启动一次性幂等历史回填及管理员重跑入口；/workbench 更名商机驾驶舱并同步五阶段，/workbench/revenue 格物差距切源 formal_project，三大金额驾驶舱统一万元（2位小数千分位），万悟 Token 单位不变
- **架构与迁移注意点**：新增 V92__formal_project_revenue_sync.sql（formal_project.revenue_* 扩至 DECIMAL(35,19) 零截断承接 V85 DECIMAL(31,15)，放开自动建项签约额 NULL 并保留 province_id 非空，新增 formal_revenue_backfill_run 表）；formal 通过 @NamedInterface 暴露计收同步与格物报表契约
- **验收结论**：后端 247 单测含架构 + 5 域集测 65/65、SESSION 1/1、黑盒探针 8/8、Firefox 11/11、2x2 审图通过；首轮 QA 5 项 P1 与 1 项 P3 返修后受影响 3 份 Chromium E2E 22/22 全绿，负责人已确认免二轮 QA 放行并批准高危变更

### 2026-12-24 | [标准闭环] 正式项目合并与计收异常治理
- **分支 / 需求目录**：`feat/2026-12-project-merge-governance`（`docs/spec/features/2026-12-project-merge-governance`）
- **核心变更**：支持合并预览、第六组双项目审批、旧号计收路由、历史快照、逆序撤销与四类异常治理。
- **架构与迁移注意点**：V93 接续 V92，合并快照由应用层只追加，无数据库触发器。
- **验收结论**：独立 QA 通过，P0/P1 清零。P2 修复后 Chromium 2/2、格式和构建通过，按约定未测 Edge。

### 2026-12-24 | [快捷通道] 修复审计回滚集测在 MySQL 开启 binlog 时的触发器创建失败
- **分支 / 需求目录**：`fix/ci-pack3-verify`（`无`）
- **核心变更**：仅用隔离容器管理员连接创建两条故障触发器，执行身份仍为 ndi，保留接口回滚断言。
- **架构与迁移注意点**：不改生产权限、迁移或 MySQL 全局配置。
- **验收结论**：本地复现两处 1419，修复后定向 7 类 38 项全部通过。

### 2026-12-24 | [快捷通道] 禁止生产迁移创建触发器
- **分支 / 需求目录**：`fix/ci-pack3-verify`（`无`）
- **核心变更**：架构测试递归检查生产迁移 SQL，覆盖跨行、大小写及 DEFINER，空目录或违规文件会报错。
- **架构与迁移注意点**：仅新增测试，不改生产迁移及权限。
- **验收结论**：临时违规样例按预期失败并指出文件，架构及相关单测 14/14 通过。

### 2026-12-24 | [快捷通道] 修复正式项目回滚历史测试的随机单号误匹配
- **分支 / 需求目录**：`fix/ci-pack3-verify`（`无`）
- **核心变更**：reverseChain 使用 UUID 不会包含的合同号 CHAIN-AA 过滤历史，保留单条及原因断言，增加首笔合并 ID 校验。
- **架构与迁移注意点**：仅调整测试数据与断言，无业务代码或迁移变更。
- **验收结论**：固定第二笔单号含 aa 后复现 1 对 2；修复后 FormalProjectIT 33 项和相关单测及架构测试 18 项通过，前端格式与构建通过。

### 2026-12-24 | [标准闭环] 统一消息审批中心与可配置审批规则
- **分支 / 需求目录**：`feat/2026-12-unified-approval-policy`（`docs/spec/features/2026-12-unified-approval-policy`）
- **核心变更**：统一查看四类消息、处理六组审批。管理员可按角色或账号配置审批人和免审规则，多名审批人中任一人处理即可。
- **架构与迁移注意点**：V94 无损迁移旧权限，四张审批表保存策略快照，调整规则不影响在途单据。智能体评审仍禁止自审。
- **验收结论**：负责人确认高危变更，QA 二轮验收通过，P0/P1 清零。Chromium、Firefox 定向复测通过，Edge 未安装跳过。

### 2026-12-25 | [标准闭环] 包5：系统级列配置、导入模板配置、导出选列裁剪、历史快照强确认覆盖与列表金额万元口径统一
- **分支 / 需求目录**：`feat/2026-12-admin-columns-export-snapshot`（`docs/spec/features/2026-12-admin-columns-export-snapshot`）
- **核心变更**：扩展 11 张台账列配置（新增 FORMAL_PROJECTS/BENCHMARKS、hiddenFields/lockedFields、version 乐观锁与 reset-default）；新增 11 套导入模板字段配置（/api/v1/admin/import-templates/** 与 /api/v1/import-templates/{templateKey} 鉴权、三色表头与第 2 行备注行导出/解析跳过）；10 张业务台账导出统一支持 selectedFields 白名单与按序裁剪；历史快照导入支持真实月份冲突预检（realSnapshotConflicts）与 SYSTEM_ADMIN 二次强确认原子覆盖；统一台账列表金额万元 2 位小数口径。
- **架构与迁移注意点**：新增 Flyway 迁移 V95（list_column_configuration.hidden_fields）与 V96（import_template_configuration）；SecurityConfig 放行 /api/v1/import-templates/** 认证入口并由业务层校验域导入权（历史快照限 SYSTEM_ADMIN）；无破坏性接口变更。
- **验收结论**：Round 2 QA 验收通过（P0=0/P1=0，AC-01~AC-10 全绿，前后端单测/IT/E2E/1440x850 矮屏与离线合规全部通过，报告 commit 3e3181d）。

### 2026-12-25 | [标准闭环] 统一合同编号与正式项目批量合并
- **分支 / 需求目录**：`feat/2026-12-unified-contract-no-merge`（`docs/spec/features/2026-12-unified-contract-no-merge`）
- **核心变更**：全站正式项目与三化计收统一以清洗后合同编号为单一主键，支持业务编号兜底打标、补录/管理员更正改号同事务落永久别名及冲突引导合并；项目合并升级为 1..20 源项目单批审批合并、传递别名路由与整批原子撤销；异常治理扩展至全三化。
- **架构与迁移注意点**：新增 Flyway 迁移 V97（统一合同编号命名空间、新增 biz_no_fallback、formal_ref_alias、formal_backfill_mutex 与 revenue_entry.sync_candidate/sync_fallback，含停写预检）与 V98（formal_project.ix_formal_merged_by），全库零触发器；ApprovalPolicyService 新增 formalMergePolicy 校验整批组织范围；负责人已在事项92 e1420 批准 HIGH_RISK=YES 仅合入 main、不部署。
- **验收结论**：验收通过（冻结 SHA a3e65417，QA 报告 aeeddf17；P0/P1 清零，保留 1 条存量 P2 logout-resume 定位器问题；后端单测 441/441、定向 IT 133/133、前端构建与单测 7/7、Chromium 25/25 与 Firefox 21/21 全绿，离线合规）。

### 2026-12-25 | [标准闭环] 管理权限拆权、11 张台账全量列与白名单排序、正式项目所属产品筛选
- **分支 / 需求目录**：`feat/2026-12-admin-permissions-columns-product-filter`（`docs/spec/features/2026-12-admin-permissions-columns-product-filter`）
- **核心变更**：1) 正式项目合并与异常计收治理独立拆权（projects.merges:view/edit、projects.governance:view/edit），前端权限矩阵补齐两行及锁定管理页展示，/admin/reminder-recipients 无权回退改用默认 fallbackRoute；2) 11 张台账补全展示列与 defaultHiddenFields 双轨默认折叠，全量接入白名单服务端排序（4A 不可排序例外安全降级、非法参数 400）及表头排序交互（useTableHeaderSort）；3) 正式项目列表与导出新增四类所属产品多选筛选（NET5G/GEWU/BIG_DATA/WANGWU）。
- **架构与迁移注意点**：新增 Flyway 迁移 V99__formal_merges_and_governance_permissions.sql（零触发器，幂等回填默认与授权表并保护显式撤权 tombstone，写入 MIGRATED 审计）；ApprovalPolicyService.formalMergePolicy 同步切至 projects.merges:edit；移除 FormalGovernanceService.resolve 旧 :view 回退分支；前端 Preferences 新增 hiddenCustomized 兼容旧缓存。
- **验收结论**：第 1 轮 QA E2E/视觉/离线全通过，DEF-01（4A 不可排序例外降级）已于 b347707 修复，负责人已明确批准高危变更并放行免二轮 QA AI 复测。

### 2026-12-27 | [标准闭环] 按业务域整合端到端测试，修复商机驾驶舱和审批详情显示问题
- **分支 / 需求目录**：`Pluto-sun/feat-pr4-3c-opportunities`（`无`）
- **核心变更**：3C 整合商机与工作流，3D 整合计收、排产与能力测试。清理 54 份旧测试文件，245 个场景均有对应覆盖。商机切换阶段时保留已应用的统计月份，统一近期商机变动列表的中英文行高，修复重大变更对照表目标值表头右侧裁切。
- **架构与迁移注意点**：日常回归按域选取用例，公共组件变更自动加跑 shared，也可单独运行 shared，仅执行前端及所选浏览器测试。全量回归覆盖七域与 shared，交叉用例去重。无数据库迁移。
- **验收结论**：开发全量通过单测 317、集成测试 370、前端纯测 38、格式与构建，Chromium 的 LOCAL_ACTOR 216 例、SESSION 29 例均通过。独立 QA 首轮 Chrome 通过 242 例，Firefox 通过 241 例、超时 1 例，两者各按计划跳过的 3 例均在 Chromium 专项通过。冻结头 65e2ce56 仅定向复验 Firefox 计收超时用例，通过并关闭 FF-01，其余沿用首轮证据。Edge 仅收集。

### 2026-12-27 | [快捷通道] P1/P2 测试门禁收尾
- **分支 / 需求目录**：`Pluto-sun/test-p1-wrapup`（`无`）
- **核心变更**：门禁清理过期 Flyway 资源，旧前端测试去重并入纯测。
- **架构与迁移注意点**：无业务及数据库迁移。
- **验收结论**：前端纯测、脚本及构建通过，浏览器待验。

### 2026-12-27 | [标准闭环] 计收联合判重纳入产品名称
- **分支 / 需求目录**：`feat/2026-12-revenue-unique-key-product-name`（`docs/spec/features/2026-12-revenue-unique-key-product-name`）
- **核心变更**：数字化、智能化计收全链路按七字段判重，其他六项相同且产品名称不同可并存，网络化继续豁免。
- **架构与迁移注意点**：旧 V99 库须先完成获批的 V1 基线切换。V2 新增持久化生成列并重建唯一索引，须审批并评估锁表与空间。回退前停写，核查并处理六字段冲突，或恢复迁移前一致性备份并核对增量。
- **验收结论**：冻结 088942e 首轮独立 QA 定向 AC-01～05 通过，未部署。

### 2026-12-27 | [快捷通道] 统一计收费用账期筛选、统计和正式项目年份
- **分支 / 需求目录**：`Pluto-sun/fix/fee-month-key`（`无`）
- **核心变更**：正式项目按费用账期同步年月。计收列表、导出和按条件批删兼容 month 与 feeMonth，默认按费用账期倒序，保留月账期展示与手动排序。年度、驾驶舱和排产汇总排除非法费用账期。
- **架构与迁移注意点**：V3 回刷有效及被合并正式项目的计收年份，非法账期保留明细和金额但不贡献年份。迁移命中高风险门禁。
- **验收结论**：本地 formal,revenue --e2e 通过，单测 168、集成 132、前端 67、格式和构建通过，desktop LOCAL_ACTOR 37、SESSION 4。未部署。

### 2026-12-27 | [快捷通道] 稳定 Ubuntu 九例定向 E2E 测试
- **分支 / 需求目录**：`Pluto-sun/fix/ubuntu-e2e-nine`（`无`）
- **核心变更**：限定四处一级标题，等待排产只读态、商机全部阶段和督办筛选完成后再操作。
- **架构与迁移注意点**：仅测试，无产品或迁移变更。四处 session 测试路径命中高危门禁，合并前须审批。
- **验收结论**：开发两轮各 9/9，Linux 独立验收 9/9，零重试，清场通过。

### 2026-12-28 | [标准闭环] 正式项目按筛选跨页软删
- **分支 / 需求目录**：`feat/2026-12-formal-delete-filtered`（`docs/spec/features/2026-12-formal-delete-filtered`）
- **核心变更**：具备查看和删除权的系统管理员可按已应用筛选跨页预检，五分钟内凭一次性票据强确认，锁内复核后整批软删并审计。
- **架构与迁移注意点**：无表结构迁移。回退前后端不会恢复已软删记录，恢复需依据审计与备份核对编号、关联及后续变更，另行审批。
- **验收结论**：QA 冻结 f07d116，AC-01～06 通过（报告 32470cb），高危命中待人工确认，暂缓合入。

### 2026-12-28 | [快捷通道] 账号管理支持按角色联动筛选省份和地市
- **分支 / 需求目录**：`fix/account-region-filter`（`无`）
- **核心变更**：切换省份清空原地市，切换角色清除不适用的条件，刷新保留筛选。
- **架构与迁移注意点**：用户列表接口新增可选 provinceId 和 cityId，校验省市归属，分页与总数共用筛选条件。无数据库迁移。
- **验收结论**：QA 通过，P0/P1/P2 均为 0。admin 单测 124、IT 79、前端 47，格式、构建及 Chromium、Firefox 定向用例通过。

### 2026-12-29 | [标准闭环] 计收角色省市区域隔离与公共地市归一化
- **分支 / 需求目录**：`feat/2026-12-revenue-region-scope`（`docs/spec/features/2026-12-revenue-region-scope`）
- **核心变更**：落地计收省/市角色区域隔离：新增公共三级地市归一化器 ProvinceCityMatcher，CITY_REPORTER 仅读写本省本市非具体组织记录且写入口地市留空自动兜底本市、跨省/具体组织/他市拦截，省级角色按来源本省/组织映射本省/认定归属省三路并集可读且跨省认定归属记录只读，保留全国角色、INTERFACE_REVIEWER 与全国汇总例外。
- **架构与迁移注意点**：新增 Flyway V4__revenue_region_scope.sql：为 revenue_entry 幂等增设 city_id、STORED 生成列 recognized_province_id、复合索引与外键（零触发器）；读范围分支零 JSON 提取与零 LIKE 扫描。
- **验收结论**：QA 于 347b871 签署验收通过（AC-01~AC-08 全绿，后端单测 152/152、集测 166/166、前端单测 72/72 与构建全绿，获负责人免审批直接合入 main 授权）。

### 2026-12-29 | [标准闭环] 系统管理支持账号批量导入
- **分支 / 需求目录**：`feat/2026-12-account-batch-import`（`docs/spec/features/2026-12-account-batch-import`）
- **核心变更**：管理员可下载配置化模板、预检修正、勾选并统一设置初始密码后创建账号，数科角色名称同步更新。
- **架构与迁移注意点**：Flyway V5 增加 account_import_task 和 account_import_lock，MinIO 使用 account-imports/。账号导入及模板仅限启用的系统管理员，事务复核并逐账号审计。高危变更已获事项 7 e128 批准。
- **验收结论**：第三轮验收通过，P0/P1 清零，保留一项 P2，单格含密码关键词的残缺行可能触发整表拦截。

### 2026-12-29 | [标准闭环] 正式项目按归属或来源省市可见
- **分支 / 需求目录**：`feat/2026-12-formal-region-scope`（`docs/spec/features/2026-12-formal-region-scope`）
- **核心变更**：省、市账号可查看归属或来源命中的项目，双命中去重，仅来源命中时只读。写权限及关联商机范围不变。
- **架构与迁移注意点**：V6 新增来源省市 ID 和索引，V7 分批幂等回填，后续写入同步归一来源省市。
- **验收结论**：冻结版 d1501a3 独立 QA 通过，正式项目与商机门禁含双认证 E2E 通过，P0/P1 清零。负责人已批准高危变更检查通过后合入，未部署。

### 2026-12-29 | [标准闭环] 意见收集箱
- **分支 / 需求目录**：`feat/2026-12-feedback-box`（`docs/spec/features/2026-12-feedback-box`）
- **核心变更**：新增顶栏意见提交、本人查询与图片上传，管理员可筛选、处理、回复和软删。
- **架构与迁移注意点**：V8 新增 system_feedback，图片受控访问并调整备份范围，DDL 及鉴权权限变更已获负责人批准。
- **验收结论**：独立 QA 通过 AC-01 至 AC-08，P0/P1 为零，Edge 豁免，超长内容横滚列为 P2。

### 2026-12-29 | [标准闭环] MinIO 附件默认同源代理及旧配置升级
- **分支 / 需求目录**：`feat/2026-12-minio-same-origin-proxy`（`docs/spec/features/2026-12-minio-same-origin-proxy`）
- **核心变更**：上传、下载和预览使用实际桶相对路径，代理隔离应用凭据并固定内部签名 Host，保留多入口限制。
- **架构与迁移注意点**：无表变更。保留旧端口与独立文件站点，切换前等待在途传输，回滚按包内 minio-upgrade.md 同步恢复应用及代理。
- **验收结论**：配置定测和静态检查通过，真实 Nginx、浏览器及全量验证待收尾。

### 2026-12-31 | [标准闭环] 格物设备明细独立导入与清单退役
- **分支 / 需求目录**：`feat/2026-12-gewu-devices-standalone`（`docs/spec/features/2026-12-gewu-devices-standalone`）
- **核心变更**：明细导入按项目名称复用或自动建档，删除最后一条有效明细时软删主项并释放名称。旧清单入口重定向至明细列表。
- **架构与迁移注意点**：V9 物理删除默认权限与角色授权表中六个旧清单权限键，包含已软删授权。升级前备份自定义授权、撤销状态及业务数据和附件。
- **验收结论**：独立 QA 通过，P0/P1/P2 均为零，隔离库 V8 升 V9 和两种认证模式验收通过。

### 2026-12-31 | [标准闭环] 系统体验与台账双格式导出
- **分支 / 需求目录**：`feat/2026-12-system-ux-export`（`docs/spec/features/2026-12-system-ux-export`）
- **核心变更**：统一列宽、遮罩保护、刷新策略与顶栏入口，9 张台账可按授权字段导出 XLSX 或 CSV。
- **架构与迁移注意点**：无新增 DDL，商机任务快照记录格式，旧任务兼容 CSV。
- **验收结论**：初验打回后仅修正五项测试，定向复验 10/10，负责人免二次 QA 并确认七项高危，须应跑 CI 全绿后合入，不部署。

### 2027-01-01 | [快捷通道] Flyway 时间戳与并发合入治理
- **分支 / 需求目录**：`chore/2026-12-flyway-and-merge-governance`（`docs/spec/features/2026-12-flyway-and-merge-governance`）
- **核心变更**：开启乱序迁移，CI 校验历史不可变及时间戳唯一，新增只读合入三态检查和高危确认模板
- **架构与迁移注意点**：历史 V1–V9 保持不变，无新增生产迁移，后续脚本须兼容存量补跑
- **验收结论**：本地单测 416 项、治理 3 项、门禁 18 项通过，隔离 MySQL 8.4 乱序验证成功，未部署

### 2027-01-01 | [标准闭环] 统一审批撤回与业务规则调整（#48）
- **分支 / 需求目录**：`feat/2026-12-biz-rules-approval`（`docs/spec/features/2026-12-biz-rules-approval`）
- **核心变更**：四域支持发起人撤回待审申请，已上线智能体移除两项计收字段，正式项目按四产品签约额的 94% 判定计收完成，商机移除钢铁版并保留钢铁行业。
- **架构与迁移注意点**：新增两份迁移，回填差异状态并置空钢铁版后更新约束。生产执行前须获批、停写并验证按 ID 备份可恢复。
- **验收结论**：9e150ab 验收通过，Chromium 12 项通过，三项 P2 测试缺口，无 P0/P1。

### 2027-01-01 | [标准闭环] 四个站内驾驶舱选省与计收产品筛选
- **分支 / 需求目录**：`feat/2026-12-cockpit-upgrade`（`docs/spec/features/2026-12-cockpit-upgrade`）
- **核心变更**：四舱按授权切省或锁省，刷新保留选择，计收省分柱图支持全部与四类产品切换。
- **架构与迁移注意点**：选省与原行权限取交集，计收缺省柱图保留全国汇总，无数据库迁移。
- **验收结论**：Chrome、Firefox 独立验收通过，Edge 与公网地图未测，Firefox 计收独立探针超时部分由 Chrome 补验。

### 2027-01-01 | [标准闭环] 管理员操作日志（#52）
- **分支 / 需求目录**：`feat/2026-12-admin-operation-logs`（`docs/spec/features/2026-12-admin-operation-logs`）
- **核心变更**：新增管理员操作日志查询、脱敏详情和限量 CSV 导出，补齐登录与跨域批次审计。
- **架构与迁移注意点**：审计表新增 10 个可空列及 4 个组合索引，发布前核验可恢复备份、长事务及建索引空间。
- **验收结论**：首轮 P1 仅修 E2E，Chrome 无重试复验及 admin 门禁通过，负责人放行，Edge 未测。

### 2027-01-01 | [快捷通道] 修复商机缺少地市时月末快照补写失败
- **分支 / 需求目录**：`Pluto-sun/fix/monthly-snapshot-city`（`无`）
- **核心变更**：查询地市名称时跳过空地市 ID，保留对应商机并将快照地市名称写为空。补充回归测试并登记。
- **架构与迁移注意点**：沿用现有快照口径，无表结构变更或数据迁移。
- **验收结论**：QA 定向验收通过，12 项测试全部通过。隔离 MySQL 和 MinIO 环境两次启动均为 UP，12 月补写 2 条快照，含空地市记录，重启后无重复。
