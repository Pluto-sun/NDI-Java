# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（冻结 SHA 差量复验 + Chrome/Firefox 双浏览器实跑）
- **验收结论**：**【验收通过】**（P0/P1/P2 缺陷清零）
- **冻结分支 / SHA**：`feat/2027-01-screenshot-upload` @ `72f2f61d256a4e3a70be647b56ec29eb082de375`
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：`HIGH_RISK=NONE`
- **本地证据目录（不入 Git）**：
  - QA 冻结 SHA 双浏览器 E2E：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-yZDXcJGM`
  - Dev 门禁与审计实证：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2027-01-screenshot-upload/preflight-cc1a54e-task_1c3a8153a503`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | Dev 门禁（`admin,capability,shared`）：Java 单测 47 类/283 PASS、IT 6 类/139 PASS、前端单测 35 文件/92 PASS、format+build PASS；`retry1.tsv` 含 1 条真实 `SCREENSHOT_DELETED` 审计行；`cc1a54e..72f2f61d` 仅改 E2E 辅助文件 `imageInput.ts` |
| 端到端 E2E（PC Chrome + Firefox） | PASS | `run-yZDXcJGM`：`NDI_E2E_BROWSER_MATRIX=1 ... --project=chrome --project=firefox` 6/6 PASS（47.5s，Doctor PASS，`jarSha256=8a46ff04...`）；后端日志零 ERROR/5xx，trace 零未捕获 JS 异常 |
| 视觉还原度（1120 / 1440 宽度） | PASS | 抽检双浏览器 `token-1120.png` / `token-1440.png`：详情抽屉与月度 Token 表格「查看/下载/替换/删除截图」2×2 布局齐整，无挤压错位或溢出 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 离线合规复核通过，无公网 CDN 资源或硬编码调试地址 |

## 2. AC-01 ~ AC-05 验收通过矩阵
| AC 编号 | 验收结果 | 覆盖说明与实证 |
| :--- | :---: | :--- |
| `AC-01` | PASS | Chrome + Firefox 实跑通过：意见收集箱、设备附件多图、月度 Token 截图三入口均验证选择/粘贴/拖放预览、保存及重开可见（`run-yZDXcJGM` 6/6 PASS） |
| `AC-02` | PASS | 文本框粘贴隔离、非图片/超数量/只读与异常原位提示经前端单测（92 PASS）与三入口 E2E 负向断言（含 400/403 拦截）验证通过 |
| `AC-03` | PASS | 待传移除、替换取消/失败保留原图，Token 截图取消删除无写请求、二次确认删除后重开目标图消失且月份与用量数值不变 |
| `AC-04` | PASS | 非上传人编辑权限删图、只读隐藏入口且服务端 403、跨组织/伪造 ID 拒绝、并发替换 409 冲突保护经单测与 E2E 实跑验证 |
| `AC-05` | PASS | 删图写入 `SCREENSHOT_DELETED` 审计（`retry1.tsv` 实证，不含图内容与签名链接），409 冲突刷新状态，解绑后下载返回 404 |

## 3. 真机按键 vs 模拟粘贴区分
- **真机按键粘贴**：仅在 macOS Chrome 的月度 Token 弹窗用例中通过 `pasteWithShortcut` 写入系统剪贴板并触发真实快捷键 `ControlOrMeta+v` 完成实测。
- **模拟粘贴**：意见收集箱、设备照片附件以及 Firefox 浏览器上的粘贴步骤均通过合成 `DataTransfer` / `paste` 事件模拟完成，未走真机按键粘贴。

## 4. 已知覆盖缺口（风险可控，不阻断合入）
1. 另一平台（Windows/Linux）`Ctrl+V` 快捷键未在本机（macOS）实测。
2. 意见反馈、设备照片附件及 Firefox 浏览器均走模拟 `paste` 事件，未覆盖真机按键粘贴。
3. 同页双上传区并发聚焦隔离仅由前端单测覆盖，未在 E2E 中构造同页双区并发实测。
4. 设备附件与 Token 截图的超大文件及非法类型拦截以客户端单测与接口 400 校验为主，未在 E2E 逐项走 UI 阻断断言。
5. `CapabilityIT` 未新增 MySQL 真实删图专测（由单测 + E2E 真实 MySQL/MinIO 链路及 `SCREENSHOT_DELETED` 审计实证覆盖）；`SESSION` 模式下带 CSRF 删除截图未增专测。

## 5. 分级缺陷清单（P0/P1 阻断合入）
- **P0**：无（0 条）
- **P1**：无（0 条）
- **P2**：无（0 条）

## 6. 本轮已关闭历史缺陷（每条 1 行）
- `72f2f61d` 修复 `frontend/e2e/support/imageInput.ts` 粘贴辅助逻辑，本轮在冻结 SHA 上双浏览器 6/6 一次通过，无残留缺陷。
