# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-gewu-devices-standalone/`
- **最高层测试接缝（理想 1 个）**：`POST /api/v1/capability/gewu-devices/imports/{id}/confirm`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 | 无 | AC-02/03/04 · previewGewuDevices / confirmGewuDevices | capability_gewu_deployment、capability_gewu_device、GewuDevicesPage.tsx | 批内冲突、越权、补空、并发确认及回滚 | [~] |
| SLICE-02 | 01 | AC-05/06 · deleteGewuDevice / deleteBusinessRegisterRecords / deleteRegisterRecords | 同上、GewuDeviceDetailPage.tsx | 锁主项、最后一条删除释放名称、附件及导出回归 | [~] |
| SLICE-03 | 02 | AC-01/06 · downloadGewuDeviceTemplate | identity_role_permission_default/grant、src/app | 退役清单入口，保留明细、归档和驾驶舱 | [~] |

纯规则接缝为 DeviceProject 的同名一致性校验和补空。域内集成接缝为 CapabilityIT。

后端已实现，域内集成、前端接入和端到端验收待执行。
