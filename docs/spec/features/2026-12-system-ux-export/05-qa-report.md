# 测试验收报告（05-qa-report）

- **初验轮次**：第 1 轮（需求包 3：系统级前端体验与导出治理）
- **分支 / 被测冻结 SHA**：`feat/2026-12-system-ux-export` / `5c661324b389c5383c40dafb5d715d442383f7c4`（JAR SHA256: `45f4f9b8475d1dfaeeae467b3d82a70ff3a548e89b8f9d25ec788372227b10b1`）
- **初验结论**：**【打回整改】**（存在 1 项 P1 阻断缺陷 + 4 项 P2 缺陷）
- **收口结论**：负责人 e2041 接受纯测试修复后的定向复验，免二次 QA。初验五项均按测试问题关闭，未留 P0/P1。e2047 确认下列七项高危命中，批准文档、推送、PR 及应跑 CI 全绿后合入 main，不部署。未进行第二轮 QA 签署。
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

## 3. 当前未关闭缺陷
- 本次初验列出的五项均已关闭。未重跑全量矩阵，未覆盖 Edge 或生产部署。

## 4. 初验问题与负责人放行依据
`f714d97bb3397d960617915a9defa8d86d44b7f6` 仅修改五个 E2E 测试文件，业务代码与初验一致。以下为初验现象及复核结果。

| 初验项 | 测试修正与验证 |
| --- | --- |
| P1 商机空字段显示请求失败 | 模拟成功响应补齐 `code: OK`，区分失败与空数组。空态下切换选列方式仍无选项且不能生成。 |
| P2 Firefox 列宽停在 96px | 在视口内释放拖柄，仍越过下限，验证最小宽度 72px。 |
| P2 排产导入焦点未恢复 | 遮罩交互后、上传前重新聚焦并确认标题获得焦点，再验证阻塞结束后的恢复。 |
| P2 归属省份疑似折行 | 仅测标题文本行盒，排除拖柄矩形，验证单行。 |
| P2 备份下载告警冲突 | 按归档校验失败文案定位告警，排除同时存在的受理成功提示。 |

证据位于主仓 `.orca-artifacts/verify-ndi-java/`。定向复验共 10/10，均退出 0。

| 证据目录 | 模式与范围 | 结果 |
| --- | --- | --- |
| `run-4YPMXCjy` | LOCAL_ACTOR Chromium desktop | 4/4 |
| `run-7gzh94yq` | LOCAL_ACTOR Chrome、Firefox | 5/5 |
| `run-qeRFXe4C` | SESSION Chrome 备份 | 1/1 |
| `run-37241owT` | 另测真实 SESSION 商机列配置 | 全隐藏返回 400 且配置不变。隐藏其余 21 列成功，必须保留项目名称。请求隐藏字段返回 400，已恢复配置。 |

空数组仅为模拟接口响应，真实商机配置无法通过全隐藏产生该状态。
