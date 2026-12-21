# 测试验收报告（05-qa-report）

HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/session/administration.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/rolePermissions.css, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/DeviceFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx, AUTH/SEC:frontend/src/shared/ui/FilterForm.tsx

- 第 2 轮定向复验，冻结 `aa38914a951ba01bfa322f6ddba0458bea78250f`，开始时工作区干净。相对 `67bbfcfd1b35bb5570b27ea6402cbee768c308ae` 变更 21 文件，406 增、154 删。
- **定向验收通过，保留 3 项 P2**。P0/P1 均 0，L05 两行展示未达标，另有两处原例定位问题。高危审查与合入另行决定。
- 证据 D 为 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-ledgers/qa-artifacts/round2-aa38914/`。首轮未改且已通过项沿用上级目录及 independent/measurements.csv，未计为本轮执行。
- 从工作树根用 D 下 `bash run SESSION`、`bash localrun LOCAL_ACTOR`、`bash checkrun SESSION`（脚本用绝对路径）串行调用 verify-ndi-java/helpers/run.sh --exec。重跑需独立证据目录，localdrive 由 job 执行补测、end 结束。各日志首行指向底座证据。
- 外置 tests.cjs、start.cjs、probe.cjs、matrix.cjs、return.cjs、views.cjs、timer.cjs、last.cjs、chrome.cjs、firefox.cjs 及 msg/、backup/。以 summary.py 汇总的 measurements.csv、finalchrome/finalfirefox.log 为准，过程截图与 trace 保留在 D。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口与落库 | 定向通过 | 无后端差异，首轮 82 项 IT 沿用。格物新增 POST 200 后重载可见。审核交接后旧会话、越界项目与旧导出被拒。备份校验见下。 |
| PC E2E | 有残留 | LOCAL_ACTOR 原例每浏览器 9 条，Chrome 4 过 5 败、Firefox 3 过 6 败。SESSION 每浏览器 3 条，均 2 过 1 败。无跳过，外置复测另列。见 local.log、session.log 及各自 JSON。 |
| 视觉 | L05 未关闭 | Chrome、Firefox × 1920×1080、1440×850、1280×720 × 9 页共 54 组。宽屏双占比均 ≤35%，完整行 ≥8，主区和文档横溢出、嵌套 Card 均 0。 |
| 离线合规 | 通过 | 增量未见公网资源及依赖改动，frontend 下 npm run format:check && npm run build 通过，保留构建体积提示，见 build.log。 |

- CSV 的 0/1/2/3/6/7/8/15/16 依次为项目、计收、排产、格物部署、万悟、上线、开发中、备份、督办。备份用首项代替表头，督办量失败表，空态另见 start.log。主区自然纵滚后末行和分页完整可见，七张业务表 region ≥320px。右固定动作按横滚两端坐标和 trial 核对，开发中以可用详情复测，非逐行执行。
- 1280 实点详情并关闭，筛选 URL 与表内横滚恢复。两浏览器项目、计收、格物、万悟、上线、开发中分别为 581、826、1415、220、1018、1188px，见 return.log、finalfirefox.log。
- Chrome 连删两条排产，随后阻断列表读取。提示距第二次约 5.24 秒消失，错误仍在，恢复网络后重试 20 行，见 timer.log。正常删除两浏览器均验消失。
- Firefox 并发时只读抽屉超时，原断言复跑只读、计收 2/2 通过（serial.log）。独立探针早取到加载态及不足 8 条备份，等数据就绪重测。三次 Doctor 通过，隔离容器、监听和锁已清理，见 cleanup。
- 未跑 Edge、全量回归、全量 IT 或生产验证，未逐项复跑无差异页面。无推送、合并或部署。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- L05 P2 前端视觉 AC-09。四张能力表输入“很长且需要查看更多的字段”重复 20 次。列宽已收至 204px，全量悬停提示正确，操作固定可点。但计算样式 nowrap，clientHeight 与 scrollHeight 均 21px，scrollWidth 3231/3233px，仍为单行。两浏览器 compact-ledgers 8 例均卡在 truncated=false。见 return.log 的 cell、matrix.log 的 long、*hover*.png、local*/compact*/。
- T03 P2 测试定位。SESSION backups.spec.ts:65 将常驻敏感提示与下载校验反馈同时选中，刷新后也不能要求全部 alert 消失。原例均已验真实下载与 SHA-256。外置定位区分常驻提示后 2/2 通过，含模拟 410 不再下载、刷新清错及匿名 401 和非管理员 403，见 check.log。
- T04 P2 测试时序与定位。notifications.spec.ts 标记已读后菜单退出动画期间读到旧值 2 后菜单消失，错误态铃铛名称也会改变。见 local*/notifications*/。外置脚本等计数和菜单状态，保留审批、督办、换账号及 503 恢复断言。两端通过，见 msgdone.log、calfirefox.log 和 ff-original.ts。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- L01 P1。项目、计收、排产、格物保存重载、清空键盘应用、局部刷新仍可删除，删除重载无选项。v1 键含账号路由，跨页与换账号均不可见，切回可见。views.log、finalfirefox.log。
- L02 P1。督办 1920 两端空态筛选 4.91%、表头 29.44%，10 条时 4.91%、27.50%，完整 10 行。start.log、matrix.log。
- L03 P1。格物 1280 两端主区和文档均 0px 横溢出，末行详情和分页可达。measurements.csv。
- L04 P1。两端新增设备加载后保留 device=new，取消与保存才移除，重载见新增设备。probe.log、final*.log、gewu 原例。
- L06 P2。三金额列 120.35、10.01、-- 的 td 及内容均 right。matrix.log 的 align。
- L07 P2。确认创建完整备份标题获得焦点，取消无 POST。probe.log、session*/backups*/。
- L08 P1。8 条完成备份两端完整可见行均为 8/5/3，摘要、大小、表与对象数及下载入口保留，矮屏末项与分页可达。*checkgrid15*、final*.log。
- T01 P2。计收筛选返回、金额及矮屏，排产编辑删除与只读深链 PUT 403 两端通过。local.log、serial.log。
- T02 P2。按项目行进入审核详情，两端验证撤权、导出和交接，另验 SESSION 切账号。session.log。
