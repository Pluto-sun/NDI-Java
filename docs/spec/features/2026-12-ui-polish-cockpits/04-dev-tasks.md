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
| SLICE-02 | SLICE-01 | AC-09/10/12；AC-05/06/07/08/11 回归 | 计收/排产/万悟 query；TechPanel/Chart；驾驶舱 unit/E2E | 筛选参数实际生效；getDataURL 高清 PNG 与主题背景；全屏 resize | [ ] |

## 4. 验证与后续交接
- 本次仅实现 SLICE-01 并本地 commit；不 push/PR/合并，不运行浏览器 E2E 或全量 IT。
- 折叠恢复先红后绿；阶段字典与转发清理定点验证。AuthSplitShell 只抽公共结构，保留原文案、表单和测试定位。
- 既有 E2E 移除已删除垫片的类型导入；pack1-antd-health 增补刷新/跨路由折叠恢复。仅同步源码，不代表执行通过。
- 本切片扫描发现旧驾驶舱主题/下钻/地图断言，留 SLICE-02 按最新封板更新，不能恢复项目地图下钻。
- 独立 QA：Chrome / Firefox，1920×1080、1440×850、1280×720；无 Edge；检查主壳双滚轴、导航底部、折叠弹出菜单、异常重试与切走。
- SESSION 登录/本地选人表单回归；四屏定稿布局、全屏、地图禁缩放和项目无下钻；SLICE-02 计收/排产/万悟过滤与 PNG。
- 批量同步 ≥5 份 E2E 不授予本 Worker 浏览器预检权；收尾 Worker 按 SOUL 允许单次主浏览器定向预检，独立 QA 最终验收。

- 本次验证：shell.unit.mts 2/2；shell-recovery.test.mjs（边界回退/重试与共享认证壳 SSR）；import-province.test.mjs；format:check/build、diff --check 与文档预算通过。构建保留 >500kB chunk 提示。
- 回退/重试定点验证覆盖组件行为；真实 React 异常捕获、导航恢复及几何滚动仍须独立 QA。
- 剩余差异：AppHeader.tsx 的 topbar-breadcrumb 仍为 span/h1，AC-02 可点击层级尚未具备；保留已定稿 Header，本次未宣告 AC-02 完成，交切片 2 核对补齐。
- 高危路径命中 auth/LoginPage、local-auth/ActorPicker 与 useAppSession/sessionDestination（后两者只改垫片导入）；未改权限、会话和登录处理逻辑，SESSION 回归留 QA。
