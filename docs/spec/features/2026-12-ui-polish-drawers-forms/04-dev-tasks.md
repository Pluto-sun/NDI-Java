# 开发任务拆分与测试接缝（04-dev-tasks）


## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-ui-polish-drawers-forms/`，沿用 Gate 2 的 01b 定稿。无 DB、API 或 operationId 变更。
- **最高层测试接缝**：隔离 runner 启停与定向 IT，后续从登录或深链进入 PC 台账，操作抽屉、表单与驾驶舱后返回。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及文件与范围 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-04 | run-project-e2e.sh、verify-ndi-java、TestDatabase、AGENTS.md | MySQL 512m、MinIO 256m tmpfs，检查挂载、正常与异常退出、匿名卷差集 | [OK] |
| `SLICE-02` | 01 | AC-14、AC-15、AC-16、AC-17 | app 路由、登录、ModuleNavigation、CockpitLink 与返回入口 | 根与登录默认 /projects，无权回退、深链优先。首次仅展开当前组，保留手动选择及 Logo 间距 | [OK] |
| `SLICE-03` | 02 | AC-01、AC-02、AC-03、AC-05、AC-06、AC-07、AC-08、AC-09、AC-10、AC-11、AC-12、AC-13 | TableToolbar、OverlayShell、路由壳、01b 全部非导入表单和抽屉、后台旧 Modal | 复验 Gate 2 样板、双认证权限、深链滚动、脏退出、校验与失败保值、导入旁路 | [OK] |

## 4. 返修与验收
- AC-15 五入口复用 `ndi-cockpit-tab`。返回时聚焦存活的来源页，来源关闭或不存在时在当前标签转到 `/projects`。
- F01 修复连续导航误清本地账号 ID。F02、T01、T02 分别修正输入法保护场景、备份按钮定位和计收详情等待。
- `[OK]` 限于 05-qa-report.md 签署的 Chrome、Firefox 定向范围，冻结代码 `f240b76`。仓外格物代理未验。高危审批待办，禁止合入。
