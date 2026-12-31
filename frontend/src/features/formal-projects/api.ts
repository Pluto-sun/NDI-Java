import { exportQuery, type ExportFormat } from '../../shared/api/exportQuery';
import { query } from './deletion';
import { requestAt, requestBlobAt, jsonBody, type Page } from '../../shared/api/http';
import type {
  FormalDeletionPreview,
  FormalProjectItem,
  FormalProjectFilter,
  FormalProjectNationalKpi,
  RefType,
  ProductAmounts,
  FormalProjectDetail,
} from './types';

const root = '/api/v1/formal-projects';
export interface FormalReference {
  provinces: { id: string; name: string }[];
  cities: { id: string; provinceId: string; name: string }[];
  industries: Record<string, string>;
}
interface Write {
  refType: RefType;
  bizNoFallback?: boolean;
  refNo: string;
  sourceOrg: string;
  sourceProvince: string;
  provinceId: string;
  cityId?: string;
  unifiedName: string;
  confirmName: boolean;
  contractAmount: number;
  products: ProductAmounts;
  industryCode?: string;
  signDate?: string;
  contractName?: string;
  customerName?: string;
  owner?: string;
  scenario?: string;
  signEntity?: string;
}
export interface ImportRow {
  rowNo: number;
  incoming?: Omit<Write, 'products'> & { products: ProductAmounts<number> };
  existing?: FormalProjectItem;
  errors: string[];
}
export interface Preview {
  id: string;
  version: number;
  rows: ImportRow[];
}
export interface Choice {
  rowNo: number;
  action: 'OVERWRITE' | 'SKIP';
}
export interface Result {
  affected: number;
  skipped: number;
  status: 'APPLIED' | 'PENDING' | 'SKIPPED';
  projectId?: string;
  approvalId?: string;
}
export const formalApi = {
  template: () => requestBlobAt(root, '/imports/template'),
  preview(file: File, signal?: AbortSignal) {
    const body = new FormData();
    body.append('file', file);
    return requestAt<Preview>(root, '/imports/preview', { method: 'POST', body, signal });
  },
  confirm: ({ id, version }: Preview, decisions: Choice[]) =>
    requestAt<Result>(root, '/imports/' + encodeURIComponent(id) + '/confirm', {
      method: 'POST',
      ...jsonBody({ version, decisions }),
    }),
  previewFormalProjectDeletion: (params: string) =>
    requestAt<FormalDeletionPreview>(root, '/delete-preview?' + params, { method: 'POST' }),
  deleteFilteredFormalProjects: (params: string, token: string, confirmation: string) =>
    requestAt<{ deleted: number }>(root, '/delete-filtered?' + params, {
      method: 'POST',
      ...jsonBody({ token, confirmation }),
    }),
  batchSoftDelete: (selection: Pick<FormalProjectItem, 'id' | 'version'>[]) =>
    requestAt<Result>(root, '/batch-delete', {
      method: 'POST',
      ...jsonBody(selection.map(({ id, version }) => ({ id, version }))),
    }),
  reference: () => requestAt<FormalReference>(root, '/reference'),
  getNationalKpis: () => requestAt<FormalProjectNationalKpi>(root, '/national-kpis'),
  list(filter: FormalProjectFilter, page: number, size: number) {
    const params = query(filter);
    params.set('page', String(page));
    params.set('size', String(size));
    return requestAt<Page<FormalProjectItem>>(root, '?' + params);
  },
  export: (
    filter: FormalProjectFilter,
    selectedFields: string[] = [],
    format: ExportFormat = 'xlsx',
  ) => requestBlobAt(root, '/export?' + exportQuery(query(filter), selectedFields, format)),
  detail: (id: string) => requestAt<FormalProjectDetail>(root, '/' + encodeURIComponent(id)),
  findConflict: async (refType: RefType, refNo: string) =>
    (
      await requestAt<{ existing?: FormalProjectItem }>(root, '/check-conflict', {
        method: 'POST',
        ...jsonBody({ refType, refNo }),
      })
    ).existing,
  save: (data: Write, action: 'CREATE' | 'OVERWRITE' | 'SKIP', existing?: FormalProjectItem) =>
    requestAt<Result>(root, '', {
      method: 'POST',
      ...jsonBody({
        ...data,
        action,
        existing: existing ? { id: existing.id, version: existing.version } : undefined,
      }),
    }),
  edit: (id: string, version: number, data: Write) =>
    requestAt<Result>(root, '/' + encodeURIComponent(id), {
      method: 'PUT',
      ...jsonBody({ ...data, version }),
    }),
  lockUnifiedName: (id: string, version: number, unifiedName: string) =>
    requestAt<Result>(root, '/' + encodeURIComponent(id) + '/unified-name', {
      method: 'PATCH',
      ...jsonBody({ version, unifiedName }),
    }),
};
