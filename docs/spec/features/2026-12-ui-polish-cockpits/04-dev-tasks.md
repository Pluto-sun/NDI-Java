# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-ui-polish-cockpits/`
- **冻结基线**：`2f9c108c226a930059253a88c567c4790b6229d8`；人工闸门 2 已通过，负责人封板优先，不改写 PRD。
- **适用范围**：AC-05/07/11 的驾驶舱主题、容器与矮屏行为按 `01b-ui-spec.md §1–2` 的独立暗黑 16:9 舞台验收；主业务壳保留浅色定稿，其他功能要求继续有效。
- **下钻边界**：AC-10 仅补计收/排产/万悟参数；项目管理地图已由负责人取消下钻，不恢复。源码：`WorkbenchPage.tsx` 中“固定全国地图，取消下钻”；`app/App.tsx` 的 `standaloneCockpitNode`；`shared/cockpit/CockpitShell.tsx#CockpitScreen`。
- **工程接缝核查**：冻结版本 `git grep TODO(DEV) / TODO(API)` 在 frontend 无命中；按 UI §3 交接清单检查。四屏舞台、Select、纯 Choropleth 与 roam:false 已完成，不重复重构。
- **最高层测试接缝**：PC 登录/选人 → 主壳导航 → 内容路由；阶段字典与折叠存储函数定点单测；既有 E2E 保留业务断言。
- **数据契约**：复用原接口与权限；阶段中文优先服务端 reference，未知代码回显；冻结驾驶舱色值按图表上下文保留。

## 2. 状态图例
- `[ ]` 待开发 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；同 Worktree 串行执行）
| 切片编号 | 依赖 | 覆盖 AC | 涉及前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 | 冻结视觉 | AC-01/03/04/12；AC-02 保留定稿 | app 壳/导航/边界/存储；AuthSplitShell；stageMeta；7 死文件与 7 转发垫片；受影响导入与 E2E | 折叠恢复及禁用存储；阶段兼容；格式/构建/文档预算 | [v] |
| SLICE-02 | SLICE-01 | AC-09/10/12；AC-05/06/07/08/11 回归 | 计收/排产/万悟 query；TechPanel/Chart；驾驶舱 unit/E2E | 筛选参数实际生效；getDataURL 高清 PNG 与主题背景；全屏 resize | [v]（静态；预检失败待 QA） |

## 4. 验证与后续交接
- 两切片串行本地 commit；不 push/PR/合并，不运行全量 IT/E2E。SLICE-02 获批单次 Chromium 定向预检，不代替 QA。
- 折叠恢复先红后绿；阶段字典与转发清理定点验证。AuthSplitShell 只抽公共结构，保留原文案、表单和测试定位。
- 既有 E2E 移除已删除垫片的类型导入；pack1-antd-health 增补刷新/跨路由折叠恢复。仅同步源码，不代表执行通过。
- 本切片扫描发现旧驾驶舱主题/下钻/地图断言，留 SLICE-02 按最新封板更新，不能恢复项目地图下钻。
- 独立 QA：Chrome / Firefox，1920×1080、1440×850、1280×720；无 Edge；检查主壳双滚轴、导航底部、折叠弹出菜单、异常重试与切走。
- SESSION 登录/本地选人表单回归；四屏定稿布局、全屏、地图禁缩放和项目无下钻；SLICE-02 计收/排产/万悟过滤与 PNG。
- 批量同步 ≥5 份 E2E 不授予本 Worker 浏览器预检权；收尾 Worker 按 SOUL 允许单次主浏览器定向预检，独立 QA 最终验收。

- 本次验证：shell.unit.mts 2/2；shell-recovery.test.mjs（边界回退/重试与共享认证壳 SSR）；import-province.test.mjs；format:check/build、diff --check 与文档预算通过。构建保留 >500kB chunk 提示。
- 回退/重试定点验证覆盖组件行为；真实 React 异常捕获、导航恢复及几何滚动仍须独立 QA。
- AC-02：保留原 Header 外观，将现有平台标题接到权限上下文 fallbackRoute，当前页标题保留；没有增加视觉层级。
- 高危路径命中 auth/LoginPage、local-auth/ActorPicker 与 useAppSession/sessionDestination（后两者只改垫片导入）；未改权限、会话和登录处理逻辑，SESSION 回归留 QA。

## 5. 切片 2 实施与验证
- 计收与排产地图/省分柱图、万悟省分地图按目标查看权限启用；通过目标台账 reference 字典将省名解析到 UUID，排产不误传行政区码；计收使用 filterProvinces（存在时）。
- 计收/排产传入统计年度 12 个 month；万悟指向已上线智能体省分筛选；未知/歧义/越权省分不跳转并提示，台账复用现有解析/API。
- TechPanel 独立实现并保留 CockpitShell 公共出口；仅有图表时显示导出，屏幕仍用 SVG，临时 Canvas 复用 ECharts option/getDataURL，PNG 3 倍像素与主题背景，finally dispose。
- 定点单测：shell+drill 3/3，chart-export 与 map-fixture 检查通过；format:check/build、diff --check、文档预算通过；构建有既存大 chunk 提示。
- 一次预检：`cockpit-polish.spec.ts --project=desktop`，Chromium 1440×850，0/3；离线合成地图缺 name 被封板过滤清空，三屏进入 ErrorBoundary，下载/下钻尚未执行。
- 最小修正测试夹具省名并静态验证 HTTP 输出；未重跑浏览器。证据：`<主仓库>/.orca-artifacts/verify-ndi-java/run-ntq3ADro/`（run.log、exit-code、results 截图/trace）；本次容器与端口已清理。
- E2E 同步固定舞台、暗黑主题、取消缩放、KPI/表格 DOM 及项目活动抽屉跳转；新增真实 PNG 签名/尺寸、三类省分下钻与刷新断言；移除 mountAnalysis 对已删除组件的运行时注入。
- 未闭合契约：`IntelligenceController.java#list` 只支持 provinceId/reviewer/place/progress，万悟状态/环节柱图与客户排行不能按该维度过滤；未伪造 status/stage/customer URL，需协调者决定是否另立后端需求。
- 历史 `workbench-history.spec.ts`、`map-stage-filter.spec.ts`、`map-attribution-range.spec.ts` 仍包含被封板替代的高级分析/组合阶段/项目下钻场景，保留断言且未执行，需要独立 QA 与负责人重订等价覆盖，不能宣告完整 E2E 收口。
- 独立 QA 增补：重跑本次 3 场景（PNG 实际签名、3x 尺寸与主题、过滤后的请求和刷新）；计收/排产柱图、无目标查看权与范围外省分、面包屑权限回退、项目无下钻、全屏 resize；Chrome/Firefox，无 Edge。

## 6. 负责人批准收口（item59 e840）
- 负责人明确批准本次 HIGH_RISK=YES（登录壳抽离与会话适配，既有 SESSION 6/6），目标 main、PR 合并；豁免第四轮 QA 与探针未覆盖项的合入阻断，历史 QA 结论保持原样，不宣称全量通过。
- 最终测试修复 `139cec489ae23c38b79c34a1e26411594b3fea78`：仅将年度快照滚动表达式定位到计收明细 section 自身的 `.ndi-ck-table-fill`，保留金额列、组织 sticky 及其余断言；产品/视觉零修改。
- 定向年度快照 Chrome/Firefox 2/2 通过；format/build 通过。首次字符串替换因误找后代 0/2，最终以源码 `RevenueTables.tsx` 的 section 自身类名核对并修正作用域；两次证据保留于 `.orca-artifacts/2026-12-ui-polish-cockpits/closeout/`，runner 截图/trace 路径见日志。
- 未重跑全量 IT/E2E、已绿模块、SESSION 或 Edge；探针未覆盖项仍见 `05-qa-report.md`，由负责人承担验收豁免。无部署；总账已准确，仅核对未改写。
