/**
 * 全站公共「列设置」组件单一真源收口入口（覆盖全站 11 张台账表）：
 * 统一提供「固定列」「个人列勾选 + 拖拽/上下调序」「恢复默认」「取消 / 应用」，
 * 并承接管理员全局隐藏硬约束 + 个人列偏好两层解耦规则。
 */
export { ColumnSettingsPopover } from '../list-columns/ColumnSettingsPopover';
export { useTableColumnPreferences } from '../list-columns/useTableColumnPreferences';
