# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（需求包 3：系统级前端体验与导出治理）
- **分支 / 被测冻结 SHA**：`feat/2026-12-system-ux-export` / `5c661324b389c5383c40dafb5d715d442383f7c4`（JAR SHA256: `45f4f9b8475d1dfaeeae467b3d82a70ff3a548e89b8f9d25ec788372227b10b1`）
- **验收结论**：**【打回整改】**（存在 1 项 P1 阻断缺陷 + 4 项 P2 缺陷）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/session/backups.ts, AUTH/SEC:frontend/e2e/session/opportunities.spec.ts, AUTH/SEC:frontend/src/features/formal-projects/DeleteFilteredProjects.tsx, AUTH/SEC:src/main/java/com/pluto/ndi/shared/excel/FilteredCsvExport.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java, AUTH/SEC:src/test/java/com/pluto/ndi/shared/export/FilteredCsvExportTest.java`
- **本地证据根目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-system-ux-export/qa-artifacts/`

## 1. 分模式 / 分浏览器验收计数矩阵
| 阶段 / 验证维度 | 模式 / 浏览器 | 总数 | 通过 | 失败 | 跳过 | 退出码 | 证据路径（不入 Git） |
| :--- | :--- | ---: | ---: | ---: | ---: | :---: | :--- |
| 阶段 1：AC-06 导出治理与离线合规 | 隔离实测（8 同步表 XLSX/CSV/400/隐列/混合 Scope + 异步新 XLSX & 旧 CSV + MinIO + 备份 + 零 CDN + 标杆无导入导出） | 14 项 | 14 | 0 | 0 | `0` | `verify-ndi-java/run-HelcGFvk`；`qa-artifacts/stage1-ac06/stage1-summary.md` |
| 阶段 2：全量包 3 回归（13 spec） | LOCAL_ACTOR / Chromium `desktop`（1440×850） | 114 | 111 | 3 | 0 | `1` | `verify-ndi-java/run-0P8yClXA`；`qa-artifacts/stage2-chrome/stage2-summary.md` |
| 阶段 2：正式会话回归（5 spec） | SESSION / Chromium `desktop`（1440×850） | 17 | 17 | 0 | 0 | `0` | `verify-ndi-java/run-f4C0HOAN`；`qa-artifacts/stage2-chrome/stage2-summary.md` |
| 阶段 3：核心矩阵（4 spec） | LOCAL_ACTOR / Chrome | 34 | 33 | 1 | 0 | `1` | `verify-ndi-java/run-rvfnpqPg`；`qa-artifacts/stage3-matrix-visual/stage3-summary.md` |
| 阶段 3：核心矩阵（4 spec） | LOCAL_ACTOR / Firefox | 34 | 32 | 2 | 0 | `1` | `verify-ndi-java/run-rvfnpqPg`；`qa-artifacts/stage3-matrix-visual/stage3-summary.md` |
| 阶段 3：会话矩阵（2 spec） | SESSION / Chrome | 12 | 11 | 1 | 0 | `1` | `verify-ndi-java/run-AaEpk1Pr`；`qa-artifacts/stage3-matrix-visual/stage3-summary.md` |
| 阶段 3：会话矩阵（2 spec） | SESSION / Firefox | 12 | 12 | 0 | 0 | `0` | `verify-ndi-java/run-AaEpk1Pr`；`qa-artifacts/stage3-matrix-visual/stage3-summary.md` |
| 未测项说明 | Edge 浏览器矩阵按既定环境跳过；本地隔离验收（tmpfs MySQL/MinIO）非生产部署验收 | — | — | — | — | — | — |

## 2. 2×2 拼图视觉审图结论（1440×850）
- **拼图路径（不入 Git）**：`qa-artifacts/stage3-matrix-visual/collage-1.png`、`qa-artifacts/stage3-matrix-visual/collage-2.png`（基于 `stage2-chrome/screenshots/01`～`08` 生成，长边 1440px）。
- **审图结论（基本通过，另见 P2-3 组织归属列头折行）**：
  - `collage-1`：`01` 顶栏「意见箱」「消息与审批+数字徽标」「账号菜单」图标与文字对齐清晰、无重叠，联通红按钮层级合规；`02` 导出完成后状态条与「下载 Excel」正常（注：该帧为导出完成后截图，非弹窗展开帧）；`03` 正式项目台账表头/滚动区与「列设置」浮层布局规整；`04` 标杆表结构清晰且无导入/导出入口。
  - `collage-2`：`05` 计收与 `06` 排产暗黑 16:9 驾驶舱 KPI、中国地图及南海诸岛小框、图表渲染清晰无遮挡（1440×850 下按 `CockpitShell` 16:9 舞台规则右侧留约 71px 横向滚动）；`07`/`08` 为测试离页释放与旧地址跳转重定向瞬态帧（显示「正在加载...」），未见样式破损。

## 3. 当前未关闭缺陷清单（按严重度打包）

### P0（阻断）
- 无。

### P1（阻断合入，共 1 项）
1. **`[前端逻辑缺陷]` 全局隐藏所有业务字段时，商机导出弹窗未展示「没有可导出的字段」提示**
   - **影响范围**：Chromium `desktop` / Chrome / Firefox（LOCAL_ACTOR，3 浏览器必现），用例 `export-fields.spec.ts:275`（`全局隐藏所有业务字段时不能回退全量导出`）。
   - **复现步骤**：切换管理员登录 -> 拦截 `GET /api/v1/projects/exports/fields` 返回 `{ "data": [] }` -> 进入 `/opportunities` 点击「导出」打开 `projects-export-modal`。
   - **预期 vs 实际**：预期弹窗显示「没有可导出的字段」、0 个复选框且「生成导出文件」禁用；实际弹窗渲染红色错误告警「请求失败（200）」+「重试加载导出字段」及「无匹配字段」，未出现「没有可导出的字段」。
   - **证据**：`run-0P8yClXA/results/export-fields-全局隐藏所有业务字段时不能回退全量导出-desktop/{test-failed-1.png,trace.zip}`；`run-rvfnpqPg/results/export-fields-全局隐藏所有业务字段时不能回退全量导出-{chrome,firefox}/{test-failed-1.png,trace.zip}`。

### P2（一般缺陷，共 4 项）
1. **`[前端逻辑缺陷]` Firefox 下 `/revenue` 表格列宽缩窄未收敛至最小值 72px**
   - **影响范围**：Firefox（LOCAL_ACTOR，Chrome 通过），用例 `system-ux.spec.ts:138`（`账号切换隔离个人列宽并限制最小值`）。
   - **复现步骤**：Firefox 以管理员进入 `/revenue` -> 拖拽首列（费用账期）列宽手柄向左 `-500px`。
   - **预期 vs 实际**：预期表头 `th` 宽度收敛至 `72px`（±0.5px）；实际 Firefox 保持 `96px`（偏差 `24px`）。
   - **证据**：`run-rvfnpqPg/results/system-ux-账号切换隔离个人列宽并限制最小值-firefox/{test-failed-1.png,trace.zip}`。
2. **`[前端逻辑缺陷]` `/scheduling/import` 阻塞层结束后未恢复触发前焦点**
   - **影响范围**：Chromium `desktop`（LOCAL_ACTOR），用例 `blocking-overlay.spec.ts:81`（`阻塞层入场及动画结束后隔离键盘与双击，结束时恢复焦点`）。
   - **复现步骤**：进入 `/scheduling/import`（焦点在 `h2`「第一步：上传文件与确定工作表」）-> 上传触发阻塞层 -> 接口返回 400 结束阻塞层。
   - **预期 vs 实际**：预期阻塞层卸载后焦点回到 `h2` 标题；实际 `h2` 持续为 `inactive`（未聚焦）。
   - **证据**：`run-0P8yClXA/results/blocking-overlay-阻塞层入场及动画结束后隔离键盘与双击，结束时恢复焦点-desktop/{test-failed-1.png,trace.zip}`。
3. **`[视觉偏移]` `/revenue/organizations`「归属省份」列头在 1440×850 桌面视口折行为 2 行**
   - **影响范围**：Chromium `desktop`（LOCAL_ACTOR），用例 `ledger-details-and-anchored-filters.spec.ts:18`（`组织归属管理允许设置和取消，筛选和详情保持来源原值`）。
   - **复现步骤**：1440×850 视口以管理员访问 `/revenue/organizations`，检查列头「归属省份」文本行盒数。
   - **预期 vs 实际**：预期单行渲染（`getClientRects().length === 1`）；实际折为 `2` 行。
   - **证据**：`run-0P8yClXA/results/ledger-details-and-anchore-0f7d9-s-组织归属管理允许设置和取消，筛选和详情保持来源原值-desktop/{test-failed-1.png,trace.zip}`。
4. **`[前端逻辑缺陷]` `/admin/backups` 备份受理成功 Toast 与页面告警 `role="alert"` 冲突导致下载校验失败竞态**
   - **影响范围**：Chrome（SESSION，Firefox 通过），用例 `session/session.spec.ts:125`（`backups.ts:73`）。
   - **复现步骤**：真实会话管理员在 `/admin/backups` 创建备份并快速完成后，拦截 `/download-check` 返回 410 并点击「下载归档」。
   - **预期 vs 实际**：预期页面唯一业务告警显示「归档校验失败，请核查存储」；实际 `ant-message-notice-success`（「备份任务已受理…」）仍带 `role="alert"` 驻留，导致出现 2 个 `role="alert"` 元素触发 strict mode 失败。
   - **证据**：`run-AaEpk1Pr/results/session-管理员创建完整备份、核对摘要并下载；非管理员拒绝访问且失败校验不下载-chrome/{test-failed-1.png,trace.zip}`。

## 4. 本轮已关闭历史缺陷
- 无（首轮回归验收）。
