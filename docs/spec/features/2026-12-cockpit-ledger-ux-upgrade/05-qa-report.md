# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立 QA）
- **冻结分支 / HEAD**：`feat/2026-12-cockpit-ledger-ux-upgrade` / `7d54c1a6ed4d09a2e3c7aa42602dbfbddc7080e2`（开始前 `git status --porcelain` 干净）
- **验收结论**：**【验收不通过】**（存在 3 项 P1 未清零）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-cockpit-ledger-ux-upgrade/03-schema.sql, DDL:src/main/resources/db/migration/V84__project_benchmark_and_standard_industries.sql, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-ledger-ux-upgrade/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 迁移与数据层（真实 MySQL 13317） | PASS | 隔离库 Flyway 到 V84：字典 50 行（P01～P09 enabled=1 顺序/名称正确，旧 41 行 enabled=0）；存量 3 项目 `industry_code='P09'`、`co_creation_benchmark=0`；历史快照 C25/C26 原名保留；新列 `tinyint(1) NOT NULL DEFAULT 0`；`ddl-auto=validate` 启动成功。证据 `migration-checks.txt`、`migration-stage2.log`。 |
| 接口契约与数据落库（SESSION 真实后端 18080） | FAIL | 自写 QA 接口套件 125 项：124 通过、1 失败（缺 `year` 返回 500）。AC-01/02/03/04/05/07 真实请求/落库/权限/导入导出全部通过；证据 `api-results.json`、`qa-api-out5.log`。`./mvnw -q verify` 失败：40 个 IT 类 259 用例，22 failures + 103 errors（13 类，旧行业代码/导入夹具与旧排产断言失配）；`./mvnw -q test` 通过 132/132。证据 `mvn-verify-summary.txt`、`mvn-verify-reports/`。 |
| 端到端 E2E（SESSION + LOCAL_ACTOR + 桌面矩阵） | FAIL | SESSION 项目导出下载 2 passed（Chromium desktop，`run-g27fNbgW`）；SESSION 登录恢复 1 passed（`run-3P4NNP2a`）；LOCAL_ACTOR `lifecycle.spec.ts` 1 failed（`run-r7O2huYE`）；`NDI_E2E_BROWSER_MATRIX=1`：Chrome 5.6s PASS、Firefox 3.8s PASS、Edge 因未安装启动失败（`run-dubTsQXB`）。自写浏览器套件 Chromium 1440×1000/1920×1080/1280×900 共 135 项：131 通过、4 失败（均指向导入双层浮窗/项目导入关闭回退）；证据 `browser-results.json`、`browser-probes-results.json`、`browser-roles-fix.json`、`screenshots/`。 |
| 视觉还原度（对照 01b-ui-spec 与 refs 01～05） | PASS（含 P2 偏移） | 计收全国 31 省红渐变柱状图、左侧地图完整；排产年份下拉、TOP10、通栏双柱+兑现率、1920 一屏/31 标签完整；浮窗居中深色遮罩紧凑字号；万悟深色细滚动条不遮数字；三驾驶舱九段线与港澳台静默轮廓；列表全宽、KPI 卡与失败态均符合。唯一 P2 偏移：排产 TOP10/双柱图省名用简称（广东）而 ref02 为全称（广东省）。截图见 `screenshots/ac04-*`、`ac05-*`、`ac08-*`、`ac10-*`、`ac11-*`。 |
| 交付合规（offline / 门禁） | PASS | `check-doc-budget.sh` 通过；`git diff --check` 通过；前端 `npm run format:check && npm run build` 退出 0（仅既有 >500kB chunk 警告）；离线扫描无公网 CDN/外部字体/远程脚本（dist JS 中仅 React/React Router 错误提示文案 URL，不加载资源）。证据 `mechanical-gates.txt`、`scripts/ndi-qa-*.log`。 |

## 2. AC-01～AC-11 验收矩阵
| AC | 结果 | 说明 / 证据 |
| :--- | :---: | :--- |
| AC-01 | PASS | 创建默认 `false`、显式 true/false 落库；详情/列表含字段；普通编辑直接生效且 `versionNo+1`、无重大变更审批、审计事件+1；旧版本 409；列表 `coCreationBenchmark` 筛选正确；导出字段默认含“是否共创标杆”且跟随筛选；模板含列/下拉；导入缺列、留空、未映射默认“否”，非法值逐行失败。证据 `api-results.json`、`screenshots/ac07-projects-kpi-1440.png`、`ac10-project-detail-loaded-1440.png`。 |
| AC-02 | PASS | `reference-data` 仅 9 项 P01～P09 顺序/标签正确；新建/编辑/列表筛选/导入遇旧代码分别返回 400、默认 P09 或拒绝；模板行业下拉为 9 项；格物设备台账行业字段与真实设备 API 返回“装备制造”不受影响；V84 存量回填 P09、旧 41 项停用、快照原名保留。证据 `migration-checks.txt`、`api-results.json`。 |
| AC-03 | PASS | 设备编辑用户 `local_province` 上传/完成/列表/下载/删除全通；`qa_ds_tech`（仅有 `capability.gewu:edit`，无设备编辑）begin/complete/delete 均 403、下载他人记录 403、列表查看 200；非所有者下载/删除 403，管理员可下载/删除；UI 按钮仅在 `/capability/gewu-devices` 显示，`/capability/gewu` 不显示。证据 `api-results.json`、`browser-probes-results.json`、`screenshots/ac03-gewu-devices-upload-button-1440.png`。 |
| AC-04 | PASS | `/revenue/cockpit/annual-overview` 与兼容 `/revenue/entries/annual-overview` 的 `nationalProvinces` 固定 31 省、降序、零补全、北京 -1200 保留；31 省合计 18300 < 全国 19300（无省分归属 1000 仅入总额）；页面原差距分析卡片已替换为“全国各省计收金额”红渐变 31 柱、标签完整可读、负值与左侧地图完整；1440/1920/1280 无横向溢出。证据 `api-results.json`、`screenshots/ac04-revenue-*.png`。 |
| AC-05 | PASS | 标题/左侧菜单/页签均为“工业三化排产驾驶舱”；顶部仅年份下拉（默认 2026，可切 2025 并真实请求）；中右 TOP10 按累计计收降序（首位广东）；底部通栏“各省排产与计收”31 省（不含港澳台）、双柱+兑现率折线、降序、无重复周期选择器；1920×1080 底部完整可见且标签无重叠；负值与零分母无 NaN/Infinity/截断；账号省分 Scope 仍生效。证据 `api-results.json`、`browser-results.json`、`screenshots/ac05-scheduling-*.png`。 |
| AC-06 | PASS | 计收/排产/万悟驾驶舱按 1440/1680 等比缩放（transform 0.857143）铺满宽度、无黑边；1440×600 下纵向滚动高度 > 视口，鼠标滚轮后 scrollTop 210/223/223 可查看底部内容。证据 `browser-results.json`、`screenshots/ac06-revenue-1440x600-*.png`。 |
| AC-07 | PASS | `/projects` 4 指标卡+4 平台阶段卡，`/revenue`、`/scheduling` 各 6 指标卡，数值与 national-summary 接口一致；修改筛选后数值不变；拦截 503 时显示“全国指标加载失败，请刷新页面重试。”且不残留卡片/假指标；仅列表查看权非全国账号 `qa_listonly` 可取得全国指标，但项目/计收/排产列表、导出与 UI 明细仍按浙江范围过滤，三个 national-summary 无对应 view 权限返回 403、匿名 401。证据 `api-results.json`、`browser-results.json`、`browser-roles-fix.json`、`screenshots/ac07-*-failure.png`。 |
| AC-08 | PASS | 万悟“客户维度 · 累计 Token 使用分析”14 行数据可滚动（720>217），计算样式 `scrollbar-width:thin`、深色轨道/滑块、`padding-right:10px`、`scrollbar-gutter:stable`，表格与金额均位于滚动条安全区内未遮挡；截图 `ac08-wangwu-customer-tokens-1440.png`。 |
| AC-09 | PASS（fixture 边界） | `/workbench`、`/workbench/revenue`、`/workbench/scheduling` 地图主图 34 省（含台/港/澳轮廓）+ 南海诸岛九段线插图；台/港/澳 `aria-hidden`、无 role/tabindex/title/hover/click 行为、hover/click 无 Tooltip/高亮/跳转。说明：外部边界接口以仓库既有 `frontend/e2e/fixtures/national-boundary.json` 拦截替代（非实时公网地图验证）。证据 `browser-results.json`、`screenshots/ac09-*.png`、`ac11-workbench-1440.png`。 |
| AC-10 | **FAIL** | 全宽列表（含 1920 项目列表）、左侧导航无“项目创建”、`/projects` 有“项目导入/新建项目”、详情/新增/审批等浮窗居中+深色遮罩+12.5px 紧凑字号、直接 URL 自动弹开+底层列表+关闭回退或来源页返回均通过；但 5 个导入路由叠加双层浮窗，`/projects/import` 关闭可见浮窗后跳到 `/projects/new`（打开新建项目浮窗）而非 `/projects` 列表。缺陷 P1-1。 |
| AC-11 | PASS | `/workbench` 无“展开高级分析”入口/AdvancedWorkbench 面板；抓包确认加载未发起 `/workbench/history`、`stage-trend`、`overview`、`breakdown` 等高级分析专属请求。证据 `browser-results.json`、`screenshots/ac11-workbench-1440.png`。 |

## 3. 缺陷清单（P0/P1 阻断合入）
- **P1-1 [前端逻辑缺陷] 导入路由双层浮窗，且 `/projects/import` 关闭后错误进入新建浮窗**：复现：直达 `/projects/import`（及 `/revenue/import`、`/scheduling/import`、`/capability/gewu/import`、`/capability/gewu-devices/import`），DOM 同时存在 `LedgerRouteModal` 与 `ImportWizardPage` 内部 `Modal` 两个 `dialog`；在 `/projects/import` 点击可见“关闭 ×”后 URL 变为 `/projects/new` 且弹出“新建项目”，其余导入路由关闭内层后回列表但仍存在双层浮窗。预期：单一居中浮窗，关闭返回对应列表页。证据：`browser-probes-results.json`、`import-modal-probe.json`、`screenshots/ac10-import-double-modal-1440.png`、`screenshots/ac10-project-import-after-close.png`。
- **P1-2 [前端逻辑缺陷] 既有前端 E2E 未随界面重构同步，核心 LOCAL_ACTOR 冒烟失败**：复现：`./.agents/skills/verify-ndi-java/helpers/run.sh lifecycle.spec.ts --project=desktop` 退出 1，`getByRole('combobox',{name:'客户所属行业'})` 等待超时（新表单标签为“所属行业”且已移除 C25 选项）；旧规格中 `dashboard.spec.ts`/`workbench-refresh.spec.ts` 仍引用已下线的“展开高级分析”按钮，`session/scheduling-cockpit.spec.ts` 仍期待旧月份区间与“结束月份”，`revenue-cockpit.spec.ts`/`scheduling-cockpit.spec.ts` 仍引用旧“排产驾驶舱”菜单名，`support/projects.ts` 仍提交 `industryCode:'C25'`。预期：核心冒烟与 style 变更规格全部同步通过。证据：`verify-ndi-java/run-r7O2huYE/`、`scripts/qa-helper-local-lifecycle.log`。
- **P1-3 [后端缺陷] `./mvnw -q verify` 集成测试大面积失败（CI 门禁红）**：复现：`./mvnw -q verify` 退出 1，40 个 IT 类 259 用例中 22 failures + 103 errors，涉及 BackupArchiveIT/HistoricalTrendImportIT/ProjectApprovalIT/ProjectAttributionIT/ProjectFieldChangesIT/ProjectImportIT/ProjectImportWizardIT/ProjectInactivityIT/ProjectMonthlySnapshotIT/ProjectResponsiblePersonIT/RevenueIT/ReviewerProvinceScopeIT/ZeroDataProjectIT；主因是既有 IT/Excel 夹具仍使用已停用的旧行业代码（C25/C26）或旧行业名（如“计算机、通信和其他电子设备制造业”“化学原料和化学制品制造业”），`RevenueIT.schedulingOverviewUsesFeeMonthsEffectiveRecognitionAndIndependentScopes` 仍断言旧版排产省分格式（应更新为 31 省补零/简称格式）。预期：完整 `verify` 通过。证据：`mvn-verify-summary.txt`、`mvn-verify-reports/`、`scripts/ndi-qa-mvn-verify.log`。
- **P2-1 [后端缺陷] 排产概览缺少 `year` 参数返回 500 而非 400**：复现：SESSION 请求 `GET /api/v1/production/cockpit/overview`（不带 year）返回 500 `COMMON_INTERNAL_ERROR`；带 `year=999/10000/abc` 均正确返回 400。预期：缺失或非法年份统一 400。证据：`api-results.json`（`invalidYear_MISSING`）、`qa-api-out5.log`。
- **P2-2 [视觉偏移] 排产 TOP10/通栏双柱图省名简写与参考图 02 不一致**：参考图 02 省分列显示“广东省”，实际页面显示“广东”（数据与排序正确）；建议视觉负责人确认是否统一补“省/市/自治区”后缀。证据：`screenshots/ac05-scheduling-1440.png` 对照 `refs/02-scheduling-cockpit-layout.jpg`。
- **P2-3 [环境阻塞] 浏览器矩阵 Edge 不可用**：`NDI_E2E_BROWSER_MATRIX=1` 三浏览器矩阵中 Chrome/Firefox 通过，`msedge` 因本机未安装 `/Applications/Microsoft Edge.app` 启动失败；实际可用浏览器为 Chrome + Firefox（Chromium 自写套件另跑全量视觉/交互）。未静默绕过，Edge 维度未验证。证据：`verify-ndi-java/run-dubTsQXB/`、`scripts/qa-helper-matrix.log`。

## 4. 已执行命令、用例数与浏览器
- 后端：`./mvnw -q verify` → exit 1（40 IT 类 / 259 用例 / 22F+103E）；`./mvnw -q test` → exit 0（46 类 / 132 用例全过）。
- V84 迁移：隔离 MySQL 13317 Flyway V83→V84 真实升级 + `ddl-auto=validate`；数据/约束核对见 `migration-checks.txt`。
- 接口套件：`TS=1797416000 node qa-api-tests.cjs`（SESSION 登录，admin/local_province/local_city/qa_listonly/qa_scope/qa_ds_tech）→ 125 项，124 通过、1 失败。
- 浏览器：自定义 Chromium（desktop 1440×1000、1920×1080、1280×900）135 项，131 通过、4 失败（AC-10 导入缺陷）；补测探针 33 项中 30 通过（项目导入关闭失败 + 2 项列表选择器误报已由 `browser-roles-fix.json` 复核通过）；官方 helper SESSION export 2/2、SESSION logout 1/1、LOCAL_ACTOR lifecycle 0/1、矩阵 3 slots（chrome/firefox pass，edge env fail）。
- 机械门禁：`bash scripts/check-high-risk.sh`、`bash scripts/check-doc-budget.sh docs/spec/features/2026-12-cockpit-ledger-ux-upgrade`、`git diff --check`、`cd frontend && npm run format:check && npm run build`、离线 CDN 扫描均见 `mechanical-gates.txt`。
- 关键环境：隔离端口 13317/19000/18080/18081/15173；Node 22.24.0、Java 21、Chromium/Firefox 可用；会话后已清理容器与进程。

## 5. 高危迁移影响与回滚建议（摘要，不在本次执行）
- 迁移影响：V84 执行 `ALTER TABLE project_project ADD COLUMN co_creation_benchmark BOOLEAN NOT NULL DEFAULT FALSE`、全量停用旧 41 条 `project_industry_reference`（行保留）、新增 P01～P09 九项、并将 `project_project.industry_code` 全量改为 `P09`；历史 `project_monthly_snapshot` 不更新（C25/C26 原名保留）。**不可逆点**：旧项目原行业代码被覆盖且无备份列，回滚只能依赖迁移前全量备份。权限/授权变更：`GewuArchiveService` 校验键由 `capability.gewu:edit` 转为 `capability.gewu_devices:edit`；新增三个 `national-summary` 与计收 `nationalProvinces` 对“仅有列表查看权、无驾驶舱权”账号的全国聚合授权例外（不返回明细，明细/导出仍按组织范围过滤）；排产 `cockpit/overview` 保留账号组织 Scope，`national-summary` 才使用全国 Scope。
- 回滚建议：1) 发布前对业务库做全量逻辑备份并记录 V84 前快照；2) 代码回退到 V84 前版本时，数据库回滚优先用备份恢复（或运维手册手工执行：删除 P01～P09/恢复旧 41 项 enabled=TRUE、恢复项目原 industry_code、DROP `co_creation_benchmark`，注意 Flyway 历史与真实验证一致性）；3) 若仅回退权限/授权，需同步恢复 `GewuArchiveService` 到旧权限键、撤销 `national-summary` 聚合例外与 `nationalProvinces` 豁免，并确认角色授权表无残留；4) 历史快照无需回滚，避免二次回刷。

## 6. 未覆盖项与说明
- 未运行真实公网地图边界连通性验证（AC-09 使用仓库既有边界 fixture 拦截替代，非 live map）；未做生产部署、未 push/合入/清理 Worktree。
- 未运行全量既有前端 E2E（已知存量规格与 lifecycle 失配，见 P1-2）；未覆盖 <1280 窄屏/移动端（本期 Out of Scope）；Edge 未安装（P2-3）。
- 未在浏览器逐项点击新建/编辑项目提交（接口已真实创建/普通编辑/乐观锁/导入/导出，UI 字段与默认值经截图核验）；项目导入实际 Excel 上传经真实后端接口预检/确认校验（API 125 项覆盖）。
- 证据副本与脚本：`qa-artifacts/`（`migration-checks.txt`、`api-results.json`、`browser-results.json`、`browser-probes-results.json`、`import-modal-probe.json`、`browser-roles-fix.json`、`mechanical-gates.txt`、`mvn-verify-summary.txt`、`mvn-verify-reports/`、`screenshots/`、`verify-ndi-java/`、`scripts/`）。
