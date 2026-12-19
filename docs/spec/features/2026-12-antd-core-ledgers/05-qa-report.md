# 测试验收报告（05-qa-report）

- **冻结 SHA**：`c3c73b4`（基线 `1055a4a`，纯前端改动，零后端 Java/SQL/Flyway/OpenAPI/Security 变更）
- **测试轮次**：第 1 轮
- **验收结论**：**【验收通过】**（P0/P1 缺陷清零；按负责人裁决 `e565` 基于 Playwright 内置 Chromium 全通放行）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/project-filters.spec.ts, AUTH/SEC:frontend/e2e/revenue-category-and-month-filter.spec.ts, AUTH/SEC:frontend/e2e/session/column-order.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/support/listFilters.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/auth/api.ts, AUTH/SEC:frontend/src/features/local-auth/ActorPicker.tsx, AUTH/SEC:frontend/src/features/production/components/ProductionFilterBar.tsx, AUTH/SEC:frontend/src/features/projects/components/ProjectFilterBar.tsx, AUTH/SEC:frontend/src/features/revenue/components/RevenueFilterBar.tsx, AUTH/SEC:frontend/src/shared/ui/FilterForm.tsx, DEPS:frontend/package.json`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-antd-core-ledgers/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | Diff 审计确认零后端变更（跳过 Java `*IT`）；`LOCAL_ACTOR` 15/15 与 `SESSION` 4/4 验证创建/上传/推进/筛选/列偏好/会话恢复持久化（`run-fIuryVnX`、`run-A9TCc5Gg`） |
| 端到端 E2E（PC） | PASS | Playwright 内置 Chromium 全通：`LOCAL_ACTOR` 9 份 spec 15/15 PASS（`run-fIuryVnX`）；`SESSION` 2 份 spec 4/4 PASS（`run-A9TCc5Gg`）；独立深度探针 9/9 三视口 + 4/4 未迁移页 PASS（`run-V1CqNMWp`、`run-07XFSDr1`） |
| 视觉与三视口布局 | PASS | `1440×1000`/`1440×850`/`1280×720` 零整页横滚、分页/抽屉/导出弹窗底栏可达、操作列零裁切、0 控制台报错、0 Antd 6 废弃警告；`/projects` 空白截图已实测排除（见第 4 节） |
| 交付合规（`offline`） | PASS | `npm run format:check && npm run build` 0 错；`package.json` 仅增 `antd@^6.7.4`、`@ant-design/icons@^6.3.4`，保留 `@tanstack/react-table`，未装 `echarts`；源码/产物/运行时 0 公网 CDN（`static-gates.log`） |

## 2. 业务验收标准（AC-01 ~ AC-10）逐项矩阵
| 编号 | 验收项 | 结论 | 实测依据 |
| :--- | :--- | :---: | :--- |
| `AC-01` | 底座与主题 | PASS | 依赖边界通过；`Layout`/白底侧栏 `rgb(255,255,255)`/联通红 `rgb(214,31,38)`/`#FFF1F0` 选中态实测吻合；`shell.css` 0 处 `100vh` |
| `AC-02` | 共享下沉边界 | PASS | `shared/types/`、`shared/events/notificationEvents.ts`、`shared/api/uploadToPresignedUrl.ts` 存在；驾驶舱跨引用零改动 |
| `AC-03` | 过渡兼容红线 | PASS | `styles.css`、`CockpitBoard.tsx`、`@tanstack/react-table` 均保留；`/capability/gewu`、`/approvals`、`/admin/accounts`、`/workbench` 冒烟 4/4 PASS |
| `AC-04` | 通用薄壳与列配置表 | PASS | 5 个薄壳完整；`PersonalizedTable` 切 Antd 6 表格且兼容包 2/3；旧 5 份 CSS 已清退；`listColumns.css` 0 处 `100vh` |
| `AC-05` | 项目管理域 | PASS | 零原生 `date/month/file`、`window.confirm` 与裸 `fetch(`；`lifecycle`/`project-filters`/`project-dates`/`read-only-documents` 全通 |
| `AC-06` | 计收管理域 | PASS | `RevenuePages.tsx`/`revenue.css` 已清退；0 跨 feature 引用；`revenue-category-and-month-filter` 与 `list-columns` 全通 |
| `AC-07` | 排产管理域 | PASS | `ProductionPages.tsx`/`production.css` 已清退；`PlanForm.tsx` 0 原生 `month`；三视口与月筛选全通 |
| `AC-08` | Antd 6 新 API 与契约 | PASS | 静态扫描 0 废弃 Antd 6 属性；运行时 0 `Warning: [antd:` / `deprecated`；关键 `data-testid` 契约全保留 |
| `AC-09` | E2E 沉淀与视口健康 | PASS | `antd-helpers.ts` 已沉淀；Chromium 19/19 E2E 与三视口探针全通（Firefox/系统 Chrome 受沙箱阻塞未覆盖，见第 3 节） |
| `AC-10` | 构建与 4 项机械门禁 | PASS | `format:check && build` 通过；包 1 `.tsx` 最大 347 行（≤ 350）；0 `any`、0 原生输入、0 `window.confirm`、0 跨 feature、0 裸 `fetch(` |

## 3. 浏览器覆盖与环境说明
- **已覆盖**：Playwright 内置 Chromium（`desktop` 项目及独立深度探针），全部 11 份受影响 `.spec.ts`（19 条用例）与三视口/未迁移页探针 100% 通过。
- **未覆盖（环境限制，非产品缺陷）**：**Firefox**（`Nightly.app` 启动超时）与**系统 Chrome 渠道**（`channel: 'chrome'` `newPage` 超时）因当前 Mac 桌面/沙箱环境（`oacp-501`）受阻未覆盖，按负责人裁决 `e565` 同意放行，待桌面恢复或后续包/CI 补验；**Edge** 本机未安装，按此前负责人确认跳过。

## 4. `/projects` 表格空白截图实测复核结论
- **现象与根因**：初版深度探针在 `pag.scrollIntoViewIfNeeded()` 后 **0ms 立刻截屏**，抢在 Chromium headless 合成器重绘 `position: sticky` 横滚表格层之前落盘，导致旧截图 `chromium-projects-1440x850.png`/`1280x720.png` 表格区空白。
- **决定性复测（`run-07XFSDr1`）**：执行 `qa_projects_table_recheck.mjs`（不点击、不 hover 表格），在 `1440×850` 与 `1280×720` 下分别以真实鼠标滚轮（`mouse.wheel(0, 600)` + 2 rAF + 800ms）及 `scrollIntoViewIfNeeded()`（+ 2 rAF + 800ms/1500ms）复测并肉眼核查全部 4 张新截图，表头与 3 条种子行均清晰渲染，**确认非真实渲染缺陷**。
- **核实截图路径**：`qa-artifacts/screenshots/chromium-projects-{1440x850,1280x720}-{wheel,settled}.png`、`qa-artifacts/projects-table-recheck.json`。

## 5. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **P0/P1**：无。
- **P2（非阻断观察）**：`[视觉偏移]` 未迁移包 2 页面 `/capability/gewu` 在 0 条数据时同时呈现 Antd `Table` 内置空态与旧页空态文案（`chromium-unmigrated-capability-gewu-1440x850.png`），建议包 2 迁移时顺手收口。

## 6. 本轮已关闭历史缺陷（每条 1 行）
- （无）
