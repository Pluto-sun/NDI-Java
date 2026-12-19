# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-antd-core-ledgers/`（纯前端重构，零后端/SQL/OpenAPI 变更）
- **最高层测试接缝**：PC 端应用外壳与三大核心台账主链路（`/projects`、`/revenue`、`/scheduling` 及新建/详情/组织归属子路由），辅以包 2/3 未迁移代表页冒烟（`/capability/gewu`、`/approvals`、`/admin/accounts`、`/workbench`）
- **最低成本验证接缝**：
  - 静态与构建：`cd frontend && npm run format:check && npm run build` + 包 1 目录 4 项机械自检
  - 浏览器验收（仅 `SLICE-04` 收口）：`./scripts/run-project-e2e.sh`（独立端口 `18080/15173`，`NDI_E2E_BROWSER_MATRIX=1` 覆盖 Chrome/Firefox 与 `1440×1000`/`1440×850`/`1280×720`）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC | 涉及前端文件（无表/后端变更） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-01`, `AC-02`, `AC-03`, `AC-08` | `frontend/package.json`、`package-lock.json`、`src/main.tsx`、`src/index.css`、`src/styles.css`、`src/app/`（`App.tsx`、`theme.ts`、`routes.tsx`、`shell.css` 及拆分外壳组件）、`src/shared/types/`、`src/shared/events/notificationEvents.ts`、`src/shared/api/uploadToPresignedUrl.ts` 及对应 import 调整 | `npm run format:check && npm run build`；重构 `.tsx ≤ 350` 行、零 `any`、零 `100vh` 锁屏；依赖仅增 `antd@^6` 与 `@ant-design/icons`；`styles.css`/`CockpitBoard.tsx`/`@tanstack/react-table` 保留且驾驶舱跨引用未动 | `[OK]` |
| `SLICE-02` | `SLICE-01` | `AC-03`, `AC-04`, `AC-08` | `src/shared/ui/`（新增 `LedgerPageShell.tsx`、`FilterForm.tsx`、`TableActionCell.tsx`、`DetailDrawer.tsx`、`AppModal.tsx`；拆解 `ListNationalKpis.tsx`；清退旧手写控件与 5 份旧 CSS，保留 `CockpitBoard.tsx`）、`src/shared/list-columns/`（拆解 `PersonalizedTable.tsx`、清退 `listColumns.css` 锁屏） | `format:check && build`；`.tsx ≤ 350` 行；`PersonalizedTable` 与包 2/3 未迁移列表页 Props 兼容；Antd 6 新 API 零废弃警告 | `[OK]` |
| `SLICE-03` | `SLICE-02` | `AC-05`, `AC-06`, `AC-07`, `AC-08`, `AC-10` | `src/features/projects/`（拆解 `ProjectsPage.tsx`、`CreateProjectPage.tsx`、`ProjectDetailPage.tsx`、`ProjectDocuments.tsx` 等）、`src/features/revenue/`（拆解 `RevenuePages.tsx`、`RevenueDetailPage.tsx`，删 `revenue.css`）、`src/features/production/`（拆解 `ProductionPages.tsx`、`PlanForm.tsx`，删 `production.css`） | `format:check && build`；包 1 全部 `.tsx ≤ 350` 行；零原生 `date/month/file`、`window.confirm`、跨 feature 引用与裸 `fetch(`；保留全部 `data-testid` 契约（`SLICE-03A` 项目域与 `SLICE-03B` 计收/排产域均已完成） | `[OK]` |
| `SLICE-04` | `SLICE-03` | `AC-03`, `AC-08`, `AC-09`, `AC-10` | `frontend/e2e/antd-helpers.ts` 及外壳/项目/计收/排产相关 `frontend/e2e/*.spec.ts` | 定向与矩阵 E2E 跑通 Chrome + Firefox 三视口布局健康度与包 2/3 冒烟；控制台零 Antd 废弃警告；包 1 目录 4 项机械门禁全通 | `[OK]` |
