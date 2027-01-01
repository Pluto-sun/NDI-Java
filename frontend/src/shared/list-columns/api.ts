import { isLiveField } from '../liveAgentFields';
import { jsonBody, requestAt } from '../api/http';

export type ListId =
  | 'FORMAL_PROJECTS'
  | 'PROJECTS'
  | 'REVENUE'
  | 'PRODUCTION'
  | 'BENCHMARKS'
  | 'GEWU_DEVICE'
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

function currentColumns<T extends Fixed>(id: ListId, columns: T) {
  if (id !== 'AGENTS_LIVE') return columns;
  return {
    ...columns,
    fixedFields: columns.fixedFields.filter(isLiveField),
    defaultOrder: columns.defaultOrder?.filter(isLiveField),
    hiddenFields: columns.hiddenFields?.filter(isLiveField),
    sortableFields: columns.sortableFields?.filter(isLiveField),
    defaultHiddenFields: columns.defaultHiddenFields?.filter(isLiveField),
    lockedFields: columns.lockedFields?.filter(isLiveField),
  };
}
export const listColumnsApi = {
  read: (list: ListId, signal: AbortSignal) =>
    requestAt<Fixed>('/api/v1/list-columns', '/' + list, { signal }).then((columns) =>
      currentColumns(list, columns),
    ),
  manage: () =>
    requestAt<Catalog>('/api/v1/admin/list-columns', '').then((catalog) => ({
      ...catalog,
      lists: catalog.lists.map((list) =>
        list.id === 'AGENTS_LIVE'
          ? {
              ...currentColumns(list.id, list),
              fields: list.fields.filter((f) => isLiveField(f.id) && isLiveField(f.label)),
              sortCandidates: list.sortCandidates?.filter(isLiveField),
            }
          : list,
      ),
    })),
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
