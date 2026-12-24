# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（包 2 `2026-12-project-revenue-sync` 计收联动与驾驶舱切源）
- **冻结 SHA**：`3253e0ec0d5fafb1d67899caf3d360d23ab36e9a`（分支 `feat/2026-12-project-revenue-sync`）
- **验收结论**：**【打回修复】**（阶段二 Chromium 桌面回归检出 5 项 P1 阻断失败，另 1 项 P3 文案残留建议同步清理）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-project-revenue-sync/03-schema.sql, DDL:src/main/resources/db/migration/V92__formal_project_revenue_sync.sql, AUTH/SEC:frontend/e2e/map-stage-filter.spec.ts, AUTH/SEC:frontend/e2e/project-region-filters.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/src/features/workbench/DashboardFilters.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-project-revenue-sync/qa-artifacts/`

## 1. 四层验证矩阵

| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 阶段一 5 个真实 MySQL 8.4 域集测 **65/65 PASS**（0 失败/0 跳过），完整覆盖 AC-01~AC-12 后端与 V92 DDL/精度/回填/冲销/切源（`stage1-backend.md`、`stage1-backend-it.log`） |
| 端到端 E2E（PC 桌面） | FAIL | 阶段二 Chromium 10 规格 **28/33 PASS（5 失败）**；SESSION 链路 **1/1 PASS**；黑盒 UI 探针 8/8 PASS（五态/跨省冲突/无签约额`—`/计收完成禁删/万元口径/Token 未误伤/1440×850 滚动/零报错）；阶段三 Firefox 7 核规 **11/11 PASS**（含 1440×850 舞台可达与零文档横溢，证据 `run-4gplZcOr`、`stage3-firefox-e2e.log`） |
| 视觉还原度（1440×850 拼图审图） | PASS（附 P3） | 一次性审阅 2×2 拼图（`stage3-collage-2x2.png`）：正式项目表格未压扁、五态下拉与跨省`归属冲突`标签清晰；三大驾驶舱双行标题居中对齐、超亿元统一`万元`两位小数千分位且无`亿元`、南海小框完整；仅 `/projects` 第 4 张 KPI 卡片残留 P3 占位文案 |
| 交付合规（`offline` 零 CDN + 防放水硬核验） | PASS | 阶段一静态扫描 **0 处公网 CDN/调试 URL**；阶段三 24 个测试文件 Diff 防放水核验通过（0 处 `.skip`/`@Disabled`/`.only`，3 处 E2E 改动均属合理修正或强化，未掩盖撑宽/错位/重复 DOM，详见 `stage3-diff-audit.md`） |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

1. **DEF-01 [P1] [后端缺陷 / 测试同步]** `frontend/e2e/revenue.spec.ts:788`（混合工作簿预检按归属和分类校验地市，并导入负金额冲减）
   - 复现：管理员在 `/revenue/import` 上传 6 行混合工作簿（含`具体组织`/`数科`且`对应省分（集成）=数智`），修正第 7 行组织全称后查看预检确认按钮。
   - 预期 vs 实际：预期 6 行通过预检并出现`确认导入 6 行并结束任务`；实际第 7、8 行报`归属省分必填，请选择对应省分（集成）或先配置组织归属`，仅 4 行通过导致超时（证据 `run-JdFxx8yL`）。
2. **DEF-02 [P1] [后端缺陷 / 测试同步]** `frontend/e2e/batch-delete-and-topbar.spec.ts:300`（商机与计收混合勾选整批阻断，重新勾选后仅删除可删项）
   - 复现：复核人调用 `POST /api/v1/revenue/entries/{id}/recognition` 提交计收认定（请求体未传 `integratedProvinceId`）。
   - 预期 vs 实际：预期返回 200 进入待审态以验证混合勾选阻断；实际因包 2 新增归属省分必填校验返回 `400 REVENUE_INVALID: 对应省分（集成）必填`（证据 `run-JdFxx8yL`）。
3. **DEF-03 [P1] [前端逻辑缺陷]** `frontend/e2e/batch-delete-and-topbar.spec.ts:152`（九台账按删除权展示勾选操作，管理员账号）
   - 复现：管理员打开 `/revenue` 计收台账，检查列表工具栏按钮。
   - 预期 vs 实际：预期不再渲染旧的`删除筛选结果`/`删除所有筛选后条目`按钮（count=0）；实际仍渲染禁用态 `button "删除筛选结果"`（count=1）（证据 `run-JdFxx8yL`）。
4. **DEF-04 [P1] [前端逻辑缺陷 / 测试同步]** `frontend/e2e/batch-delete-and-topbar.spec.ts:376`（管理员勾选并删除，项目标题与阶段切换置于固定栏）
   - 复现：管理员进入商机列表并滚动后，定位 `getByRole('table', { name: '商机清单', exact: true })`。
   - 预期 vs 实际：预期唯一定位商机清单表格；实际 Antd 固定表头渲染 2 个 `<table aria-label="商机清单">`，触发 Playwright strict mode violation（证据 `run-JdFxx8yL`）。
5. **DEF-05 [P1] [前端逻辑缺陷 / 测试同步]** `frontend/e2e/pack1-antd-health.spec.ts:26`（Pack 1 三视口布局健康、抽屉/弹窗/弹层交互正常且零 Antd 6 废弃警告）
   - 复现：访问 `/projects` 并断言 `getByTestId('projects-page')` 可见。
   - 预期 vs 实际：预期 `projects-page` 可见；实际 `/projects` 切为正式项目台账后缺失 `data-testid="projects-page"`（或测试未同步新路由/testid），等待 5s 超时（证据 `run-JdFxx8yL`）。
6. **OBS-01 [P3] [视觉偏移 / 文案残留]** `/projects` 第 4 张 KPI 卡片「当年累计计收 / 完成率」副标题
   - 复现：打开 `/projects` 查看顶部 KPI 卡片区（`stage3-collage-2x2.png` 左上象限）。
   - 预期 vs 实际：预期展示正式业务口径说明；实际残留开发期占位文案`分母为四类产品签约总额 · 包2接实时联动`（非阻断，建议随本轮修复一并清理）。

## 3. 本轮已关闭历史缺陷（每条 1 行）

- （无，首轮 QA）
