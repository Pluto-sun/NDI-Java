# 测试验收报告（05-qa-report）

- **测试轮次**：第 3 轮独立定向复验；冻结 SHA `3d600828ef1c96b7ddc32365cd0954094ead2080`。
- **验收结论**：**不通过**；年度快照双浏览器失败，专项覆盖边界尚存；不要求继续追加研发迭代，不将测试错误直接定性为产品故障。
- **高危初筛回执**：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/shared/ui/AuthSplitShell.tsx`
- **证据根**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-cockpits/qa-artifacts/`；以下 `r3/` 相对此根。
- **冻结核对**：HEAD 一致，`git diff --stat 9d448c6..3d60082` 仅 revenue/scheduling E2E 与 negative-amounts 三份测试（119 增/52 删），产品源码及视觉零修改；既有未跟踪 `frontend/node_modules` 保留。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 实际执行 / 证据 |
| :--- | :---: | :--- |
| 静态客户端 | PASS | frontend 目录 `node --test tests/cockpit-negative-amounts.test.mjs`，1/1；真实 SVG/负值 series/零线柱校验，`r3/static-client.log` |
| PC 定向 E2E | FAIL | Chrome/Firefox 共 10 项，8 过/2 败；计收各 2/3、排产各 2/2；`r3/e2e.log` |
| 视觉与黑盒专项 | PARTIAL | 双浏览器探针完成 exit 0，但有选择器/造数/测量缺陷，不能视为验收通过；`r3/probe-summary.json` |
| 离线合规 | 沿用 | 产品零修改，沿用二轮 `r2/offline-scan-resume.txt`；本轮不冒充重新扫描或全站复验 |

## 2. 逐项根因、影响及建议
- **QA-03a（未关闭，测试滚动目标错误）**：数科/数智排行文本及10项断言现已通过；Chrome/Firefox 均在 `revenue-cockpit.spec.ts:195` 金额差距列 `toBeInViewport` 失败，ratio 0，首个 1440×1000 即停止，后续视口/断言未执行。
- 测试第190行滚动 `.ant-table-content`；`cockpitDark.css:1246-1260` 明确外层 `.ndi-ck-table-fill` 承担横纵滚，内部 content 为 `overflow:visible !important`。封板允许异形屏横向滚动，不能把未滚到目标列直接判为产品不可达；建议后续测试滚动真实外层并保留列/组织 sticky 可见断言，当前不修改测试、不宣告整张表可达通过。
- **QA-03b（关闭）**：双浏览器趋势 2/2 通过，保留焦点合计 -25、分类精确读数及混合月份净额断言；客户端静态1/1补证真实负值 SVG。
- **QA-03c（关闭）**：排产年度汇总 Chrome/Firefox 2/2，后运行 Firefox 未再发生 reviewer 归属409；包含各自年度造数、KPI/地图/TOP10/31省图及视口检查。
- **单页/公共影响**：本轮年度快照失败集中于计收测试滚动目标；不证明产品列不可达，也不恢复封板视觉。公共下钻/权限与四屏舞台以黑盒实际输出及未覆盖清单为准。

## 3. 实际命令、证据与范围
- E2E：`NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh revenue-cockpit.spec.ts scheduling-cockpit.spec.ts --project=chrome --project=firefox`。
- E2E 原始 trace/截图/report：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-vrVSXh7P/`，exit 1；Doctor PASS，冻结 commit 对应 JAR SHA256 `beb9f924be31e15bf09a2a686861c7fe38dddd205f8a91bc135fdc8b017fc382`。
- 静态首次从根目录误执行，依赖解析失败记录 `r3/static.log`；改从其 frontend 工作目录运行后通过，未改代码。
- 黑盒：`.agents/skills/verify-ndi-java/helpers/run.sh --exec 'node /Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-cockpits/qa-artifacts/r3/qa-cockpit-probe-r3.mjs'`。
- 探针仅复制二轮脚本、输出目录改为 r3，并修复 selectActor 登录前等待账号页/应用壳及进入后壳就绪；其余判定保持原样，未弱化断言。
- 不执行：无参全量 IT、全量 E2E、Edge、SESSION 及二轮已绿 cockpit-polish/wangwu/workbench/pack1 模块；沿用二轮证据，不将其计入本轮10项。
- 遵守 item59：真实全国离线 GeoJSON；1920×1080 零滚轴，异形屏允许单向滚动且须可达；1280×720 属16:9；项目地图 roam:false 且取消下钻；34省裸按钮永久移除。

## 4. 黑盒专项与 Cleanup
- 探针 Doctor PASS，JAR 哈希与 E2E 一致；原始日志/exit：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-QDbaMJgm/`；摘要 `r3/probe-summary.json`，截图 `r3/screenshots/`，下载 `r3/png-exports/`。
- **舞台几何实际通过**：计收/排产/万悟两浏览器共24条，1920×1080与1280×720零滚轴；1440×850仅横滚71px，1600×760仅纵滚140px，舞台起止边缘可达、16:9且无侧栏，无 console/page/坏响应。此为舞台边界，不替代表格内部所有行列检查。
- **项目舞台未验证**：8条均 `hasStage:false`，探针使用旧 `workbench-board`，真实源码 `WorkbenchPage.tsx:291` 为 `project-dashboard`；`viewportIssuesCount:0` 排除了缺舞台记录，不能采信为四屏全通过。仅登录等待获授权修改，本轮保留此缺陷。
- **项目地图通过**：Chrome/Firefox roamBefore:false，滚轮后 zoom/center 不变，点击留在工作台；无相关 console/page/坏响应。
- **PNG部分通过，3x未证实**：双浏览器四屏8次均真实下载且PNG魔数正确；项目2106×1008、计收1938×948、排产1923×981、万悟1194×528。探针抓到导出按钮图标SVG宽15，ratio为79.6~140.4，非图表宽；不能证明3x，建议后续以目标图表实际宽高同时核对。
- **下钻部分通过**：固定1440×850，双浏览器三地图+两柱图共10次导航/广东UUID正确，计收排产12个月正确；排产/万悟marker可见。计收造数400，markerVisible:false，不能宣告计收落库目标内容通过；三个地图的reloadHasShell均false，源码目标壳锚点/等待未核验，不直接归为产品刷新缺陷。
- **1280×720下钻未执行**：原探针第351行先恢复1440×850再执行地图/柱图；本轮几何覆盖1280不等于下钻覆盖1280，沿用二轮下钻也不能补证。
- **权限部分通过**：reporter在万悟点击广东后仍留原页（blocked:true）；计收无权限布尔表达式在导航万悟后检查URL，且接受空数据，不构成拒绝访问证明。完整无权限角色矩阵及越界过滤请求拦截未验证，建议后续独立校验目标页/HTTP403及真实过滤响应，不将布尔true当作全通过。
- **Cleanup**：两个runner均已trap down；结束 `docker compose -f docker/compose.e2e.yml ps -a -q` 为空，18080/18081/15173无监听，日志/trace保留；未触碰日常环境。
- **交付范围**：仅本地提交本报告，产品与仓库测试源码零修改；未push/PR/merge。脚本缺陷受仅修复selectActor范围限制保留，已将未证实项明确列出，无继续研发迭代要求。

## 5. 历史归属与状态演变
- 首轮冻结 `d1051d8b919289c0e8d9e8641657d8fad69e1c82`，不通过；报告提交 `58acc1d`，保留历史事实。
- 二轮冻结 `3b9d49ae4dc499619e24b6b9442ac20b3bb105dd`，不通过；报告提交 `9d448c6`；核心下钻20/20、SESSION6/6，黑盒账号前置失败；第三轮仅测试修复，未改产品。
- QA-01：首轮公共下钻P1 → 二轮核心通过、专项待补 → 第三轮依黑盒输出判定，缺失覆盖不冒充通过。
- QA-02：首轮 Drawer/Table 废弃错误P1 → 二轮关闭 → 第三轮沿用，无重复跑。
- QA-03：首轮旧断言多处失败 → 二轮计收/排产测试仍失败 → 第三轮03b/03c关闭，03a滚动目标失败仍未关闭。
