# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结基线 `1c40e9821be0b2bce87c589fdd82f2d97d4cea1e`）
- **验收结论**：**待修复**（存在 1 项 P1 集成测试回归缺陷阻断 CI `verify`；包 B 全部业务功能 AC-01～07 与权限/离线合规黑盒验证均已通过）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-import-templates-province-select/03-schema.sql, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-import-templates-province-select/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | FAIL | 单测 `./mvnw -q test` 57 组 210 用例全过（`qa-mvn-test.log`）；8 个受影响 `*IT` 93 用例通过 91、失败 2（`GewuImportIT`、`GewuDevicesAndAgentReviewsIT` 未同步新模板表头，见 P1-1，`qa-mvn-it.log`）。黑盒 10 套模板下载/表头/常规格式/V84 九项行业/排产省市级联/计收三化与说明（41/41 PASS）、新旧与 `*` 表头兼容、常规格式日期与 BA 口径（纯年月仅限月字段、完整日期拒 `2026-05`/`202605`、审签 `--` 保留、编号无科学计数法、进度 `0%`/`50`）、月度 Token 与暂存恢复均通过（`qa-blackbox-api.log`）。`SESSION` 宽查看窄导入（`projects` 35 vs 1）及在线撤权（`reference-data?purpose=import`/`template`/`upload` 即时 403、默认查看仍 200）通过（`qa-blackbox-session-ui.log`）。 |
| 端到端 E2E（PC） | PASS（含 P2 备注） | 12 个更新 spec 于 Chrome+Firefox（`1440×850`，跳过 Edge）实跑：`session/import-wizard.spec.ts` 双浏览器 2/2 PASS（`run-LRAt5pC0`）；11 个 `LOCAL_ACTOR` spec 在 Chrome 洁净库 8/11 全过，3 个非包 B 核心段存在基线/弹窗问题（见 P2-1，`run-3LjOS3po`）。黑盒 8 导入页（项目/历史快照/排产/计收/格物/设备/万悟/评审）真实模板上传、简称自动归一（`吉林`→`吉林省`、`广西`→`广西壮族自治区`、`北京`→`北京市`）、地市级联、仅归一直接提交、错字/残缺词预填筛选与清空、换省清市于 Chrome（`run-Gu3yKra7`）与 Firefox（29/29 PASS，`run-Ih7mrlrg`）`1440×850` 均通过，零控制台/页面报错与异常 4xx/5xx，截图留存 `qa-artifacts/screenshots/`。 |
| 视觉还原度 | N/A | `01-prd.md` 明确本期不涉及界面排版与样式改动，无 `01b-ui-spec.md` 与 `ui-preview/`；已核对 `1440×850` 矮屏下 8 个导入页预检表格与修正弹窗可正常展示与操作。 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | `cd frontend && npm run format:check && npm run build` 通过（`qa-fe-build.log`）；静态扫描 `frontend/index.html`、`frontend/dist/`、`src/main/resources/` 确认零公网 CDN 资源、零硬编码调试地址。 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
1. **[P1] [后端缺陷] 2 个存量集成测试未同步新版规范化模板表头，导致 `./mvnw verify` 失败阻断 CI 门禁**
   - **定位**：`src/test/java/com/pluto/ndi/integration/GewuImportIT.java:150,158` 与 `src/test/java/com/pluto/ndi/integration/GewuDevicesAndAgentReviewsIT.java:690,694-695`。
   - **复现步骤**：执行 `./mvnw -q failsafe:integration-test failsafe:verify -Dit.test="GewuImportIT,GewuDevicesAndAgentReviewsIT"`。
   - **预期 vs 实际**：预期 2 个集成测试随新模板表头同步更新并全部通过；实际 `GewuImportIT` 仍断言第 1 行原始表头为旧纯字段名（`["省份", "地市", ...]`）而断言失败，`GewuDevicesAndAgentReviewsIT` 仍用旧纯字段名取值填表并提交 `f -> f` 映射，触发 `BusinessException: 预检失败：映射列不存在或重复使用`。
   - **修复建议**：同步上述两处 `*IT` 对模板表头的逻辑名剥离/映射键构造（与 `ProjectImportIT`/`ProductionPlanIT`/`RevenueIT` 保持一致），并复跑 `./mvnw -q verify` 验绿。

2. **[P2] [测试资产] 3 个既有 `LOCAL_ACTOR` E2E 用例非包 B 段落基线失败及跨浏览器同库串行污染（非包 B 功能缺陷）**
   - **定位**：`frontend/e2e/intelligence-capability.spec.ts:66`（期望 `404` 实得 `403`）、`frontend/e2e/november-requirements.spec.ts` 前 3 条（`industryCode` 为 `"P09"` 等；包 B 涉及的第 4 条格物导入双浏览器均通过）、`frontend/e2e/revenue-source-search.spec.ts:93`（弹窗遮挡切换账号按钮；包 B 涉及的第 1 条修正搜索通过）。另 `run-project-e2e.sh` 矩阵模式 Chrome/Firefox 共享同一 DB 导致后跑浏览器出现 409/累计值翻倍（独立洁净库下 Firefox 29/29 全过）。
   - **建议**：后续由测试基线维护单独立处理，不阻断包 B 业务验收。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- （无，本轮为第 1 轮首次验收）
