# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2027-01-screenshot-upload/`
- **最高层测试接缝（理想 1 个）**：`deleteLiveAgentTokenScreenshot（单测接缝 IntelligenceService.deleteScreenshot）`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-03～05 / deleteLiveAgentTokenScreenshot | intelligence_capability、intelligence_token、document_object、system_audit_event | 编辑范围、锁内校验、重复冲突、共享引用与提交后清理 | [v] |
| `SLICE-02` | 无 | AC-01～03 | shared/ui、FeedbackBox、CapabilityAttachments、ScreenshotUpload | 三种输入、焦点隔离、整批校验、撤销与失败保留 | [ ] |
| `SLICE-03` | 01、02 | AC-03～05 / deleteLiveAgentTokenScreenshot | TokenPanel | 只读隐藏、二次确认、防重、冲突刷新与回读 | [ ] |

## 4. 增量设计与入口清点
- 复用可空 screenshot_id，无 DDL。与替换同序锁定智能体、月度记录，条件解绑，仍有引用时保留文档。复用业务范围校验和提交后对象清理。
- AppHeader → FeedbackBox（含 /admin/feedback 顶栏，管理列表仅查看图片）使用 rules.ts，PNG/JPEG/WebP，每张 5 MiB，合计 5 张。
- DeviceFiles → CapabilityAttachments 仅 PHOTO，PNG/JPEG，每张 10 MiB，可多张，未设总张数。MATERIAL、ReviewDetail、ProjectDocuments 为普通附件。
- TokenPanel 新增/编辑与单独上传/替换两处 ScreenshotUpload，PNG/JPEG，服务端每张 20 MiB，每月一张。使用列表 screenshotId 作为确认时预期 ID，成功刷新用量及父项版本，409 单独调用 result.refresh() 并提示，勿调用带成功提示的 refresh()。
