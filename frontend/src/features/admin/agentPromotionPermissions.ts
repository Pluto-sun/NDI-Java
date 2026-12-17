import { PERMISSION_MODULE_GROUPS, togglePagePermission } from '../../shared/auth/permissions';

export const AGENT_PROMOTION_PERMISSION_KEYS = [
  'capability.agents_development:view',
  'capability.agents_development:edit',
  'capability.agents_live:view',
  'capability.agents_live:create',
] as const;

/** Add only the promotion prerequisites, using the matrix's existing view dependency rules. */
export function selectAgentPromotionPermissions(current: ReadonlySet<string>): Set<string> {
  let next = new Set(current);
  for (const group of PERMISSION_MODULE_GROUPS) {
    for (const item of group.items) {
      if (item.actions.edit === 'capability.agents_development:edit') {
        next = togglePagePermission(next, item, 'view', true);
        next = togglePagePermission(next, item, 'edit', true);
      }
      if (item.actions.create === 'capability.agents_live:create') {
        next = togglePagePermission(next, item, 'view', true);
        next = togglePagePermission(next, item, 'create', true);
      }
    }
  }
  return next;
}
