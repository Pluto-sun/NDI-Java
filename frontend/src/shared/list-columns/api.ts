import { jsonBody, requestAt } from '../api/http';

export type ListId =
  | 'FORMAL_PROJECTS'
  | 'PROJECTS'
  | 'REVENUE'
  | 'PRODUCTION'
  | 'BENCHMARKS'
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
  /** 管理员全局隐藏列（硬约束，普通用户不可见且不可在列设置重新勾选） */
  hiddenFields?: string[];
  /** 目录层默认折叠列（首屏默认不展示，用户可在个人列设置自行勾选开启，默认保留导出可选） */
  defaultHiddenFields?: string[];
  /** 主键与操作列等系统必显锁定列，管理员与普通用户均不可隐藏 */
  lockedFields?: string[];
  version?: number;
};
export type Catalog = {
  maxFixed: number;
  lists: (Fixed & {
    id: ListId;
    title: string;
    fields: Field[];
    sortCandidates?: string[];
    unsortableReasons?: Record<string, string>;
  })[];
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
  resetDefault: (list: ListId, version?: number) =>
    requestAt<Fixed>('/api/v1/admin/list-columns', '/' + list + '/reset-default', {
      method: 'POST',
      ...jsonBody(version === undefined ? {} : { version }),
    }),
};
