# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（同 SHA 差量黑盒验收）
- **验收结论**：**【验收通过】**
- **冻结 SHA**：`fb669033edab3b2e7483dde00ecaca2a8c52888e`（分支 `feat/2027-01-cockpit-year`）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-cockpit-year/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 基线与预检复核 | PASS | 复核同 SHA `fb669033` 预检：`verify-gate.sh revenue,capability,shared --impact cockpit,export`（单测 373 / IT 344 / 前端 98 / 格式构建全绿）及 Chromium 15/15（`precheck-fb669033/summary.txt`）。 |
| 接口契约与数据落库 | PASS | 隔离 MySQL 注库实测（`qa-exec.log` / `run-pacZXOeq`）：计收 2025-12 与 2026-01 跨年及脏账期（`2026-99`/`""`）准确归属/过滤且零 500；万悟与计收 6 组非法年份直调均返回 HTTP 400；万悟跨年 Token（100+30=130）、缺上线月份 Token（20）、仅 Token 年份（2024）及部署当前存量（1）均与契约一致。 |
| 端到端 E2E（PC） | PASS | 正式 E2E `cockpit-year.spec.ts` 6/6 全过（`e2e-cockpit-year.log` / `run-8VGXqAeL`）；`--exec` 真实隔离联调（`qa-exec.log`）验证 1440×850 矮屏切年、仅 Token 年份真实下拉、真实响应延迟 800ms 快速切年防竞态、手动与 30 分钟自动刷新保年、部署下钻无 `year`/`yearBasis`，零控制台错误、零异常 4xx/5xx。 |
| 视觉与布局检查 | PASS | 无独立 UI 改版设计稿，对照 1440×850 矮屏 2×2 拼图（`qa-artifacts/qa-grid-2x2.png`）审图：两舱暗黑舞台指标卡、趋势图、地图、明细表与「当前存量」标注清晰，无挤压遮挡或异常溢出。 |
| 交付合规（offline） | PASS | `git diff origin/main...HEAD -- frontend/` 零新增公网 CDN/外部字体引用；验收容器（tmpfs）与隔离端口收尾清理干净，业务源码零改动。 |

## 2. AC-01 至 AC-05 逐条结论
| AC 编号 | 结论 | 关键实测依据 |
| :--- | :---: | :--- |
| `AC-01` | PASS | 正式 E2E 验证上海跨年默认当前年与历史 1–12 月/当年截止月口径；隔离直调万悟（`abc`/`999`/`20260`/`0000`）、智能体台账（`bad`）与计收（`abc`）非法年份均返回规范 HTTP `400`（`qa-exec.log`）。 |
| `AC-02` | PASS | 隔离库注入导出月均为 `2026-01`、费用账期分别为 `2025-12`（20万）、`2026-01`（50万）、`2026-99`（90万）与空串（80万）样本：2025 年合计/12月/区域均为 `20万`，2026 年合计/1月/区域均为 `50万`，脏账期不入账无 500；下钻 `/api/v1/revenue/entries?month=2025-12` 仅含 `QA-C1`（`01-revenue-2025.png`、`02-revenue-2026.png`）。 |
| `AC-03` | PASS | 隔离库构造 2025 年上线智能体在 2026-03 用量 100、2026 年新上线智能体在 2026-04 用量 30、另含 2024-06 用量 20：2026 年万悟驾驶舱新增上线精确为 `1`、Token 用量精确为 `130万`，2024 年用量不串入（`04-wangwu-2026-race-ok.png`）。 |
| `AC-04` | PASS | 切换 2024/2025/2026 年万悟已部署存量恒为 `1 条`，卡片/下钻按钮/页脚均显式标注「当前存量」；点击部署下钻 URL 与 `/api/v1/capability/wangwu` 请求均不含 `year`/`yearBasis`；缺「上线月份」但有 `2024-06` 用量的智能体在 2024 年仅计入 Token `20万`、新增上线 `0`（`03-wangwu-2024-token-only.png`）。 |
| `AC-05` | PASS | 仅 Token 年份 `2024年` 出现在真实下拉并可切换查询，新增上线排行呈规范空态；真实接口延迟 2025 响应 800ms 后快速切 2026，最终稳定保留 2026 数据无错位；手动刷新与 30 分钟自动刷新均保留所选年份 `2026`；失败重试与权限下钻由 `cockpit-year.spec.ts` 6/6 及预检 15/15 覆盖。 |

## 3. 未覆盖说明与风险提示
- 本地隔离验收未覆盖 `SESSION` 登录态复测、Firefox/Edge 三浏览器矩阵及外网真实地图边界（使用隔离离线地图 fixture），属本地差量验收边界。
- `check-high-risk.sh` 命中 `frontend/src/features/capabilities/RecordFilters.tsx`（`HIGH_RISK=YES`），合入前请按工程规范确认高危变更记录（`06-high-risk-confirm.md`）。

## 4. 当前未关闭缺陷清单（P0/P1 阻断合入）
- （无未关闭缺陷）

## 5. 本轮已关闭历史缺陷（每条 1 行）
- （无）
