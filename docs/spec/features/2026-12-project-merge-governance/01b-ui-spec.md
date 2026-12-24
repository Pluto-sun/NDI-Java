# 视觉定稿与数据需求交接单（01b-ui-spec）

## 1. 确认基线
- **特性 Worktree / 分支**：`feat/2026-12-project-merge-governance`（基于 `main 5bdab11`，PRD 锁定于 `f2c7386`）
- **实时预览地址**：`http://127.0.0.1:5174`（模式 A：直改 Ant Design 6 + `src/shared/ui/` 公共壳，浅色联通红 `#D61F26`、100% 离线合规）
- **定稿截图路径（本地归档，不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-project-merge-governance/ui-preview/`
  - `01-projects-shortcuts-1920x1080.png`：`/projects` 工具栏快捷入口与双选合并触发条
  - `02-merge-compare-drawer-1920x1080.png`：960px 可视化合并对比抽屉（主/源对比、别号路由、防双算签约与无损计收预览、1A 审批态）
  - `03-merges-history-1920x1080.png`：`/projects/merges` 合并记录台账与 3A 冲突拦截标识
  - `04-merge-rollback-block-1920x1080.png`：3A 撤销保护冲突拦截弹窗与快照抽屉
  - `05-governance-panel-1920x1080.png`：`/projects/governance` 四类异常计收治理面板与治理抽屉
  - `06-approvals-group6-merge-1920x1080.png`：`/approvals` 第 6 组正式项目合并审批预览抽屉

## 2. 复用组件、栅格比例与主题 Token
- **公共壳**：`LedgerPageShell`、`KpiStrip`（4 等分 `repeat(4, minmax(0, 1fr))`）、`FilterForm`（4 列默认可见）、`LedgerPagination`、`DetailDrawerShell`（合并对比 `960px` / 快照 `880px` / 治理与审批 `720~880px`，`maskClosable={false}`）、`FormSection`、`TableActionCell`（2 动作固定列宽 `116px`）、`StatusTag`、`useDirtyFormGuard`、`confirmDanger`。
- **对比栅格**：合并对比抽屉顶部主/源卡片采用 AntD `Row/Col` `10 : 4 : 10`（中间放「一键互换」）；第 6 组审批合并预览采用 `12 : 12` 双卡布局；品牌主题沿用 `colorPrimary: '#D61F26'`、`colorBorderSecondary: '#EAECEF'`。

## 3. 冻结样式的前端文件清单（全栈仅替换 `// TODO(API)` 与 `// TODO(DEV)`）
- `frontend/src/app/ModuleNavigation.tsx`：左侧「项目管理」下平级新增 `/projects/merges`（合并记录）与 `/projects/governance`（异常计收治理）及选中态解析。
- `frontend/src/app/routes.tsx`、`lazyPages.ts`、`pageTitle.ts`：注册 `/projects/merges` 与 `/projects/governance` 路由、懒加载与页面标题，并向详情抽屉透传 `isBypass`。
- `frontend/src/features/formal-projects/FormalProjectsPage.tsx`：100% 继承存量功能；工具栏新增「合并记录」「异常计收治理」快捷按钮；多选区新增双选「合并项目」入口并挂载合并对比抽屉。
- `frontend/src/features/formal-projects/FormalProjectDetailPage.tsx`：抽屉头部 `extra` 增量补齐「发起项目合并」入口。
- `frontend/src/features/formal-projects/FormalProjectMergeDrawer.tsx`（新增）：960px 可视化合并对比抽屉（一键互换、基础字段/名称锁定对比、防双算签约与无损计收预览、关联商机/计收、1A 免审/送审态与必填合并原因）。
- `frontend/src/features/formal-projects/FormalProjectMergesPage.tsx`（新增）：`/projects/merges` 合并记录列表、880px 不可变快照抽屉、`GROUP_REVIEWER`/`SYSTEM_ADMIN` 专属「撤销合并」（仅保留二次合并/主项目人工编辑 2 类硬拦截；旧编号新路由进计收改为撤销确认弹窗提示笔数并允许撤销归回源项目）。
- `frontend/src/features/formal-projects/RevenueGovernancePage.tsx`（新增）：`/projects/governance` 四类异常 KPI 卡 + 四分栏清单 + 720px 补录/解冲突/重算抽屉 + `SYSTEM_ADMIN` 全量回填按钮。
- `frontend/src/features/formal-projects/mergeGovernanceMockApi.ts`（新增）：未落库接口的独立本地 mock 适配层（可一键替换为真实 HTTP 请求）。
- `frontend/src/features/approvals/formalProjectApprovalsApi.ts`、`FormalMergeApprovalPreview.tsx`（新增）、`FormalProjectApprovalsPanel.tsx`：扩展第 6 组 `MERGE` 类型与合并对比预览抽屉。

## 4. 界面倒逼的后端数据与接口诉求（`TODO(API)` / `TODO(DEV)` 清单）
- **合并预览与提交（`TODO(API)`）**：
  - `POST /api/v1/formal-projects/merges/preview`：入参 `targetId, sourceId, adoptSourceName`；出参主/源快照、`blockingErrors[]`、`warnings[]`、`canAdoptSourceName`、`mergedPreview`（含 `contractAmountRule`、`revenueTotal` 无损值、五态变化、`aliasRoute`）、`migratedOpportunities[]`、`recalculatedRevenues[]`。
  - `POST /api/v1/formal-projects/merges`：入参 `targetId, sourceId, adoptSourceName, mergeReason`；免审角色返回 `APPLIED + mergeNo`，非免审提交第 6 组审批并锁定双方返回 `PENDING`。
- **合并记录与撤销（`TODO(API)`）**：
  - `GET /api/v1/formal-projects/merges`：筛选 `keyword, status(MERGED|ROLLED_BACK), province, rollbackable, page, size`；出参含 `aliasActive, aliasRoutedEntryCount, rollbackBlockCode(SUBSEQUENT_MERGE|TARGET_MANUALLY_EDITED), rollbackBlockReason, snapshot`（生效别号全程锁定不可复用，无旧编号占用冲突）。
  - `POST /api/v1/formal-projects/merges/{id}/rollback`：仅 `GROUP_REVIEWER`/`SYSTEM_ADMIN`，入参 `reason`；仅对二次合并/主项目人工编辑硬拦截，旧编号新路由计收确认后允许撤销并随无损重算归回源项目、释放别号锁定。
- **异常计收治理（`TODO(API)`）**：
  - `GET /api/v1/formal-projects/governance/overview`：按组织 Scope 过滤 `keyword, province`，返回 4 类计数、`lastBackfill` 与四分栏明细。
  - `POST /api/v1/formal-projects/governance/invalid-biz-no/{entryId}/fix`（补业务号 ≤100 字符）、`missing-province/{entryId}/fix`（补省分）、`attribution-conflict/{projectId}/resolve`（确认归属省分）、`negative-net/{projectId}/recalculate`（幂等重算）、`backfill`（仅 `SYSTEM_ADMIN` 全量回填）。
- **第 6 组审批与前端联动（`TODO(DEV)`）**：
  - 第 6 组审批接口 `/api/v1/approvals/formal-projects` 支持 `type=MERGE` 及 `mergePreview` 结构后，移除 `FormalProjectApprovalsPanel` 的 UI 预览示例按钮；将各页面提交/撤销/治理动作切至真实接口并补齐单测与 Playwright E2E。
