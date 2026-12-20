# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮独立定向复验（接力收尾）；冻结 SHA `3b9d49ae4dc499619e24b6b9442ac20b3bb105dd`。
- **验收结论**：**待修复（不通过）**；QA-03（P1）未闭环，黑盒专项未完成；未确证新增产品 P0/P1，不将测试前置失败归为产品故障。
- **高危初筛回执**：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/auth/LoginPage.tsx, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/shared/ui/AuthSplitShell.tsx`
- **证据根**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-cockpits/qa-artifacts/`；下文 `r2/` 均相对此目录。
- **基线核对**：接力开始 HEAD 与冻结一致，受控文件干净；既有未跟踪 `frontend/node_modules` 原样保留。仅修改本报告，无产品/测试代码修改、push、PR 或合入。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 实际执行与证据 |
| :--- | :---: | :--- |
| 静态与接口结果 | PARTIAL | 既有 `r2/static-checks.log` format/build 通过，5 个测试文件 4 过/1 失败（negative-amounts 的 esbuild CSS 无输出路径）；非全绿 |
| PC 定向 E2E | FAIL | 既有 LOCAL_ACTOR Chrome/Firefox 37/44 通过；2 项历史冲突排除后为 37/42，仍 5 失败；SESSION 6/6 通过 |
| 视觉与黑盒专项 | BLOCKED | 接力重跑探针 Doctor PASS，但账号选择前置未完成，地图定位超时退出 1，无 `probe-summary.json`；不得采用登录页截图作为舞台通过证据 |
| 离线合规 | PASS | 接力直接 rg 扫描 `frontend/index.html` 与 `frontend/src` 的 ts/tsx/css/html，零 HTTP/CDN/外部字体命中；`r2/offline-scan-resume.txt`（空文件即零命中） |

## 2. 逐缺陷复验与未关闭项
- **QA-01（原 P1，核心下钻已通过，专项边界待补）**：`cockpit-polish` 双浏览器 20/20；三屏真实全国离线 GeoJSON 地图、计收/排产柱图分别在 1920×1080 与 1440×850 点击成功，UUID、年度 12 month、目标台账请求与 PNG 断言通过，公共 NaN 点击修复获实际覆盖。来源 `run-CF0EpK1v`，不扩大为所有列表逐行过滤、1280 下钻或无权限矩阵通过。
- **QA-02（原 P1，已关闭）**：`workbench` 2/2、`pack1-antd-health` 4/4 与万悟 6/6 通过，Drawer/Table 相关 console guard 无原废弃错误；仅代表实际执行页面和交互，不宣告全站全路径零错误。
- **QA-03（P1，未关闭；测试契约/造数缺陷）**：计收 2/6，排产 3/4，万悟 6/6，SESSION 6/6；原 KPI/焦点读数、窗口复用、客户键盘与恢复部分已通过，以下仍阻断定向矩阵全绿。
  - **QA-03a**：Chrome/Firefox `revenue-cockpit.spec.ts:159` 仍以 `tbody tr.ant-table-row/rowheader` 定位 TOP10；源码 `RevenueTables.tsx#RevenueRanking` 已使用 RankBarList，失败快照实际有数科/数智数据。预期更新等价用户断言，实际各 1 失败，非组织数据缺失。
  - **QA-03b**：Chrome/Firefox `revenue-cockpit.spec.ts:258` 焦点读数“合计 -25 万元”通过后，旧“负值（冲减）”文案不可见各 1 失败；`RevenueTrend.tsx` 当前仅展示金额 detail，需对照封板契约修复等价断言或确认文案要求，不要求视觉回退。
  - **QA-03c**：Firefox `scheduling-cockpit.spec.ts:139` 造数分配 reviewer-provinces 返回 409 `IDENTITY_REVIEWER_PROVINCE_CONFLICT`，未进入年度数据 UI 断言；Chrome 同用例通过。跨浏览器省份归属前置仍未隔离，不将其记作排产产品计算失败。
- **QA-R2-PROBE（验收前置阻塞）**：接力运行既有 `qa-cockpit-probe-r2.mjs`，第 362 行等待项目地图超时；截图为选择账号页。第 174 行 `heading.count()` 即时判断在渲染前为 0 时跳过登录，缺乏已进入目标页断言；本次未修改脚本，也未重复盲跑。
- **静态测试边界**：negative-amounts CSS 打包失败为测试装配问题；旧离线扫描存在 `rg: command not found`，其旧 ZERO_EXTERNAL_CDN 无效，已由接力实际扫描补证。

## 3. 实际执行、影响范围与未执行矩阵
- **已有完整证据复核**：LOCAL_ACTOR 命令 `NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh cockpit-polish.spec.ts revenue-cockpit.spec.ts scheduling-cockpit.spec.ts wangwu-cockpit.spec.ts workbench.spec.ts pack1-antd-health.spec.ts --project=chrome --project=firefox`；文件名匹配额外带入 attribution-workbench 2 项，按第 4 节排除，保留原始 7 失败记录。
- **已有 SESSION 复核**：`logout-resume` Chrome/Firefox 共 6 项，日志与退出码完整，Doctor PASS，未重复启动；登录与 403/404 目的地回退已覆盖。
- **实际 E2E 视口**：下钻 1920×1080/1440×850；pack1 三视口健康及万悟正常/窄 PC 用例通过；计收四视口用例在前置旧表格断言处失败，不能声明四视口完成。
- **接力执行**：`.agents/skills/verify-ndi-java/helpers/run.sh --exec 'node /Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-cockpits/qa-artifacts/r2/qa-cockpit-probe-r2.mjs'`；Doctor 记录冻结 SHA 与 JAR SHA256，exit 1，账号前置失败后不采信视口指标。
- **公共/单页影响**：地图/Chart 下钻公共修复受双浏览器实际点击覆盖；项目工作台与万悟 Antd 交互通过；计收和排产测试前置仍须返修。历史首轮主壳/ErrorBoundary/权限证据未冒充本轮复验。
- **尚未完成**：探针四屏 16:9 完整起止可达、1600×760 纵滚、项目地图滚轮/不下钻专项、四屏 3x PNG 魔数尺寸、完整无权限/越界过滤专项；已有 E2E 的部分等价覆盖不能替代整项完成。
- **不执行**：无参全量 IT/全量 E2E、Edge、生产部署、真实公网地图；未改产品/测试/历史冲突规格。

## 4. 裁决、历史冲突与后端边界
- 遵守 item59：严格保留暗黑 16:9；1920×1080 零滚轴，异形屏单向滚动允许且须完整可达（1280×720 本身也是 16:9）；真实全国离线 GeoJSON；项目地图 roam:false 且取消下钻；34 省裸按钮永久移除，万悟客户键盘展开/收起等价覆盖通过。
| 差异项 | 关联 AC | 源码 / 测试锚点 | 用户影响 | 等价覆盖建议 |
| :--- | :--- | :--- | :--- | :--- |
| `IntelligenceController` 能力边界 | AC-10（零后端改动） | `src/main/java/com/pluto/ndi/capabilities/IntelligenceController.java#L47-L60`（`list` 仅支持 `provinceId/reviewer/place/progress`）；`frontend/src/shared/cockpit/ledgerDrill.ts` | 万悟仅地图支持按 `provinceId` 下钻；状态/环节柱图与客户排行无法按该维度过滤 | 不伪造无效 URL；保持地图省分下钻为本期边界，状态/环节/客户过滤另立后端增量需求 |
| `workbench-history.spec.ts` | AC-05/07/08 | `frontend/e2e/workbench-history.spec.ts`（`mountAnalysis` 后断言已删「高级经营分析」与 `snapshot-kpi`） | 旧高级分析页已由封板 16:9 暗黑大屏替代 | 历史月报统计逻辑由后端 `*IT` 守卫，前端由 `workbench.spec.ts` 替代并在后续切片退役旧规格 |
| `map-stage-filter.spec.ts` | AC-08 | `frontend/e2e/map-stage-filter.spec.ts`（断言已删 `项目区域分布` 地图阶段多选与 `map-regions`） | 地图阶段多选与底部省分列表已净化/替换 | 由 `workbench.spec.ts` 阶段切换与卡片头筛选断言等价覆盖 |
| `map-attribution-range.spec.ts`（含 `attribution-workbench.spec.ts`） | AC-10 封板 | `frontend/e2e/map-attribution-range.spec.ts`（断言地图下钻至「地市统计」）；`attribution-workbench.spec.ts`（断言旧「经营总览」） | 人工闸门 2 已明确取消项目管理地图下钻 | 严禁恢复项目下钻；由 `workbench.spec.ts` 覆盖地图 `roam:false` 与不下钻，后端归属区间由 `*IT` 守卫 |

## 5. 二轮证据及 Cleanup
- E2E：`r2/e2e-local-matrix.log`、`r2/e2e-session-matrix.log`；隔离 trace/report 根 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/` 下 `run-CF0EpK1v`（exit 1）与 `run-yuldKJeC`（exit 0）。
- 接力探针：`r2/probe-r2-resume.log`、`run-KvACnI2o`（exit 1，Doctor PASS）；旧 `r2/probe-r2.log` 为 networkidle 中断，不计通过。`r2/screenshots/` 部分已被本次登录页截图覆盖；`r2/png-exports/` 旧文件无本次摘要佐证，不作本次通过依据。
- Cleanup：上述 runner 均有容器 down 日志；接力结束确认 `docker compose -f docker/compose.e2e.yml ps -a -q` 为空，18080/18081/15173 无监听；未启动或清理日常环境，证据均保留。

## 6. 首轮历史结论与归属（每条 1 行）
- 首轮 `d1051d8b919289c0e8d9e8641657d8fad69e1c82` 不通过（首轮报告提交 `58acc1d`），历史事实保留，当前以本轮结论为准。
- QA-01：首轮公共零值地图/柱图下钻 P1；本轮核心 20/20 通过，专项权限与完整矩阵待补。
- QA-02：首轮工作台 Drawer/万悟 Table 废弃错误 P1；本轮定向交互通过，关闭。
- QA-03：首轮多页 KPI/窗口/键盘/SESSION 旧断言 P1；本轮部分关闭，计收旧断言及 Firefox 排产造数冲突未关闭。
