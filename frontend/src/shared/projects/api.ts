import { jsonBody, request, requestBlob, requestAt, requestBlobAt, type Page } from '../api/http';
import { importTaskBody } from '../imports/limits';
import type {
  ApprovalNotification,
  ApprovalSummary,
  ApprovalTask,
  AttributionWorkbench,
  CreateProjectInput,
  CurrentProjectUser,
  DocumentPurpose,
  ExportTask,
  ImportBatch,
  ImportConfiguration,
  ImportTask,
  InitiatorLevel,
  MonthlyRevision,
  MonthlyWorkbench,
  ProjectChange,
  ProjectChangeField,
  ProjectDetail,
  ProjectDocument,
  ProjectDraft,
  ProjectDraftData,
  ProjectDuplicateCheck,
  ProjectMapView,
  ProjectMilestone,
  ProjectOperationAudit,
  ProjectProgress,
  ProjectRecentActivity,
  ProjectResponsiblePerson,
  ProjectSummary,
  ProjectUser,
  ReferenceData,
  StageTrendPoint,
  TrendPoint,
  UploadIntent,
  WorkbenchBreakdown,
  WorkbenchOverview,
} from './types';

export interface ProjectQuery {
  page: number;
  sortField?: string;
  sortDirection?: string;
  projectName?: string;
  stage?: string;
  stages?: string[];
  projectCode?: string;
  industryCode?: string;
  industryCodes?: string[];
  industryProduct?: string;
  stageMode?: string;
  coCreationBenchmark?: string;
  provinceId?: string;
  cityId?: string;
  productCodes?: string[];
  provinceIds?: string[];
  cityIds?: string[];
  includeTerminated?: boolean;
  signingSubjectCode?: string;
  signingSubjectCodes?: string[];
  provinceLeaderName?: string;
  cityAccountManagerName?: string;
  productSupportExpertName?: string;
  responsiblePersonName?: string;
  keyword?: string;
  opportunityDateStart?: string;
  opportunityDateEnd?: string;
}

/** 列表与导出使用相同的规范化条件，空枚举、空 UUID 不发送；布尔值 false 必须保留。 */
function projectFilterValues(
  filter: Omit<ProjectQuery, 'page'>,
): Record<string, string | boolean | string[]> {
  const values: Record<string, string | boolean | string[]> = {};
  for (const [key, value] of Object.entries(filter)) {
    if (Array.isArray(value) && value.length) values[key] = value;
    else if (typeof value === 'boolean') values[key] = value;
    else if (typeof value === 'string' && value.trim()) values[key] = value.trim();
  }
  return values;
}

export function projectFilterKey(key: string) {
  const aliases: Record<string, string> = {
    stages: 'stage',
    industryCodes: 'industryCode',
    signingSubjectCodes: 'signingSubjectCode',
  };
  return aliases[key] ?? key;
}

const opportunityRoot = '/api/v1/opportunities';
export const projectsApi = {
  operationAudit: (id: string, page: number) =>
    request<Page<ProjectOperationAudit>>(`/${id}/operation-audit?page=${page}&size=20`),
  localActors: () => request<ProjectUser[]>('/dev/actors'),
  me: (signal?: AbortSignal) => request<CurrentProjectUser>('/me', { signal }),
  importReference: (signal?: AbortSignal) =>
    request<ReferenceData>('/reference-data?purpose=import', { signal }),
  referenceData: (signal?: AbortSignal) => request<ReferenceData>('/reference-data', { signal }),
  cockpitReferenceData: (signal?: AbortSignal) =>
    request<ReferenceData>('/workbench/reference-data', { signal }),
  adminReferenceData: (signal?: AbortSignal) =>
    request<ReferenceData>('/admin/reference-data', { signal }),
  provinceLeaders: (provinceId: string) =>
    request<ProjectUser[]>(`/province-leaders?provinceId=${encodeURIComponent(provinceId)}`),
  stageApprovers: (provinceId: string, cityId: string | null) =>
    request<ProjectUser[]>(
      `/stage-approvers?${new URLSearchParams({ provinceId, ...(cityId ? { cityId } : {}) })}`,
    ),
  majorChangeApprovers: (
    provinceId: string,
    initiatorLevel: InitiatorLevel,
    cityId: string | null,
  ) =>
    request<ProjectUser[]>(
      `/major-change-approvers?${new URLSearchParams({
        provinceId,
        initiatorLevel,
        ...(cityId ? { cityId } : {}),
      })}`,
    ),
  list: ({ page, ...filter }: ProjectQuery, size = 20) => {
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    for (const [key, value] of Object.entries(projectFilterValues(filter))) {
      if (Array.isArray(value)) value.forEach((id) => query.append(projectFilterKey(key), id));
      else query.set(key, String(value));
    }
    return requestAt<Page<ProjectSummary>>(opportunityRoot, `?${query}`);
  },
  detail: (id: string) => requestAt<ProjectDetail>(opportunityRoot, `/${id}`),
  configurePeople: (id: string, expectedVersion: number, people: ProjectResponsiblePerson[]) =>
    request<ProjectDetail>(`/${id}/people`, {
      method: 'PUT',
      ...jsonBody({
        expectedVersion,
        people: people.map(({ id, name, responsibility, userId }) => ({
          id,
          name,
          responsibility,
          userId,
        })),
      }),
    }),
  peopleAccounts: (id: string, keyword: string, provinceOnly: boolean) =>
    request<ProjectUser[]>(
      `/${id}/people/accounts?${new URLSearchParams({ keyword, provinceOnly: String(provinceOnly) })}`,
    ),
  progresses: (id: string) => request<Page<ProjectProgress>>(`/${id}/progress?page=0&size=20`),
  milestones: (id: string) => request<Page<ProjectMilestone>>(`/${id}/milestones?page=0&size=20`),
  projectApprovals: (id: string, page: number) =>
    request<Page<ApprovalSummary>>(`/${id}/approvals?page=${page}&size=20`),
  projectChanges: (id: string, page: number) =>
    request<Page<ProjectChange>>(`/${id}/changes?page=${page}&size=20`),
  monthlyRevisions: (id: string, month: string) =>
    request<MonthlyRevision[]>(`/workbench/history/${id}/revisions?month=${month}`),
  create: (data: CreateProjectInput) =>
    requestAt<ProjectSummary>(opportunityRoot, '', { method: 'POST', ...jsonBody(data) }),
  duplicateCheck: (cityId: string, projectName: string) =>
    request<ProjectDuplicateCheck>(
      `/duplicate-check?cityId=${encodeURIComponent(cityId)}&projectName=${encodeURIComponent(projectName)}`,
    ),
  drafts: (page: number) => request<Page<ProjectDraft>>(`/drafts?page=${page}&size=20`),
  saveDraft: (data: ProjectDraftData, id?: string) =>
    request<ProjectDraft>(id ? `/drafts/${id}` : '/drafts', {
      method: id ? 'PUT' : 'POST',
      ...jsonBody({ title: data.projectName.trim() || '未命名项目草稿', data }),
    }),
  deleteDraft: (id: string) => request<null>(`/drafts/${id}`, { method: 'DELETE' }),
  appendProgress: (
    id: string,
    data: {
      progressContent: string;
      nextAction: string;
      correctsProgressId?: string;
      progressDate?: string;
      ownerName?: string;
      dueDate?: string;
    },
  ) =>
    request<ProjectProgress>(`/${id}/progress`, {
      method: 'POST',
      ...jsonBody(data),
    }),
  updateProfile: (
    id: string,
    data: {
      expectedVersion: number;
      customerName: string;
      industryCode: string;
      industryProduct?: string;
      customerNeed: string;
      constructionContentRaw: string;
      productPromotionContent: string;
      remark: string;
      provinceLeaderUserId?: string;
      cityAccountManagerName?: string;
      productSupportExpertNames?: string[];
      plannedBidMonth: string;
      applicationScenarioCodes: string[];
    },
  ) =>
    requestAt<ProjectDetail>(opportunityRoot, `/${id}/profile`, {
      method: 'PUT',
      ...jsonBody(data),
    }),
  overview: (signal?: AbortSignal) => request<WorkbenchOverview>('/workbench/overview', { signal }),
  attribution: (filter: {
    from: string;
    to: string;
    includeTerminated: boolean;
    stages: string[];
    provinceId: string;
    cityId: string | null;
  }) => {
    const query = new URLSearchParams({
      from: filter.from,
      to: filter.to,
      includeTerminated: String(filter.includeTerminated),
    });
    for (const stage of filter.stages) query.append('stage', stage);
    if (filter.provinceId) query.append('provinceIds', filter.provinceId);
    if (filter.cityId) query.append('cityIds', filter.cityId);
    return request<AttributionWorkbench>(`/workbench/attribution?${query}`);
  },
  recentActivities: (signal?: AbortSignal) =>
    request<ProjectRecentActivity[]>('/workbench/recent-activities', { signal }),
  map: (
    provinceId: string | null,
    includeTerminated: boolean,
    stages: string[] = [],
    month?: string,
    attribution?: { from: string; to: string },
    provinceOnly = false,
  ) => {
    const query = new URLSearchParams({
      includeTerminated: String(includeTerminated),
      provinceOnly: String(provinceOnly),
    });
    if (provinceId) query.set('provinceId', provinceId);
    for (const stage of stages) query.append('stage', stage);
    if (month) query.set('month', month);
    if (attribution) {
      query.set('from', attribution.from);
      query.set('to', attribution.to);
    }
    return request<ProjectMapView>(`/workbench/map?${query}`);
  },
  mapBoundary: (adcode: string) => requestBlob(`/workbench/map/boundaries/${adcode}`),
  breakdown: (signal?: AbortSignal) =>
    request<WorkbenchBreakdown>('/workbench/breakdown', { signal }),
  monthly: (month: string, includeTerminated: boolean) =>
    request<MonthlyWorkbench>(
      `/workbench/history?month=${month}&includeTerminated=${includeTerminated}`,
    ),
  trend: (from: string, to: string, includeTerminated: boolean) =>
    request<TrendPoint[]>(
      `/workbench/trend?from=${from}&to=${to}&includeTerminated=${includeTerminated}`,
    ),
  stageTrend: (from: string, to: string, includeTerminated: boolean, stages: string[]) => {
    const query = new URLSearchParams({ from, to, includeTerminated: String(includeTerminated) });
    stages.forEach((stage) => query.append('stage', stage));
    return request<StageTrendPoint[]>(`/workbench/stage-trend?${query}`);
  },
  importTask: () => request<ImportTask | null>('/imports/task'),
  uploadImportTask: (
    file: File,
    expectedVersion?: number,
    expectedTaskId?: string,
    signal?: AbortSignal,
  ) => {
    const body = new FormData();
    body.append('file', file);
    if (expectedVersion !== undefined) body.append('expectedVersion', String(expectedVersion));
    if (expectedTaskId) body.append('expectedTaskId', expectedTaskId);
    return request<ImportTask>('/imports/task', { method: 'POST', body, signal });
  },
  saveImportTask: (
    expectedTaskId: string,
    expectedVersion: number,
    step: number,
    configuration: ImportConfiguration,
    selectedRowNumbers: number[] | null,
    signal?: AbortSignal,
  ) =>
    request<ImportTask>('/imports/task', {
      method: 'PUT',
      ...importTaskBody(
        { expectedTaskId, expectedVersion, step, configuration, selectedRowNumbers },
        signal,
      ),
    }),
  discardImportTask: (expectedVersion: number, expectedTaskId: string) =>
    request<void>(
      `/imports/task?expectedVersion=${expectedVersion}&expectedTaskId=${expectedTaskId}`,
      { method: 'DELETE' },
    ),
  decideImportName: (
    id: string,
    rowNumber: number,
    expectedRevision: number,
    reason: string,
    fingerprint: string,
    signal?: AbortSignal,
  ) =>
    request<ImportBatch>(`/imports/${id}/rows/${rowNumber}/name-decision`, {
      method: 'PUT',
      signal,
      ...jsonBody({ expectedRevision, confirmed: true, reason, fingerprint }),
    }),
  importTemplate: () => requestBlobAt(opportunityRoot, '/imports/template'),
  originalFailedImportRows: (id: string) => requestBlob(`/imports/${id}/failed-rows/original`),
  failedImportRows: (id: string) => requestBlob(`/imports/${id}/failed-rows/export`),
  importBatch: (id: string) => request<ImportBatch>(`/imports/${id}`),
  reviseImportRow: (
    id: string,
    rowNumber: number,
    expectedRevision: number,
    changes: Record<string, string>,
    signal?: AbortSignal,
  ) =>
    request<ImportBatch>(`/imports/${id}/rows/${rowNumber}`, {
      method: 'PUT',
      signal,
      ...jsonBody({ expectedRevision, changes }),
    }),
  confirmImport: (id: string, selectedRowNumbers: number[], signal?: AbortSignal) =>
    request<ImportBatch>(`/imports/${id}/confirm`, {
      method: 'POST',
      signal,
      ...jsonBody({ selectedRowNumbers }),
    }),
  exportFields: () => request<import('./types').ExportFieldOption[]>('/exports/fields'),
  exportProjects: (
    filter: Omit<ProjectQuery, 'page'>,
    fields: string[],
    format: ExportTask['format'],
  ) =>
    requestAt<ExportTask>(opportunityRoot, '/exports', {
      method: 'POST',
      ...jsonBody({ ...projectFilterValues(filter), fields, format }),
    }),
  exportTask: (id: string) => request<ExportTask>(`/exports/${id}`),
  exportDownload: (id: string) => requestBlob(`/exports/${id}/download`),
  documents: (id: string) => request<ProjectDocument[]>(`/${id}/documents`),
  beginUpload: (
    id: string,
    data: {
      purpose: DocumentPurpose;
      originalName: string;
      mediaType: string;
      byteSize: number;
      sha256Hex: string;
    },
  ) => request<UploadIntent>(`/${id}/documents/uploads`, { method: 'POST', ...jsonBody(data) }),
  completeUpload: (id: string, documentId: string) =>
    request<ProjectDocument>(`/${id}/documents/${documentId}/complete`, { method: 'POST' }),
  downloadUrl: (id: string, documentId: string) =>
    request<{ downloadUrl: string; attachmentUrl: string }>(
      `/${id}/documents/${documentId}/download-url`,
    ),
  deleteDocument: (id: string, documentId: string) =>
    request<void>(`/${id}/documents/${documentId}`, { method: 'DELETE' }),
  submitStage: (
    id: string,
    data: {
      initiatorLevel: InitiatorLevel;
      targetStage: string;
      approverId: string;
      stageOccurredOn: string;
      evidenceDocumentId?: string;
      plannedBidMonth?: string;
      contractNo?: string;
      signedAmount?: string;
    },
  ) => request<ApprovalSummary>(`/${id}/stage-advancements`, { method: 'POST', ...jsonBody(data) }),
  submitMajorChange: (
    id: string,
    data: {
      changeType: string;
      initiatorLevel: InitiatorLevel;
      approverId: string;
      reason: string;
      projectName?: string;
      totalAmount?: string;
      targetStage?: string;
      items?: { fieldCode: ProjectChangeField; newValue: string }[];
    },
  ) => request<ApprovalSummary>(`/${id}/major-changes`, { method: 'POST', ...jsonBody(data) }),
  approvalInbox: (page: number, size = 20) =>
    request<Page<ApprovalTask>>(`/approvals/inbox?page=${page}&size=${size}`),
  submittedApprovals: (page: number, size = 20) =>
    request<Page<ApprovalSummary>>(`/approvals/submitted?page=${page}&size=${size}`),
  notifications: (page: number, unreadOnly = false, size = 20) =>
    request<Page<ApprovalNotification>>(
      `/approval-notifications?page=${page}&size=${size}&unreadOnly=${unreadOnly}`,
    ),
  notificationCounts: (signal?: AbortSignal) =>
    request<import('./types').NotificationCounts>('/notification-counts', {
      signal,
      cache: 'no-store',
    }),
  markNotificationRead: (id: string) =>
    request<ApprovalNotification>(`/approval-notifications/${id}/read`, { method: 'POST' }),
  approval: (id: string) => request<ApprovalSummary>(`/approvals/${id}`),
  approvalRecords: (page: number, status: ApprovalSummary['status'] | '', size = 20) => {
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    if (status) query.set('status', status);
    return request<Page<ApprovalSummary>>(`/approvals/records?${query}`);
  },
  decide: (id: string, approved: boolean, opinion: string) =>
    request<ApprovalSummary>(`/approvals/${id}/decision`, {
      method: 'POST',
      ...jsonBody({ approved, opinion }),
    }),
  withdraw: (id: string) =>
    request<{ id: string; status: 'WITHDRAWN'; decidedAt: string }>(`/approvals/${id}/withdraw`, {
      method: 'POST',
    }),
};
