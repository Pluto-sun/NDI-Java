# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮复测（冻结基线 `f1a157012c615608e731d96b52f0550121f2e1cc`，对比第 1 轮 `97bef2c068f754c8fc1965998d04dcb57fa5b094` 仅改动 `GewuImportIT.java` 与 `GewuDevicesAndAgentReviewsIT.java` 2 个后端集成测试，+33/-6，未触碰生产/前端代码）
- **验收结论**：**【验收通过】**（P0/P1 清零；完整 `./mvnw verify` 481/481 全过且 0 skipped，隔离双浏览器定点复测 18/18 全过，其余未改动功能沿用第 1 轮证据）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-import-templates-province-select/03-schema.sql, AUTH/SEC:frontend/e2e/session/import-wizard.spec.ts`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-import-templates-province-select/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 本轮执行完整 `./mvnw verify`（`BUILD SUCCESS`，`qa-r2-mvn-verify.log`）：单元测试 Surefire 57 类 210/210 通过（0 失败/0 错误/0 跳过），集成测试 Failsafe 42 类 271/271 通过（0 失败/0 错误/0 跳过），合计 99 类 481/481 全过。明确核实原失败项 `GewuImportIT`（3/3 PASS，0 skipped）与 `GewuDevicesAndAgentReviewsIT`（18/18 PASS，0 skipped）均真实执行通过。未改动的 10 套模板黑盒（41/41 PASS）、日期/格式口径与 `SESSION` 宽查窄导/在线撤权均沿用第 1 轮通过证据（`qa-blackbox-api.log`、`qa-blackbox-session-ui.log`）。 |
| 端到端 E2E（PC） | PASS（含 P2 备注） | 经 `git diff --stat` 核实未改生产与前端代码，按风险执行隔离数据定点复测（Chrome + Firefox `1440×850`，跳过 Edge，4 次独立库均经 `verify-ndi-java` Doctor 通过且收尾零残留，`qa-r2-e2e.log`）：`LOCAL_ACTOR` 跑 `gewu-devices-agent-reviews.spec.ts` + `import-revenue-device-dec07.spec.ts` 于 Chrome 8/8 PASS（`run-qykbl0Lh`）、Firefox 8/8 PASS（`run-zxwcETLN`）；`SESSION` 跑 `session/import-wizard.spec.ts` 于 Chrome 1/1 PASS（`run-yMMyc3oz`）、Firefox 1/1 PASS（`run-Sd3k8jpT`），合计 18/18 PASS。其余 8 导入页黑盒全链路（含简称归一、地市级联、预填筛选与换省清市）沿用第 1 轮 Chrome/Firefox 证据（`run-Gu3yKra7`、`run-Ih7mrlrg`、`qa-artifacts/screenshots/`）。 |
| 视觉还原度 | N/A | 本轮未触碰前端代码；`01-prd.md` 明确本期不涉及界面排版与样式改动，沿用第 1 轮 `1440×850` 矮屏 8 导入页预检表格与修正弹窗核验结论。 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 本轮未改动前端与资源文件，沿用第 1 轮 `npm run format:check && npm run build`（`qa-fe-build.log`）及静态扫描零公网 CDN、零硬编码调试地址结论。 |

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- （无 P0/P1 阻塞缺陷）
1. **[P2] [测试资产] 3 个既有 `LOCAL_ACTOR` E2E 用例非包 B 段落基线失败及跨浏览器同库串行污染（非包 B 功能缺陷，不阻断验收）**
   - **定位**：沿用第 1 轮记录：`intelligence-capability.spec.ts:66`、`november-requirements.spec.ts` 前 3 条、`revenue-source-search.spec.ts:93` 非包 B 段落，以及 `run-project-e2e.sh` 矩阵模式同库串行污染（独立洁净库实测均通过）。建议后续由测试基线维护单独立处理。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- **[已关闭] [P1-1] `GewuImportIT` 与 `GewuDevicesAndAgentReviewsIT` 未同步新模板表头致 `./mvnw verify` 失败**：已按 `ExcelHeader.title` 同步表头解析与映射断言，本轮完整 `./mvnw verify` 481/481 全过（含 `GewuImportIT` 3/3、`GewuDevicesAndAgentReviewsIT` 18/18，均为 0 skipped）。
