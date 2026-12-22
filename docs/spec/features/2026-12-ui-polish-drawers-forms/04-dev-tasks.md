# 开发任务拆分与测试接缝（04-dev-tasks）


## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-ui-polish-drawers-forms/`，沿用 Gate 2 的 01b 定稿。无 DB、API 或 operationId 变更。
- **最高层测试接缝**：隔离 runner 启停与定向 IT，后续从登录或深链进入 PC 台账，操作抽屉、表单与驾驶舱后返回。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及文件与范围 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-04 | run-project-e2e.sh、verify-ndi-java、TestDatabase、AGENTS.md | MySQL 512m、MinIO 256m tmpfs，检查挂载、正常与异常退出、匿名卷差集 | [v] |
| `SLICE-02` | 01 | AC-14、AC-15、AC-16、AC-17 | app 路由、登录、ModuleNavigation、CockpitLink 与返回入口 | 根与登录默认 /projects，无权回退、深链优先。首次仅展开当前组，保留手动选择及 Logo 间距 | [v] |
| `SLICE-03` | 02 | AC-01、AC-02、AC-03、AC-05、AC-06、AC-07、AC-08、AC-09、AC-10、AC-11、AC-12、AC-13 | TableToolbar、OverlayShell、路由壳、01b 全部非导入表单和抽屉、后台旧 Modal | 复验 Gate 2 样板、双认证权限、深链滚动、脏退出、校验与失败保值、导入旁路 | [v] |

## 4. 串行交接
- 02 让五个驾驶舱共用 ndi-cockpit-tab，成功即 focus。业务页使用 ndi-workbench-tab，返回优先 opener.focus()，不可用时当前标签回退 /projects（与 navigation.ts 及单测一致）。保留同源 opener。
- 03 清理筛选标签、重复重置和含格物在内的 10 个详情抽屉返回按钮。落实 OverlayShell 两处 TODO，覆盖浏览器返回、自定义控件、草稿恢复及改回原值。
- 03 复核后台五页六处迁移，账号、督办、接口人已接壳，迁清权限与备份三处确认，确认无引用再删旧 Modal。
- 每片静态核对并同步受影响 E2E。另派收尾只跑 Chrome 一轮至多 15 例，QA 按 AC-12 定向双浏览器、多视口审图。

## 5. 开发自测交接
- 真实 Chrome 单视口共 11 例，含定向复验执行 15 次，10 例通过。修正退出时旧路由误作深链、后台和计收定位、驾驶舱切换等待。六模块用例已到账号页，新建账号图标前缀定位仅以失败快照复核，QA 补跑后半段。
- 格物仅验证本地不可用页及非空部署明细。仓外代理、双浏览器审图、全角色与输入层矩阵待 QA，未标记 QA 通过。
