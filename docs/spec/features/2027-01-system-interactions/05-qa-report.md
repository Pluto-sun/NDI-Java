# 测试验收报告（05-qa-report）

- **测试轮次**：第 2 轮（Issue #55 系统交互优化二轮返修冻结验收）
- **验收结论**：**【验收通过】**（P0/P1 缺陷清零）
- **冻结基线**：分支 `feat/2027-01-system-interactions`，冻结代码 SHA `4604b4443910050cd981ee8688df7b76abfe246b`（负责人跳过 UI；离线合规通过）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityDirectory.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/ProjectBindingAccountsTest.java`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-system-interactions/qa-artifacts/round2/`

## 1. 分层验证汇总
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 前端纯测 / 格式 / 构建（二轮 `4604b444`） | PASS | `e2e/*.unit.mts`、`npm run format:check && npm run build` 全绿（14s，退出码 0），见 `r2-report.md` |
| 定向 E2E 复验（二轮 `4604b444`，Chrome/Firefox） | PASS | `LOCAL_ACTOR` 定向 5 项 × Chrome/Firefox 共 10/10 全绿（48.8s），见 `run-yDXQCpGB` |
| 后端单测与集测（复用 `10d2a56`） | PASS | `10d2a56..4604b444` 零后端改动；复用 Java 单测 427/427、IT 312/312 通过 |
| `SESSION` 隔离栈 E2E（复用首轮） | PASS | `3c9aa77..4604b444` 零鉴权改动；复用首轮 `SESSION` 17/17 全部通过，见 `run-tIlGvpzz` |
| 核心桌面矩阵与全量 `LOCAL_ACTOR`（复用首轮） | PASS | 复用首轮 Chrome/Firefox 5/5 核心矩阵（`run-6Ctq2acr`）及 `LOCAL_ACTOR` 其余 9 项（`run-N07KvNWB`） |
| 视觉还原度 | N/A | 负责人已跳过 UI（无 `01b-ui-spec.md`） |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 无公网 CDN、外部字体或远程脚本引入，离线合规通过 |

## 2. AC-01 ~ AC-06 验收矩阵
| AC | 结论 | 验证说明 |
| :--- | :---: | :--- |
| **AC-01** | PASS | 正式项目/商机列表进出详情与后退保留草稿、筛选、勾选与滚动且列表/KPI 0 新请求；Chrome/Firefox 通过 |
| **AC-02** | PASS | 上轮 P1 排产 409 冲突取消放弃修改已闭环：仅重拉详情 1 次（列表/KPI 0 重拉），加载中与失败态均不露旧值；冷直达关闭加载、保存单次刷新、末页删空回退及 `SESSION` 切号/撤权隔离均通过 |
| **AC-03** | PASS | `/admin/feedback` 1440×850 与 1920×1080 双视口省略、聚焦全文、拖宽持久化与恢复默认在 Chrome/Firefox 通过 |
| **AC-04** | PASS | 能力指标管理五项固定顺序、受限子序列及评审直达权限校验在 `LOCAL_ACTOR` 与 `SESSION` 均通过 |
| **AC-05** | PASS | 后端单测、前端纯测与 Chrome/Firefox E2E 覆盖空词预选、手清不回填、零候选提示及迟到响应保护 |
| **AC-06** | PASS | 存量编辑保留原值（含空值/仅姓名）、阶段推进单审批人仍须手选、排产文本接口人反例及同名同序稳定选择均通过；`04-dev-tasks.md` 6 个切片（`SLICE-01` ~ `SLICE-06`）已全部勾选 |

## 3. 当前未关闭缺陷与遗留/未覆盖说明
- **当前未关闭缺陷**：无 P0/P1/P2 阻断缺陷。
- **未覆盖与诚实说明**：
  - 宿主机未安装 Microsoft Edge，Edge 浏览器矩阵已按要求跳过。
  - 零候选与单审批人 E2E 采用拦截并裁剪真实 `GET` 响应（断言真实响应正常）的方式覆盖，而非构造真实单人组织种子数据。

## 4. 本轮已关闭历史缺陷（每条 1 行）
- **[已关闭][P1]** 排产详情 409 冲突后取消放弃修改未重拉最新备注：`ProductionDetailPage.tsx` 新增 `discardEdit()` 仅重拉详情且加载/失败态屏蔽旧缓存值，Chrome/Firefox 复验通过（`4604b44`、`run-yDXQCpGB`）。
- **[已关闭][P2/文档]** 补齐冷直达关闭加载、零候选、迟到响应、存量编辑、单审批人及排产文本反例正式 E2E，并勾选 `04-dev-tasks.md` 全部 6 个切片（`4604b44`、`run-yDXQCpGB`）。

## 5. 外置证据路径清单（不入 Git）
- 二轮独立复验报告：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-system-interactions/qa-artifacts/round2/r2-report.md`
- 二轮 Chrome/Firefox 定向 E2E（10/10）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-yDXQCpGB`
- 首轮 `SESSION` 隔离栈 E2E（17/17）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-tIlGvpzz`
- 首轮 Chrome/Firefox 核心矩阵（5/5）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-6Ctq2acr`
- 首轮 `LOCAL_ACTOR` 全量 E2E（其余 9 项复用）：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-N07KvNWB`
