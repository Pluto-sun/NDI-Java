# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（第 1 轮返工后独立复验轮）；首轮报告已原样留档于主仓库 `qa-artifacts/05-qa-report-round1.md`（首轮结论：验收不通过，3 项 P1）。
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `a69335a3ab6a6770c7ee9de67f50d49649d15bf3`（开始前 `git rev-parse HEAD` 一致、`git status --porcelain` 干净；前端 55e09c0、首轮报告提交 5281737）。
- **验收结论**：**【验收不通过】**（P1-2 未清零：核心 LOCAL_ACTOR 冒烟与大量受影响既有 E2E 实际运行失败；P1-1/P1-3/P2-1/P2-2 已清零）。
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/session/approval-self-review.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling-cockpit.spec.ts, SQL_KEYWORD:DDL变更`
- **本轮证据根目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round2/`（首轮证据未覆盖）。

## 1. 首轮缺陷逐项复验与关闭状态
- **P1-1 [前端逻辑缺陷] 导入路由双层浮窗/错误回退：已关闭**。真实 SESSION 直达 5 个导入路由均仅 1 个可见 dialog，标签为 `Excel 项目导入`/`Excel 计收导入`/`Excel 排产导入`/`Excel 格物部署导入`/`Excel 已部署格物项目明细导入`，关闭后分别回退 `/projects`、`/revenue`、`/scheduling`、`/capability/gewu`、`/capability/gewu-devices`（含 `/projects` 不再跳 `/projects/new`）；5 个列表页按钮打开正常；上传到第二步后关闭回列表、重开提示“存在未完成的导入任务·暂存验收.xlsx·上次停留在第 2 步”、继续恢复原步骤，暂存交互保留。证据：`import-modal-probe.json`、`browser-results.json`（AC10 导入项全过）、`p1-1-pending-results.json`、`screenshots/r2-import-direct-*.png`、`screenshots/p1-1-pending-*.png`。
- **P1-2 [前端逻辑缺陷] 既有前端 E2E 同步：未关闭（阻断）**。本轮真实执行官方 helper（隔离 18080/15173、当前 HEAD 构建 JAR）：
  - LOCAL_ACTOR 受影响规格 87 用例（30 个受影响规格 86 项 + 子串命中的 attribution-workbench 1 项）：**36 通过 / 51 失败**（run-3f5Te7NB，24 个规格文件失败）；单独复跑 `lifecycle.spec.ts` 仍 **1 失败 / 1 通过**（run-xTAJ671F）。
  - 核心冒烟 `lifecycle.spec.ts:23` 失败：阶段推进后详情/审批浮窗遮罩拦截顶部“切换测试账号”点击（locator 已解析但被 `dialog.app-modal` 拦截）。
  - 明确由本期界面/交互重构触发且未同步的失败：`dashboard.spec.ts:7`（仍断言已下线的 `地市分布/省分分布/dashboard-trend` 高级分析面板）、`attribution-workbench.spec.ts:6`、`recent-activities.spec.ts:5`、`workbench.spec.ts:5`（仍点击已下线“展开高级分析”按钮）、`workbench-refresh.spec.ts:5`（撤权 403 后 30s 轮询仍保留 `.dashboard-activities` 旧链接，期望 0 实得 1）、`scheduling-cockpit.spec.ts:16,140`（复用标签页未触发 popup；seedRevenue 以 local_reviewer 认定映射组织返回 403）、`design-consistency.spec.ts:4,69`（仍找已移除的“项目创建”菜单，且未适配独立驾驶舱无 `.topbar h1`）、`export-fields.spec.ts:6`（默认导出字段 11→实得 12，缺共创标杆）、`gewu-archives.spec.ts:7`（仍找已迁至设备明细页的“上传压缩包”）、`import-projects.spec.ts` 全部 11 项及 `import-preview-pagination.spec.ts` 项目导入（仍从 `/projects/new` 找已删除的“项目导入”链接）、`project-filters.spec.ts:7`（新增指标卡阶段表使 `getByRole('row')` 4→24）、`project-list-viewport.spec.ts:4`（筛选项 11→12）、`project-ui-layout.spec.ts:10`（地图标签 31→34，含港澳台）、`production.spec.ts:17`、`import-revenue-device-dec07.spec.ts:11,118`、`gewu-devices-agent-reviews.spec.ts:144,214`、`ledger-details-and-anchored-filters.spec.ts:73,319`（详情浮窗化及刷新/筛选交互不符）。
  - 同批执行中其它失败（含疑似基线存量规格断言与级联）：`revenue.spec.ts` 11 项（`地市/组织名称 *` 标签与后端 REQUIRED 不一致，首项失败后遗留导入任务导致后续级联）、`import-limits.spec.ts:27,62,144`、`design-changes.spec.ts:154`（`更多筛选条件` 在 main/HEAD 源码均不存在）、`notifications.spec.ts:5`、`module-navigation.spec.ts:4`（`.nav-module` 7→6）。
  - SESSION 受影响规格 14 用例（run-9eOjSZed）：**8 通过 / 6 失败**：官方 `project-export-download` 2/2 通过、`session/scheduling-cockpit`（年度 URL 会话恢复）1/1 通过、`session/revenue-cockpit` 1/1 通过、`session/approval-self-review` 2/2 通过；`session/logout-resume.spec.ts:46`（退出登录被“项目详情”浮窗拦截）、`session/role-permissions.spec.ts:40`（退出登录被“新增排产”浮窗拦截）、`session/import-wizard.spec.ts:6`（仍找创建页“项目导入”链接）、`session/inactivity-administration.spec.ts:15`（访问 /admin/inactivity 重定向 /workbench 而非 /projects）、`session/reviewer-provinces.spec.ts:64`、`session/role-permission-messages.spec.ts:26`。
  - 三浏览器矩阵 `NDI_E2E_BROWSER_MATRIX=1`（SESSION logout-resume `取消保持会话`，run-lbn93PQ6）：Chrome 通过、Firefox 通过、Edge 失败（`msedge` 未安装，列为[环境未覆盖]，未静默绕过）。
- **P1-3 [后端缺陷] `./mvnw -q verify` 集成测试失败：已关闭**。`./mvnw -q verify` 退出 0：40 个 IT 类 / 259 用例，failures=0 errors=0 skipped=0；13 类受影响 IT 全过（BackupArchiveIT 7、HistoricalTrendImportIT 7、ProjectApprovalIT 53、ProjectAttributionIT 2、ProjectFieldChangesIT 8、ProjectImportIT 17、ProjectImportWizardIT 10、ProjectInactivityIT 14、ProjectMonthlySnapshotIT 1、ProjectResponsiblePersonIT 3、RevenueIT 30、ReviewerProvinceScopeIT 13、ZeroDataProjectIT 1）；`./mvnw -q test` 退出 0（52 类 / 142 用例全过）。审查 55e09c0/a69335a 夹具改动：仅将停用 C25/C26 改为有效 P01/P02、旧行业文本改为九项字典名，并同步共创字段数量断言（6→7 下拉、23→24 字段、默认导出 11→12 且含 `coCreationBenchmark`）；未新增 skip/delete/放宽业务断言；历史快照 C25/C26 手工造数/快照保留且不回刷；金额/省分 Scope/私有性/审批/审计断言保留；RevenueIT 改为真实省名并加强为 31 省、降序、省分合计 9/总额 10、未归省仅入总额、零值 29、城市/接口人 Scope 原断言保留。
- **P2-1 [后端缺陷] 缺 year 返回 500：已关闭**。真实 SESSION 请求 `GET /api/v1/production/cockpit/overview`：缺失→400 `COMMON_INVALID_ARGUMENT`；`year=999`/`10000`→400 `COMMON_INVALID_ARGUMENT`；`year=abc`→400 `COMMON_TYPE_MISMATCH`；四者均为 `application/problem+json` 且含 code/title/detail/instance/requestId，无 500；合法 year=2026/2025 正常。备注：非数字沿用全局类型不匹配码，与缺失/越界 code 不同（P2 观察项，见第 5 节）。
- **P2-2 [视觉偏移] 省名简写：已关闭**。接口 31 省为全称（广东省/北京市/内蒙古自治区/广西壮族自治区/宁夏回族自治区/新疆维吾尔自治区/西藏自治区等）；排产 TOP10 与通栏双柱图标签均为全称；1920×1080、1680×960、1366×768、1280×900 下 31 标签无重叠、均在 SVG 内且文本完整不截断、无横向溢出；用简称响应拦截验证图表仍渲染 31 省、地图 34 路径/3 静态/31 可交互/九段线与港澳台轮廓正常。证据：`p2-2-results.json`、`p2-2-layout.json`、`screenshots/p2-2-*.png`、`screenshots/ac05-scheduling-1440.png`。

## 2. 数据层、接口与浏览器实测矩阵
| 维度 | 结果 | 关键说明 / 证据 |
| :--- | :---: | :--- |
| 迁移与数据层（真实 MySQL 13317） | PASS | 新库 Flyway 全部 84 迁移成功（V84 `project benchmark and standard industries` success=1）；字典 50 行/启用 9 项（P01 能源…P09 其他，旧 41 行全部 enabled=0）；新列 `co_creation_benchmark tinyint(1) NOT NULL DEFAULT 0`；`ddl-auto=validate` 启动成功；V84 脚本与首轮冻结版 diff 0 文件（sha256 `9cf8a2…`）。首轮 V83→V84 真实升级与历史 C25/C26 快照保留结论仍有效（证据未覆盖）。`migration-checks.txt`、`logs/backend-custom.log`。 |
| 接口契约与落库（SESSION 18080） | PASS | 等价首轮 API 套件 128 项全过（125 首轮断言 + 3 项 year 错误体一致性；`api-results.json`、`logs/api-round2.log`）。覆盖权限（仅列表权账号可见全国指标、明细/导出按浙江受限、排产驾驶舱保留省 Scope、格物设备编辑权限与旧部署授权 403）、负值（北京 -12000 元→-1200 万）、无省分归属仅入全国总额（省合计 18300/全国 19300）、31 省补零降序、导入缺列/未映射/留空默认与逐行失败、共创标杆普通编辑/乐观锁 409/审计/筛选/导出跟随、模板下拉、AC-01/02/03/04/05/07。 |
| 浏览器等价套件（Chromium 15173） | PASS | 主套件 135/135（首轮 4 失败清零、131 通过项无回归）、探针 48/48、P2-2 26/26、列表角色探针通过；全并含字体/布局/控制台零错误检查。证据 `browser-results.json`、`browser-probes-results.json`、`browser-roles-fix.json`、`p2-2-results.json`、`screenshots/`（48 张）。 |
| 官方既有 E2E（helper） | **FAIL** | LOCAL 87 项：36 通过/51 失败（run-3f5Te7NB；单独 lifecycle run-xTAJ671F 1 失败/1 通过）；SESSION 14 项：8 通过/6 失败（run-9eOjSZed）；矩阵 chrome/firefox 通过、edge 环境未安装（run-lbn93PQ6）。 |
| 交付合规与机械门禁 | PASS | `check-doc-budget.sh` 通过；`git diff --check` OK；`npm run format:check` 退出 0；`npm run build` 退出 0（仅既有 >500kB chunk 警告）；离线扫描：index.html 仅本地资源 `/assets/index-BOijxp62.js` 与 `/assets/index-Cyk5gr43.css`，dist CSS 无远程 url/@import/字体，dist JS 仅库内错误文案/polyfill 说明字符串（react.dev、reactrouter.com、github.com/ungap/url-search-params、localhost），无公网 CDN/外部字体/远程脚本；`import-route-modal.test.mjs`、`cockpit-negative-amounts.test.mjs` 通过。`mechanical-gates.txt`。 |

## 3. AC-01～AC-11 复验矩阵（业务/UI 行为）
| AC | 结果 | 说明 / 证据 |
| :--- | :---: | :--- |
| AC-01 | PASS | 共创标杆默认 false、显式 true/false 落库；普通编辑 versionNo+1、无重大审批、审计+1、旧版本 409；列表筛选/列配置；导出默认含该列且跟随筛选；导入缺列/留空/未映射默认否、非法值逐行失败。`api-results.json`、`screenshots/ac07-projects-kpi-1440.png`。 |
| AC-02 | PASS | reference-data 仅 P01～P09；新建/编辑/筛选/导入旧代码分别 400/默认 P09；模板行业下拉 9 项；格物设备行业“装备制造”不受影响；V84 字典与存量回填/停用核对。 |
| AC-03 | PASS | 设备编辑用户 `local_province` 上传/完成/列表/下载/删除全通；`qa_ds_tech`（仅 `capability.gewu:edit`）写操作/下载他人 403、列表 200；非所有者 403、管理员可下载/删除；UI 上传按钮仅设备明细页显示。`api-results.json`、`browser-probes-results.json`、`screenshots/ac03-gewu-devices-upload-button-1440.png`。 |
| AC-04 | PASS | annual-overview 与兼容端点 fixed 31 省全称、降序、补零、北京 -1200 保留；省合计 18300 < 全国 19300（未归省 1000 仅入总额）；红渐变 31 柱、标签完整、负值/左侧地图完整；1920/1440/1280 无横向溢出。`screenshots/ac04-*.png`。 |
| AC-05 | PASS | 标题/菜单/页签“工业三化排产驾驶舱”；仅年份下拉（默认 2026、切 2025 真实请求）；TOP10 与通栏 31 省双柱+兑现率折线均为全称、按累计计收降序；1920 一屏完整、无底部重复周期；负值/零分母无 NaN/Infinity；省 Scope 生效。`p2-2-results.json`、`screenshots/ac05-*.png`。 |
| AC-06 | PASS | 计收/排产/万悟跳转式驾驶舱按视口宽度等比缩放铺满；1440×600 外层纵向滚动查看完整内容；无控制台错误。`browser-results.json`、`screenshots/ac06-*.png`。 |
| AC-07 | PASS | 项目 4 指标卡+4 阶段卡、计收/排产各 6 卡与接口一致；筛选不变；503 显示“全国指标加载失败，请刷新页面重试。”且不残留假指标；仅列表查看权账号可见全国指标，明细/导出按浙江 Scope，三 national-summary 撤权 403/匿名 401。`browser-results.json`、`screenshots/ac07-*-failure.png`。 |
| AC-08 | PASS | 万悟客户维度 Token 表 14 行可滚动；深色细滚动条 `thin`、`padding-right:10px`、`scrollbar-gutter:stable`，金额/表格在安全区未遮挡。`screenshots/ac08-wangwu-customer-tokens-1440.png`。 |
| AC-09 | PASS（fixture 边界） | 三驾驶舱地图 34 省+南海诸岛九段线；台/港/澳 `aria-hidden`、无 role/tabindex/title/交互/hover tooltip/跳转；外部边界接口以仓库 fixture 拦截替代（非实时公网地图验证）。`browser-results.json`、`screenshots/ac09-*.png`、`ac11-workbench-1440.png`。 |
| AC-10 | PASS（业务/UI，官方既有 E2E 未同步见 P1-2） | 全宽列表（含 1920 项目列表）、左侧导航无“项目创建”、`/projects` 有“项目导入/新建项目”、详情/新增/导入/审批浮窗居中+深色遮罩+12.5px 紧凑字号；直接 URL 单浮窗+底层列表+关闭回退/来源返回；5 个导入路由修复见 P1-1。`browser-results.json`、`import-modal-probe.json`、`p1-1-pending-results.json`。 |
| AC-11 | PASS | `/workbench` 无“展开高级分析”入口/Analytics 面板；抓包无 `/workbench/history`、`stage-trend`、`overview`、`breakdown` 等高级分析专属请求。`browser-results.json`、`screenshots/ac11-workbench-1440.png`。 |

## 4. 实际执行命令、用例数与浏览器/环境
- 后端：`./mvnw -q verify` → exit 0（IT 40 类/259 用例，0F/0E/0S）；`./mvnw -q test` → exit 0（52 类/142 用例，0F/0E/0S）；V84：真实 MySQL 13317 新库 Flyway 84 迁移 + `ddl-auto=validate` 启动成功。
- 接口：`TS=1797420000 node round2/scripts/qa-api-tests-r2.cjs`（SESSION 登录 admin/local_province/local_city/qa_listonly/qa_scope/qa_ds_tech）→ 128 项全过（exit 0）。
- 浏览器自写等价套件（Chromium 1440×1000/1920×1080/1280×900/1680×960/1366×768）：主套件 135/135、探针 48/48、P2-2 26/26、P1-1 暂存 5/5、roles-fix 通过。
- 官方 helper E2E：LOCAL 受影响 30 规格/87 用例 → 36 通过/51 失败；lifecycle standalone 2 用例 → 1 通过/1 失败；SESSION 10 规格/14 用例 → 8 通过/6 失败；矩阵 `NDI_E2E_BROWSER_MATRIX=1`：Chrome 通过、Firefox 通过、Edge 未安装失败（run-lbn93PQ6）。
- 环境：隔离端口 13317/19000/18080/18081/15173；Node 22.24.0、Java 21、Chromium/Firefox 可用；Node 版本、Docker MySQL/MinIO 正常；测试后已清理容器与进程。
- 命令与日志：`logs/`、`mvn-verify-summary.txt`、`mvn-verify-reports/`、`e2e-local-affected-failures.txt`、`e2e-session-affected-failures.txt`、`mechanical-gates.txt`、`migration-checks.txt`、`verify-ndi-java/README.md`。

## 5. 缺陷清单（P0/P1/P2 分级）
- **P0**：无。
- **P1-2 [前端逻辑/测试同步缺陷，未关闭，阻断合入]**：当前版本既有前端 E2E 未随本期界面/交互重构完成同步。LOCAL 51 失败/24 规格 + SESSION 6 失败/6 规格；核心冒烟 `lifecycle.spec.ts:23` 仍失败（浮窗遮罩拦截切换账号），明确要求规格 `dashboard.spec.ts:7`、`workbench-refresh.spec.ts:5`、`scheduling-cockpit.spec.ts:16,140`、`import-projects.spec.ts`（11 项）、`import-preview-pagination.spec.ts` 等均失败；SESSION 官方冒烟 `logout-resume.spec.ts:46` 失败（浮窗拦截退出登录）。完整逐条失败用例与错误摘要见 `e2e-local-affected-failures.txt` 与 `e2e-session-affected-failures.txt`（含同批暴露的 `revenue.spec.ts` 11 项、`import-limits.spec.ts` 3 项、`design-changes.spec.ts:154`、`notifications.spec.ts:5`、`module-navigation.spec.ts:4` 等其它受影响/疑似基线规格失败）。
- **P2-观察项 [后端错误体一致性]**：`GET /api/v1/production/cockpit/overview` 缺 year/999/10000 返回 `COMMON_INVALID_ARGUMENT`，`year=abc` 因既有全局 handler 返回 `COMMON_TYPE_MISMATCH`；四者均 400 且 ProblemDetail 字段结构一致，若要求四类 code 完全一致需补统一。
- **P2-观察项 [前端轮询/撤权交互]**：`workbench-refresh.spec.ts:5` 实测撤权 403 后 30s 轮询仍保留近期变动旧项目链接（期望 0 实得 1），需确认是业务应清除旧值还是用例期望需调整。
- **P2-环境/未覆盖**：Edge 未安装（沿用首轮 P2-3，未静默绕过）。
- **未执行项**：为定位 P1-2 阻塞，未再执行其余 67 项未选中 LOCAL 收集用例（收集总数 154）；未运行真实公网地图连通性验证（AC-09 用仓库既有 fixture 拦截替代）；未做生产部署、未 push/合入/清理 Worktree。

## 6. 高危迁移影响与回滚建议确认
- 本轮返工 diff（7d54c1a..a69335a）未改任何 Flyway 迁移脚本（0 文件）、未改鉴权/权限业务代码；`HIGH_RISK` 单行中新增的 5 个 `AUTH/SEC` 命中均为 e2e 规格文件名含 `filter`/`session` 的路径正则误报（仅测试源码），不产生新的权限/迁移风险。
- 沿用首轮结论：V84 已执行 `ALTER TABLE project_project ADD COLUMN co_creation_benchmark BOOLEAN NOT NULL DEFAULT FALSE`、停用旧 41 项保留行、新增 P01～P09、存量 `industry_code` 改 P09，历史月度快照不回刷；权限键 `capability.gewu:edit`→`capability.gewu_devices:edit`、三 national-summary 与计收 nationalProvinces 全国聚合例外保留，排产 cockpit 保持账号组织 Scope。不可逆点与回滚建议同首轮：发布前做业务库全量逻辑备份；数据库回滚优先恢复备份（或手工恢复旧字典 enabled、项目原 industry_code、DROP 新列并核对 Flyway 历史）；权限回退同步恢复 GewuArchiveService 权限键并撤销聚合例外；历史快照无需回滚。

## 7. 证据路径指针（主仓库，不入 Git）
- 根目录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/round2/`
- 首轮留档：`.../qa-artifacts/05-qa-report-round1.md`；首轮证据保留在 `.../qa-artifacts/` 未覆盖。
- 本轮截图/JSON/日志/报告：`round2/screenshots/`（48 张）、`round2/api-results.json`、`round2/browser-results.json`、`round2/browser-probes-results.json`、`round2/browser-roles-fix.json`、`round2/p2-2-results.json`、`round2/p2-2-layout.json`、`round2/p1-1-pending-results.json`、`round2/import-modal-probe.json`、`round2/mvn-verify-reports/`、`round2/logs/`、`round2/verify-ndi-java/README.md`（helper run 目录：run-3f5Te7NB、run-xTAJ671F、run-9eOjSZed、run-lbn93PQ6）。
