# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（独立双阶段验收：Chrome + Firefox）
- **冻结分支 / SHA**：`feat/2026-12-cockpit-upgrade` / `b3aef9b965116e18a843847c170bf6567592cf4f`
- **验收结论**：**【验收通过】**（P0=0，P1=0，P2=0）
- **高危初筛回执**（`bash scripts/check-high-risk.sh main` 原样输出）：`HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/session/revenue.spec.ts, AUTH/SEC:frontend/e2e/session/scheduling.spec.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/CockpitProvinces.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/ProjectDataScope.java, AUTH/SEC:src/test/java/com/pluto/ndi/identity/service/CockpitProvincesTest.java`
- **本地证据目录（不入 Git）**：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-upgrade/qa-artifacts/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 复用 `855b80d` 多域门禁（432 单测 + 507 IT + 122 前端纯测 + 构建全绿，与 `b3aef9b` 仅差 2 个非业务测试文档文件）；Chrome/Firefox 实测 401/403/400 及实时撤权零泄露 |
| 端到端 E2E（PC 桌面） | PASS | Chrome `LOCAL_ACTOR` 15/15（`run-JyBHjvu0`）+ `SESSION` 3/3（`run-4kEfPlfC`）+ 真实 SESSION 探针（`run-CPHChwRu`）；Firefox `LOCAL_ACTOR` 15/15（`run-IdtBeaz8`）+ `SESSION` 3/3（`run-mvXmzhnY`）+ Workbench 真实 SESSION 切省/双高度 |
| 视觉还原度（对照 `01b-ui-spec.md`） | PASS | 2 张 2×2 拼图（`collage-1-cockpits.png`、`collage-2-scope-and-height.png`，1440×900）一次性审图通过：四舱移除返回按钮、顶栏单行无折行、计收单卡五档胶囊对齐、单省锁定胶囊、1440×850/1440×1000 维持 16:9 舞台无压扁 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 源码静态扫描 CDN/硬编码调试地址 0 命中；Chrome/Firefox 运行期 `externalRequests: []`（零外域请求） |

## 2. AC-01 至 AC-08 与 01b/02 契约通过矩阵
| 编号 | 验收项摘要 | 验证来源（复用门禁 + Chrome / Firefox 实测） | 结论 |
| :--- | :--- | :--- | :---: |
| AC-01 | 四舱移除左上角「返回工作台」，顶栏无遮挡 | Chrome & Firefox `cockpit-scope.spec.ts` + 探针 `backBtn=0` + 拼图审图 | PASS |
| AC-02 | 多省/全国默认「全国（全部）」，切省全舱联动与恢复 | Chrome & Firefox `cockpit-scope.spec.ts` + Chrome 四舱/Firefox 商机真实 SESSION 切省（`200`） | PASS |
| AC-03 | 单省/地市锁定本省；后端拒绝越权(403)/非法(400)与实时撤权(401) | 复用 `855b80d` 后端 IT + Chrome/Firefox `cockpit-scope.spec.ts` + Chrome 真实 SESSION 单省/地市/实时撤权探针 | PASS |
| AC-04 | 选省后手动刷新与 30 分钟自动刷新保持当前省分视角 | Chrome & Firefox `cockpit-scope.spec.ts`（手动刷新 + 1800s 时钟推进） | PASS |
| AC-05 | 计收仅「全国各省计收金额」新增 5 项单选，默认「全部」 | Chrome & Firefox `cockpit-scope.spec.ts` + Chrome 探针（0 额外请求）+ 拼图审图 | PASS |
| AC-06 | 计收 4 产品降序重排与 `resolveProductBucket` 一致，Tooltip 含 4 类+合计 | 复用 `855b80d` 单测/IT + Chrome & Firefox `cockpit-scope.spec.ts` + Chrome 悬停 Tooltip 实测 | PASS |
| AC-07 | 计收同时选省+产品仅显单省柱条，切回全部恢复 31 省并保留产品态 | Chrome & Firefox `cockpit-scope.spec.ts` + Chrome 探针（`["广东省"]`→`31`，`tabKept=true`）+ 拼图审图 | PASS |
| AC-08 | `1440×850` / `1440×1000` 暗黑 16:9 舞台、零 CDN、无报错、外部格物未改 | Chrome & Firefox `cockpit-polish.spec.ts`（下钻）+ 16:9 比例实测（1.7776~1.7780）+ 离线扫描 | PASS |
| 01b/02 | `01b-ui-spec` 冻结样式与 `authorizedProvinces`/`products` 契约 | 复用 `855b80d` 门禁 + Chrome/Firefox 全套 E2E + 拼图审图（已废止旧返回按钮不计回退） | PASS |

## 3. 分级缺陷清单
- **P0（阻断）**：无
- **P1（重要）**：无
- **P2（一般）**：无

## 4. 本轮已关闭历史缺陷
- 无

## 5. 未覆盖项与说明
1. **Microsoft Edge 未覆盖**：本机未安装 `/Applications/Microsoft Edge.app`，按指令跳过 Edge 矩阵，已由 Chrome + Firefox 双引擎覆盖。
2. **离线地图公网连通性未覆盖**：验收默认使用本地离线地图边界 fixture（`NDI_E2E_LIVE_MAP` 未开启），不代表公网在线地图连通性。
3. **Firefox 独立 SESSION 探针部分覆盖**：Firefox 正式 E2E（LOCAL_ACTOR 15/15 + SESSION 3/3）全绿，Firefox 真实 SESSION 探针已实测商机切省与双高度截图（`ff-01`~`ff-03`），在计收切回响应等待超时达 2 次止损上限停止；多省实时撤权与计收真实 SESSION 联调已由 Chrome 探针完整闭环。
4. **旧演示夹具说明**：种子账号 `local_province`/`local_city`/`local_reviewer` 绑定历史非标准省 `本地演示省`，非业务缺陷；真实 31 省账号锁省正常。

## 6. 证据路径清单
- 预检门禁报告：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-upgrade/preflight-855b80d-1798776726318/report.md`
- 阶段 1 Chrome 摘要与探针：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-upgrade/qa-artifacts/worker1-chrome-summary.md`、`chrome/probe-results.json`
- 2×2 审图拼图：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-cockpit-upgrade/qa-artifacts/collage-1-cockpits.png`、`collage-2-scope-and-height.png`
- Chrome 证据目录：`run-JyBHjvu0`（LOCAL_ACTOR 15/15）、`run-4kEfPlfC`（SESSION 3/3）、`run-CPHChwRu`（真实 SESSION 探针）
- Firefox 证据目录：`run-IdtBeaz8`（LOCAL_ACTOR 15/15）、`run-mvXmzhnY`（SESSION 3/3）、`qa-artifacts/firefox/`（`ff-01`~`ff-03`）
