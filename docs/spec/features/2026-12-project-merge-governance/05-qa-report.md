# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立 QA 首轮验收）
- **验收结论**：**【验收通过】**（P0/P1 缺陷清零，仅 1 条 P2 非阻断告警）
- **冻结基线**：冻结业务 SHA `5f8c2437` / 冻结验收 SHA `1b19699`（分支 `feat/2026-12-project-merge-governance`）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-project-merge-governance/03-schema.sql, DDL:src/main/resources/db/migration/V93__formal_project_merge.sql, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentitySessionIT.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-project-merge-governance/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 隔离 MySQL 8.4（默认 binlog 开/信任关）：单测 290/290（15s）；定向 IT 102/102（39s，含 `FormalProjectIT` 33、`FormalBatchIT` 9、`FormalMigrationIT` 1、`RevenueIT` 44、`IdentitySessionIT` 15），零报错 |
| 端到端 E2E（PC） | PASS | 隔离栈 `verify-ndi-java`：Chromium 1440×850 `2/2`（17.3s，`run-rQTJq9i0`）、Firefox 1440×850 `2/2`（22.4s，`run-1MBg0MEw`）；按负责人约定跳过 Edge；后端日志零 `ERROR/Exception` |
| 视觉与视口审图 | PASS | 1440×850（大屏）与 1280×720（矮屏）四核心页实测无横向溢出、表格区高度 ≥202px 未压扁、零 4xx/5xx；`visual-review-1.png`、`visual-review-2.png` 对照 `01b-ui-spec.md` 一致 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 静态核验 `git diff main...1b19699 -- frontend/src/` 全部 16 个变更文件，零公网 CDN、零外部字体/脚本、零硬编码调试地址 |

## 2. AC-01 ～ AC-11 覆盖矩阵
| AC | 验收要点 | 后端单测 / 定向 IT | Chromium & Firefox E2E / 视口审图 | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| `AC-01` | 合并预览/互换/签约计收五态/拒绝非法源 | `FormalMergeRulesTest`、`FormalProjectIT` | 双选预览、详情按号检索直通合并均全绿 | PASS |
| `AC-02` | 单事务生效/防双算/标杆取或/高精度重算 | `FormalProjectIT`（回滚原子性/商机迁移） | 双浏览器验证生效与 `-0.0001000000000000001` 汇总 | PASS |
| `AC-03` | 生效别号锁定占用/旧号计收路由/撤销释放 | `FormalProjectIT`、`RevenueIT.FormalSync` | 旧号导入冲销自动路由主项目，撤销后归回源项目 | PASS |
| `AC-04` | 免审直通 vs 第 6 组双锁审批/SESSION CSRF | `FormalProjectIT`、`FormalBatchIT`、`IdentitySessionIT` | 填报人送审→管理员审批；管理员免审直通 | PASS |
| `AC-05` | 无触发器不可变快照/合并记录筛选与抽屉 | `FormalMigrationIT`（V93 无触发器）、`FormalProjectIT` | `/projects/merges` 检索与快照抽屉核验通过 | PASS |
| `AC-06` | 一键撤销/旧号新增笔数提示/双侧重算回源 | `FormalProjectIT`（并发撤销/链式逆序） | 弹窗提示 `1 笔`、撤销后源/主项目与计收精确回源 | PASS |
| `AC-07` | 仅保留二次合并与人工编辑 2 类硬拦截 | `FormalProjectIT` | 旧号新增计收不拦截撤销，副标题与契约一致 | PASS |
| `AC-08` | 异常计收治理 4 类聚合/KPI/Scope 过滤 | `FormalProjectIT` | `/projects/governance` 4 类 Tab 与负净额列表通过 | PASS |
| `AC-09` | 补录消警/负净额重算/`SYSTEM_ADMIN` 全量回填 | `FormalProjectIT` | 负净额重算抽屉提示仍为负、管理员可见全量回填 | PASS |
| `AC-10` | 跨省归属冲突确认解除/异省计收重开预警 | `FormalProjectIT`（确认/重开/剪枝全覆盖） | 治理面板「跨省归属冲突项目」Tab 与布局核验通过 | PASS |
| `AC-11` | AntD 6 + 公共壳/离线/`data-testid`/多视口 | N/A | 双浏览器 E2E 全绿，1440×850 与 1280×720 拼图审图通过 | PASS |

## 3. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **P0 / P1 缺陷**：无。
- **P2（非阻断，建议后续顺手清理）**：`[前端逻辑缺陷]` 访问 `/projects/merges` 时浏览器控制台输出 1 条 Ant Design 6 弃用告警（`[antd: Modal] maskClosable is deprecated. Please use mask.closable instead.`）。复现：打开 `/projects/merges`；预期：零 AntD 弃用告警；实际：控制台打印 warning（不影响功能）；归属：前端（`frontend/src/features/formal-projects/FormalProjectMergesPage.tsx:615`）。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- （无；本轮为首轮验收）

## 5. 外置证据清单（不入 Git）
- 阶段1记录：`qa-artifacts/stage1-backend-chrome.md`
- 浏览器截图与 trace：`qa-artifacts/chrome/`、`qa-artifacts/firefox/`（`run-rQTJq9i0`、`run-1MBg0MEw`）
- 大屏/矮屏视口报告与截图：`qa-artifacts/viewports/viewport-report.json` 及 `*-1440x850.png`、`*-1280x720.png`（`run-lMfjoq01`）
- 终态视觉对比拼图：`qa-artifacts/visual-review-1.png`、`qa-artifacts/visual-review-2.png`
