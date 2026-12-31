import type { LedgerRules } from '../../shared/ui/ledgerState';

const sortRules: LedgerRules = {
  sortField: 'text',
  sortDirection: ['asc', 'desc', 'ASC', 'DESC'],
};

export const capabilityRules: Record<string, LedgerRules> = {
  'gewu-devices': {
    ...sortRules,
    from: 'month',
    to: 'month',
    provinceId: 'id',
    project: 'text',
    customer: 'text',
  },
  wangwu: { ...sortRules, reviewer: 'text', place: 'text', progress: 'text' },
  'agents-live': { ...sortRules, reviewer: 'text', provinceId: 'id' },
  'agents-development': { ...sortRules, reviewer: 'text', provinceId: 'id' },
  'agent-reviews': {
    ...sortRules,
    search: 'text',
    provinceId: 'id',
    view: ['REVIEWED', 'DRAFT', 'PENDING_REVIEW'],
  },
};
