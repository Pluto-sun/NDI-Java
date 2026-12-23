export interface SourcePermissions {
  canEdit: boolean;
  approvalRequired: boolean;
  approvers: { id: string; displayName: string }[];
}

import { jsonBody, requestAt, type Page } from '../api/http';
import { tabularImportApi } from '../imports/tabularImportApi';
import { filterValues, replaceFilter } from '../ui/ledgerFilters';
export interface Recognition {
  amount: string | number;
  reportedProjectName: string;
  projectStatus: string;
  integratedProvinceId: string | null;
  integratedOrganization?: string | null;
}
export interface Entry {
  id: string;
  version: number;
  month: string;
  feeMonth: string;
  provinceId: string | null;
  specificOrganization: boolean;
  contractNo: string;
  clauseNo: string;
  clauseAmount: string | number;
  sourceAmount: string | number;
  source: Record<string, string>;
  recognition: Recognition | null;
  state: string;
  pendingRequestId: string | null;
  canRecognize: boolean;
  recognizedAt: string | null;
}
export interface Reference {
  integratedOrganizations: string[];
  fixedOrganizations: Record<string, string>;
  provinces: { id: string; name: string }[];
  cities: { id: string; provinceId: string; name: string; legacyMunicipalityCity?: boolean }[];
  fields: string[];
  required: string[];
  canCreate: boolean;
  directRecognition: boolean;
  filterProvinces?: { id: string; name: string }[];
  specialSources?: boolean;
}
export interface Approval {
  requestType?: string;
  beforeSource?: Record<string, string>;
  proposedSource?: Record<string, string>;
  id: string;
  entryId: string;
  initiatorId: string;
  approverId: string;
  baseVersion: number;
  version: number;
  status: string;
  proposed: Recognition;
  opinion: string | null;
  createdAt: string;
  decidedAt: string | null;
  initiatorName: string;
  approverName: string;
}
export interface History {
  id: string;
  actorName: string;
  occurredAt: string;
  beforeValue: Recognition | null;
  afterValue: Recognition;
}
export interface Notice {
  id: string;
  entryId: string;
  message: string;
  createdAt: string;
  readAt: string | null;
}
export interface Listing extends Page<Entry> {
  summary: {
    total: number;
    unrecognized: number;
    recognized: number;
    pending: number;
    recognizedAmount: string | number;
  };
}
export interface OrganizationAssignment {
  key: string;
  name: string;
  provinceId: string | null;
}
const organizations = '/api/v1/revenue/organizations';
const root = '/api/v1/revenue/entries';
const request = <T>(path: string, init?: RequestInit) => requestAt<T>(root, path, init);
function listQuery(query: URLSearchParams) {
  const filters = new URLSearchParams(query);
  const months = [
    ...new Set([...filterValues(filters, 'month'), ...filterValues(filters, 'feeMonth')]),
  ];
  filters.delete('month');
  return replaceFilter(filters, 'feeMonth', months);
}
export interface DeletionPreview {
  token: string;
  total: number;
  digital: number;
  intelligent: number;
  network: number;
}
export const revenueApi = {
  organizations: () => requestAt<OrganizationAssignment[]>(organizations, ''),
  assignOrganization: (key: string, provinceId: string | null) =>
    requestAt<OrganizationAssignment>(organizations, `/${key}`, {
      method: 'PUT',
      ...jsonBody({ provinceId }),
    }),
  counts: (signal?: AbortSignal) =>
    request<{ unread: number; pending: number }>('/counts', { signal }),
  importReference: (signal?: AbortSignal) =>
    request<Reference>('/reference-data?purpose=import', { signal }),
  reference: () => request<Reference>('/reference-data'),
  list: (query: URLSearchParams) => request<Listing>(`?${listQuery(query)}`),
  previewDeletion: (query: URLSearchParams) =>
    request<DeletionPreview>(`/delete-preview?${listQuery(query)}`, { method: 'POST' }),
  deleteFiltered: (query: URLSearchParams, token: string, confirmation: string) =>
    request<{ deleted: number }>(`/delete-filtered?${listQuery(query)}`, {
      method: 'POST',
      ...jsonBody({ token, confirmation }),
    }),
  sourcePermissions: (id: string) => request<SourcePermissions>(`/${id}/source/permissions`),
  updateSource: (entry: Entry, source: Record<string, string>, approverId?: string) =>
    request<Entry>(`/${entry.id}/source`, {
      method: 'PUT',
      ...jsonBody({ version: entry.version, source, approverId }),
    }),
  detail: (id: string) => request<Entry>(`/${id}`),
  creationApprovers: () => request<{ id: string; displayName: string }[]>('/creation-approvers'),
  create: (source: Record<string, string>, recognition?: Recognition | null, approverId?: string) =>
    request<Entry>('', { method: 'POST', ...jsonBody({ source, recognition, approverId }) }),
  approvers: (id: string, version: number) =>
    request<{ id: string; displayName: string }[]>(
      `/${id}/recognition-approvers?version=${version}`,
    ),
  recognize: (entry: Entry, recognition: Recognition, approverId: string) =>
    request<Entry>(`/${entry.id}/recognition`, {
      method: 'POST',
      ...jsonBody({ version: entry.version, recognition, approverId }),
    }),
  requests: (id: string) => request<Approval[]>(`/${id}/requests`),
  history: (id: string) => request<History[]>(`/${id}/history`),
  requestPage: (view: string, page: number, size = 20) =>
    request<Page<Approval>>(`/requests?view=${view}&page=${page}&size=${size}`),
  pending: () => request<Approval[]>('/pending'),
  notices: () => request<Notice[]>('/notices'),
  read: (id: string) => request<void>(`/notices/${id}/read`, { method: 'POST' }),
  decide: (entry: Entry, approval: Approval, decision: string, opinion: string) =>
    request<Entry>(`/requests/${approval.id}/decision`, {
      method: 'POST',
      ...jsonBody({
        entryVersion: entry.version,
        requestVersion: approval.version,
        decision,
        opinion,
      }),
    }),
};
export const stateLabels: Record<string, string> = {
  UNRECOGNIZED: '未认定',
  PENDING: '待审核',
  RECOGNIZED: '已认定',
  CHANGE_PENDING: '修改待审核',
};
export const statusLabels: Record<string, string> = {
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  WITHDRAWN: '已撤销',
};
export { money } from './format';
export const revenueImportApi = tabularImportApi(root);
