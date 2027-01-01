# 测试验收报告（05-qa-report）

- **需求代号 / Issue**：`2027-01-audit-lookup` / #56（操作日志增强）
- **测试轮次**：第 1 轮（冻结验收）
- **验收结论**：**【验收通过】**（P0=0，P1=0，P2=3；放行合入前须补齐 P2-2 高危确认单 `06-high-risk-confirm.md`）
- **冻结分支 / 被测 SHA**：`feat/2027-01-audit-lookup` / `e3990e2763fe5e76efea097f55e135815ce941ea`
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/src/features/admin/operationLogs/LogFilters.tsx`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-audit-lookup/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | **PASS** | `OperationLogTest`（4s）与 `operation-logs.unit.mts`（0s）全绿；`check-migrations.py` 通过（13 versions，零新增表/字段/迁移）；`80b64c0..e3990e2` 仅微调 E2E 故障注入时序，业务源码未变。 |
| 端到端 E2E（PC 1440×850） | **PASS** | 隔离 tmpfs 环境 Chrome + Firefox 全绿：`LOCAL_ACTOR` 8/8（37.0s）+ `SESSION` 2/2（9.8s）；黑盒探针实测真实软删、`SYSTEM_FEEDBACK` 详情回查及真实 `PROJECTS`/`BATCH_DELETED` 批量裁剪均通过。 |
| 视觉还原度（1440×850 审图） | **PASS** | 跳过 `01b-ui-spec.md`（PRD 声明复用既有页面）。审阅 9 张双浏览器截图拼图（`montage-1.png`、`montage-2.png`）：矮屏表格不压扁可滚动、历史/现状语义与不伪造提示清晰、无溢出遮挡。 |
| 交付合规（`offline` 零 CDN） | **PASS** | 扫描 `main...HEAD` 前后端增量代码，零公网 CDN、外部字体、远程脚本或调试残余。 |

## 2. AC-01 至 AC-06 与重点红线核验汇总
| 核验项 | 结果 | 实证摘要与残余限制 |
| :--- | :---: | :--- |
| **AC-01 中文化与原文保护** | **PASS** | `AuditLabels` 精确映射完整事件/资源码，支持「事件码+数量」、保留未知原码与中文，列表/详情/CSV 口径一致且不改写库内原文（含非阻断 UI 瑕疵 P2-1）。 |
| **AC-02 检索与 ID 区分** | **PASS** | `OperationLogMapper.FILTERED` 消除 `COALESCE` 遮蔽，支持中文资源/动作、编号、UUID、摘要、IP 检索；分页与导出一致，列表/详情/CSV 明确区分事件 ID 与业务记录 ID。 |
| **AC-03 历史/现状与重试** | **PASS** | 抽屉严格区分「本次操作记录」与「当前业务详情」，含「缺失的历史值标为未记录」声明；关闭保持筛选/页码/滚动位置；503 与业务回查失败均支持原位重试。 |
| **AC-04 权限/删除/复用边界** | **PASS** | 三接口强校验 `SYSTEM_ADMIN`，`AuditReader` 独立校验当前访问者业务权限与省市范围；SESSION 非管理员三接口均 403；真实软删后回查静默降级不可用且无 500。同号复用逻辑已在源码与单测核验（见残余限制）。 |
| **AC-05 批量逐条鉴权与无伪造** | **PASS** | `OperationLogLookup.filter()` 逐条鉴权并裁剪无权/已删 ID（黑盒实测 `BATCH_DELETED` 已删 `records` 被裁剪），纯计数批次不伪造明细，缺失历史值标「未记录」。 |
| **AC-06 零迁移与零回填** | **PASS** | `git diff main...HEAD` 确认零新增库表/字段、零 Flyway 迁移、零历史回填脚本。 |

**残余环境与测试限制（如实记录）**：
1. **浏览器矩阵**：已覆盖 Chrome + Firefox（1440×850 desktop）；宿主机未安装 Microsoft Edge，Edge 未覆盖。
2. **同号复用与混合批次黑盒探针**：`PROJECT_CREATED` 缺 `resource_id` 编号兜底与 `FORMAL_PROJECT` 复用 `refNo` 均已在阶段 1 源码与 `OperationLogTest` 核验；阶段 2 黑盒探针在 SQL 造数阶段因脚本自身错误连续失败 2 次触发止损，未完成 SQL 注入实跑。
3. **批量抽屉截图时机**：`05/06` 截图捕于抽屉滑入过渡帧，未截取滚动后「当前业务详情」卡片，但内容断言已在双浏览器 E2E 全绿通过。

## 3. 视觉审图结论
- **结论**：**PASS（无 `[视觉偏移]` 缺陷）**。
- **审图要点**：`montage-1.png`（Chrome/Firefox 列表与历史对比抽屉）与 `montage-2.png`（批量抽屉、普通账号隐藏菜单、SESSION 登录失败审计抽屉）在 1440×850 矮屏下表格体高度充裕、右侧固定操作列对齐、联通红主按钮与灰描边次按钮符合品牌规范、历史与现状分区及「未记录」提示清晰无误导、无文字截断或布局遮挡。

## 4. 分级缺陷清单（P0/P1 阻断合入）
- **P0（阻断）**：无
- **P1（高危）**：无
- **P2-1 `[前端逻辑缺陷]` 批量/合并抽屉当前业务卡片标题展示英文资源码**：
  - 复现：查看 `PROJECT_IMPORT`/`PROJECTS`/`FORMAL_PROJECT_MERGE` 等跨资源类型日志详情抽屉的「当前业务详情」卡片。
  - 预期 vs 实际：预期标题展示中文资源名（如 `商机 · 业务记录 ID ...`）；实际 `LogTable.tsx` 在 `record.resourceType !== data.resourceType` 时输出英文码（如 `PROJECT · 业务记录 ID ...`）。建议后端 `OperationLogRow.Current` 补充 `resourceLabel`。
- **P2-2 `[环境阻塞]` 高危初筛命中 `filter` 词法但缺少 `06-high-risk-confirm.md`**：
  - 复现：执行 `bash scripts/check-high-risk.sh` 输出 `HIGH_RISK=YES`（词法误报 `LogFilters.tsx`），核查需求目录文件列表。
  - 预期 vs 实际：预期按 `AGENTS.md` §7 补齐 `06-high-risk-confirm.md`（≤50 行）并写入 PR 描述；实际尚未生成，须在合入 PR 前补齐。
- **P2-3 `[后端缺陷]` 缺少 #56 场景的真实 MySQL 集成测试固化**：
  - 复现：核查 `git diff main...HEAD -- src/test/`。
  - 预期 vs 实际：预期在 `IdentityAdministrationScenarios.java` 补充真实 SQL 检索、软删裁剪与编号兜底 IT；实际仅新增 Mock 单测 `OperationLogTest.java`，建议后续补齐。

## 5. 外置证据索引（不入 Git）
- 阶段 1 审计报告：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-audit-lookup/qa-artifacts/stage1-audit.md`
- 阶段 2 E2E 报告：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-audit-lookup/qa-artifacts/stage2-e2e.md`
- 视觉审图拼图 1（列表与详情 2×2）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-audit-lookup/qa-artifacts/montage-1.png`
- 视觉审图拼图 2（批量/权限/SESSION 3×2）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-audit-lookup/qa-artifacts/montage-2.png`

## 6. 本轮已关闭历史缺陷
- （无）
