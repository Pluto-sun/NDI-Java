import { jsonBody, requestAt } from '../api/http';

export type ListId =
  | 'REVENUE'
  | 'PROJECTS'
  | 'PRODUCTION'
  | 'GEWU_DEVICE'
  | 'GEWU'
  | 'WANGWU'
  | 'AGENTS_LIVE'
  | 'AGENTS_DEVELOPMENT'
  | 'AGENT_REVIEWS';

export type Field = { id: string; label: string };
export type Fixed = {
  fixedFields: string[];
  defaultOrder?: string[];
  sortableFields?: string[];
  version?: number;
};
type Catalog = {
  maxFixed: number;
  lists: (Fixed & { id: ListId; title: string; fields: Field[]; sortCandidates?: string[] })[];
};

export const listColumnsApi = {
  read: (list: ListId, signal: AbortSignal) =>
    requestAt<Fixed>('/api/v1/list-columns', '/' + list, { signal }),
  manage: () => requestAt<Catalog>('/api/v1/admin/list-columns', ''),
  save: (list: ListId, fixedFields: string[], settings?: Omit<Fixed, 'fixedFields'>) =>
    requestAt<Fixed>('/api/v1/admin/list-columns', '/' + list, {
      method: 'PUT',
      ...jsonBody({ fixedFields, ...settings }),
    }),
};
