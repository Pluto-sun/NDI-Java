import type { LedgerRules } from '../../shared/ui/ledgerState';
export const capabilityRules: Record<string, LedgerRules> = {
  gewu: {
    provinceId: 'id',
    cityId: 'id',
    deploymentVersion: 'text',
    connected: ['是', '否'],
    search: 'text',
  },
  'gewu-devices': {
    from: 'month',
    to: 'month',
    provinceId: 'id',
    project: 'text',
    customer: 'text',
  },
  wangwu: { reviewer: 'text', place: 'text', progress: 'text' },
  'agents-live': { reviewer: 'text', provinceId: 'id' },
  'agents-development': { reviewer: 'text', provinceId: 'id' },
  'agent-reviews': {
    search: 'text',
    provinceId: 'id',
    view: ['REVIEWED', 'DRAFT', 'PENDING_REVIEW'],
  },
};
