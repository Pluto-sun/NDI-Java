# 测试验收报告（05-qa-report）

- **测试轮次** 第 1 轮，冻结提交 `f07d116a122491c1ebf3103cb114a88042a063a0`，起始工作区干净。
- **验收结论** **【验收通过】** 指定范围内 AC-01～06 通过，高危初筛仍需人工复核。
- **高危初筛回执** `bash scripts/check-high-risk.sh`
```text
HIGH_RISK=YES | 命中: AUTH/SEC:docs/spec/features/2026-12-formal-delete-filtered/01-prd.md, AUTH/SEC:docs/spec/features/2026-12-formal-delete-filtered/02-openapi.yaml, AUTH/SEC:docs/spec/features/2026-12-formal-delete-filtered/04-dev-tasks.md, AUTH/SEC:frontend/e2e/session/session.spec.ts, AUTH/SEC:frontend/src/features/formal-projects/DeleteFilteredProjects.tsx
```
- **本地证据目录（不入 Git）** `/home/alex/work/Projects/NDI-Java/.orca-artifacts/2026-12-formal-delete-filtered/qa-artifacts/round1-f07d116/`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | FormalProjectIT 79 项含 DeletionPreview 16 项，见 junit.txt。无迁移变更。 |
| 端到端 E2E（PC） | PASS | Chromium desktop 1440×850，LOCAL_ACTOR 10/10，SESSION 1/1，两个 Doctor 均通过且 SHA 和 JAR 哈希一致。 |
| 视觉还原度 | N/A | 已确认跳过 UI 设计。layout.jpg 为跨页过程拼图，弹窗帧处于动画中，交互可达性由浏览器断言验证。 |
| 离线交付合规 | PASS | 前端增量与构建入口未检出新增公网引用，11 份 trace 未见外连。见 cdn-added.txt、cdn-index.txt、audit.txt。未执行发版验证。 |

### AC 矩阵
| AC | 结果 | 实测依据 |
| --- | --- | --- |
| AC-01 | PASS | SESSION 管理员可见，集团账号隐藏且两接口 403。IT 分别撤销查看、删除权，两接口均拒绝，前端纯测覆盖角色与双权。 |
| AC-02 | PASS | 空筛选及未应用草稿禁用，提示正确，零命中只关闭。两接口空条件 400，纯测覆盖空产品及 false。 |
| AC-03 | PASS | IT 十项组合对照列表，重叠限制分别计数且无票。UI 命中 3 条含在途 2 条，整批禁用。计收完成单独阻断有纯测及锁等待 IT，未单跑浏览器正数展示。 |
| AC-04 | PASS | 第二页勾选 1 条并改草稿，仍按已应用条件命中 21 条，错口令禁用，正确后全删。回首页清选、列表及 API 归零，全国汇总刷新。原勾选批删独立通过。IT 核实 deleted_at、未命中保留、关联及逐条和批次审计。 |
| AC-05 | PASS | 可控时钟覆盖 299/300 秒，未实等 5 分钟。IT 换人、改条件、重放返回 409，并发单胜。实际行锁等待后增、移出、改版、计收完成、送审均 409，撤权 403，未删。后项及审计失败均回滚。UI 冲突留窗，重检 2→4 并清口令。 |
| AC-06 | PASS | 表内横滚、主内容纵滚、翻页、工具栏与弹窗按钮完整入视可点击。门禁单测 138、IT 79、前端纯测 62 全过，格式及构建通过。 |

### 执行与证据
- `bash scripts/verify-gate.sh formal --list` 后执行 `bash scripts/verify-gate.sh formal`，见 plan、gate.log。门禁自动纳入 shared，IT 仅 FormalProjectIT。
- `NDI_E2E_AUTH_MODE=LOCAL_ACTOR .agents/skills/verify-ndi-java/helpers/run.sh formal.spec.ts --project=desktop`
- `NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh session.spec.ts --grep '正式项目筛选删除管理员空筛选与零命中，集团账号无权调用' --project=desktop`
- 两模式目录各保留 run.log、logs、exit-code.txt、results 下截图和 trace.zip。audit.txt 中 401、403、404、409 对应匿名探测、拒权、删除后查单及冲突。控制台仅见预期 401/409 资源错误，无页面异常或 5xx。部分请求无响应状态（-1），未计为成功。
- before、cleanup 和 vol.before/after 记录隔离检查。五端口释放、锁及验收容器清除、卷清单无变化。仅指定 Chromium，未测其他浏览器及生产部署。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- P0、P1、P2、P3 均为 0，无需分派或复现的缺陷。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- 首轮，无历史缺陷。
