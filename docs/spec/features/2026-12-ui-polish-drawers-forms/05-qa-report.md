HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/backups.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/LoginNameDialog.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:frontend/src/shared/ui/ledgerFilters.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs

# 测试验收报告（05-qa-report）

- **测试轮次** 第 1 轮，冻结 be622688484f96e559615c633c4189b70eca9f20。起检 HEAD 一致，git diff --stat 和 status 均空。
- **验收结论** 待修复。P0 为 0，P1 为 1，P2 为 3（含两项自动化问题）。仅 PC Chrome、Firefox，各自独立重建数据库。按要求跳过 Edge，未做全站或全量后端验证。
- **本地证据目录（不入 Git）** /Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-drawers-forms/qa-artifacts/
- 命令见 commands.txt、session.sh、local.sh、probe.sh、retry.sh、refine.sh。各日志首行定位独立 runner 目录，内含 Doctor、退出码、results 截图和 trace。
- SESSION 5/5、5/5。LOCAL_ACTOR 首轮 Chrome 15/16，Firefox 13/16。Firefox 两条定向复测 0/2。批量探针按子项判断，退出码不代替结果。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | 部分 | Chrome 计收认定待审未生效、通过后生效、修改撤销核对原值。双端排产只读写拒绝、接口人移除撤销会话与导出。 |
| 端到端 E2E（PC） | FAIL | session-*.log、local-*.log、probe-*.log、retry.log、refine-*.log 及下表 |
| 视觉还原度 | 部分 | 对照 ui-preview 和 grid-*.jpg。trace 过渡帧不作最终布局判据。 |
| 离线合规 | PASS | 与 main 比对未见新增公网引用、远程字体、快捷键或生产后端变更。static.log 格式、构建及 6 项 Node 测试通过。 |

| AC | Chrome | Firefox | 核对范围及缺口 |
|---|---|---|---|
|01|通过抽测|通过抽测|另从深链保存、刷新确认客户名和查询串，进展审计可达。二页带筛选进详情、原位编辑取消、返回保留横滚及未应用输入。|
|02|通过抽测|部分|列表首次、详情修改，五字段及确认回改。空候选用 GET 夹具，非真实无审核人数据。Firefox 写入链见 T02。|
|03|历史确认|历史确认|01b 记载 Gate 2 已确认，已复看 grid.png 等定稿，未重连 5174。|
|04|通过|通过|异常 exit 37 如实返回，remaining、final-remaining、end-remaining 为空。仅 ProductionAmountMigrationIT 1、ApplicationArchitectureTest 7 通过。mounts 记录 Testcontainers MySQL 512m、runner MySQL 512m 和 MinIO 256m，无开发卷。|
|05|部分|部分|六模块、账号抽屉、评审退回与完成、设备原位编辑、格物非空 ESC、月度 Token 上传下载。未穷举子表单。|
|06|部分|部分|1440×850、1920×1080 及样板 1280×720，滚动前后几何见 metrics.txt、probe 和 refine 日志。|
|07|部分|部分|格物无匹配和清空、Token 零用量、金额单位及状态可见，未逐编号验剪贴板。|
|08|部分|部分|项目二页、设备刷新及状态返回、视图重置、排产深链通过，未全程排除瞬时全量请求。|
|09|通过抽测|失败|账号 ESC、选北京取消放弃、项目脏后退继续编辑保值及改回原值直退。|
|10|部分|部分|权限恢复及备份取消无执行。模拟首次 PUT 断网 Alert 保值，重试双击仅增 1 次请求，成功消息 1 条，未测精确 3s。|
|11|部分|部分|双模式账号隔离，SESSION 失权详情回退、接口人范围，LOCAL_ACTOR 排产只读，未穷举角色。|
|12|部分|部分|复核开发 close573/report.md 和本轮截图，审图范围见下。|
|13|通过抽测|通过抽测|备份选择器阻塞后独立探针双端各 10/10，单窗三步上传提示及关闭回原列表。导入旁路及月度分支，未重做所有导入数据提交。|
|14|部分|部分|根与登录落项目、排产深链带查询和换号通过。无项目权限首台账回退仅 navigation.test.mjs。|
|15|失败|失败|逐页等就绪、刷新、关闭重开、弹窗受阻手动入口均通过。来源存活仅 focus，来源关闭原地 /projects。未验证操作系统抢焦点。|
|16|通过|通过|首次仅展开项目或排产，六模块手动折叠、展开和站内切页保持。|
|17|通过|通过|实测均 +14px。同视口移除 main 差异 marginBottom 再恢复，折叠展开。|

### 审图及证据边界
- 双端各 78 组有效视口记录，未见横溢、双纵滚或底栏裁切。逐类肉眼核对 grid-{chrome,firefox}{1440,1920,1280}.jpg、grid-actions-*.jpg 与 extra.jpg。正常页及异常页分开判读。
- 项目查看、普通编辑、人员配置、审计、新建和失败提示，计收新建、来源详情、首次及修改认定，排产新建和详情，审批详情。样板窄窗头尾可见，字段与右下操作无重叠。
- 格物非空明细、设备查看及原位编辑、万悟和两种智能体、转上线、Token、评审申请及决策。长表单分组清晰，正文滚动时底栏位置稳定。
- 账号、改登录名、密码及重置、接口人、督办、备份确认。中层双列及宽层多列无明显错位。projectNew 是管理员权限提示，可填版看 projectWrite。Chrome reviewDetail 误用响应外层 id，仅按 reviewOwner 验收。
- runner 状态见 index.txt，独立探针 trace 另存本目录 *-trace.zip。初次 Firefox 探针在后台视口切换停滞，终止本次探针后重建隔离库，refine-firefox.log 为复跑依据。Chrome 首探针精确按钮名、原生必填和开发模式重复读取影响断言，复验按提交按钮、原生 invalid 及全次空候选读取核实。
- 未逐一审查附件压缩上传、导出、交接、组织归属、重大变更等低频表单，也未穷举每层加载和真实服务端错误。未覆盖项不计通过。

仓外格物代理单列。仅本地 /external/gewu/ 暂不可用页，未验证真实代理、VPN、公网或外部登录。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- P1 F01 [前端逻辑缺陷] LOCAL_ACTOR 管理员在 /projects 展开驾驶舱，按项目、计收、排产、格物、万悟连续点两轮，不等待子页加载。预期同一命名窗显示万悟，双端各 10 次 open/focus、两标签及 URL 正确，实际落“选择账号”，返回工作台不可见。见 probe-*.log rapid、refine-*.log、*-rapid.jpg，移除 open/focus 记录后双端再现。归属前端导航与本地身份初始化，未外推 SESSION。
- P2 T01 [测试脚本] 双端 pack2-antd-health.spec.ts 1440×850 进入备份页，预期定位创建备份后继续十路导入，实为“plus 创建备份”，精确匹配超时。见 local 两端 results/pack2*/error-context.md。归属 E2E 选择器。

- P2 T02 [测试脚本] Firefox revenue.spec.ts:92 创建计收后 URL 已变，预期关闭详情再换号，实际 switchActor 提前查询弹层，随后抽屉遮住账号菜单，10 秒超时。首次和独立复测均复现，见 local-firefox.log、retry.log。归属 E2E 等待时序，未证明 Firefox 审核写入。
- P2 F02 [前端交互缺陷] Firefox overlay-history.spec.ts:29 筛选页新建→输入→后退继续→清空取消→再新建填“待放弃”立即 Esc。预期出现放弃确认，实际输入仍在且 10 秒无确认。两次独立库复现，见 local-firefox-run、retry-run 的 results/overlay*/trace.zip。补验 Firefox 即填即按两次均漏首键，第二次按或先等 650ms 均弹确认，Chrome 三次均正常。见 refine-firefox.log 和 firefox-miss.jpg。归属弹窗键盘处理，无丢值证据。

## 3. 本轮已关闭历史缺陷
- 账号 plus 入口及退出换号恢复旧筛选均已双端实跑通过。
