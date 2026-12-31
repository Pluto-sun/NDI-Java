import type { MonthlyWorkbench, ProjectSummary } from '../types';

export type {
  ApprovalNotification,
  ApprovalSummary,
  ApprovalTask,
  AttributionRegion,
  AttributionWorkbench,
  CategoryAmount,
  CityOption,
  CodeLabel,
  CurrentProjectUser,
  DocumentPurpose,
  IdentityUserView,
  InitiatorLevel,
  MonthlyWorkbench,
  NotificationCounts,
  ProjectChangeField,
  ProjectDocument,
  ProjectMapView,
  ProjectResponsiblePerson,
  ProjectSummary,
  ProjectUser,
  ProvinceOption,
  ReferenceData,
  StageTrendPoint,
  UploadIntent,
  WorkbenchBreakdown,
  WorkbenchOverview,
} from '../types';

export interface ProjectOperationAudit {
  id: string;
  eventType: string;
  summary: string;
  operatorName: string;
  occurredAt: string;
}

export interface CreateProjectInput {
  collaborationProvinceId?: string | null;
  importanceCode?: string;
  initialProgressOwnerName?: string;
  provinceId: string;
  cityId: string | null;
  projectName: string;
  customerName: string;
  industryCode: string;
  industryProduct?: string;
  customerNeed: string;
  constructionContentRaw: string;
  productPromotionContent: string;
  remark: string;
  totalAmount: string;
  responsiblePersonNames: string[];
  provinceLeaderUserId?: string;
  cityAccountManagerName?: string;
  categoryAmounts: { categoryCode: string; expectedAmount: string }[];
  initialProgress: string;
  nextAction: string;
  draftId?: string;
  confirmNew?: boolean;
  duplicateReason?: string;
  signingSubjectCode: 'PROVINCE_SIGN' | 'DS_SIGN';
  productSupportExpertNames?: string[];
  plannedBidMonth: string | null;
  applicationScenarioCodes: string[];
}

export interface ProjectDuplicateCheck {
  status: 'NONE' | 'STRONG_DUPLICATE' | 'DUPLICATE_CANDIDATE';
  candidates: { projectId: string; projectCode: string; projectName: string; similarity: number }[];
}

export interface ProjectDraftData {
  collaborationProvinceId?: string;
  responsiblePersonNames?: string[];
  cityId: string | null;
  leaderId: string;
  projectName: string;
  customerName: string;
  industryCode: string;
  industryProduct?: string;
  customerNeed: string;
  constructionContentRaw?: string;
  productPromotionContent?: string;
  remark?: string;
  totalAmount: string;
  cityAccountManagerName: string;
  initialProgress: string;
  nextAction: string;
  categories: Record<string, string>;
  confirmNew: boolean;
  duplicateReason: string;
  signingSubjectCode: 'PROVINCE_SIGN' | 'DS_SIGN';
  productSupportExpertNames?: string[];
  plannedBidMonth?: string;
  applicationScenarioCodes?: string[];
}

export interface ProjectDraft {
  id: string;
  title: string;
  data: ProjectDraftData;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends Omit<ProjectSummary, 'version'> {
  canCollaborate: boolean;
  canEditProfile: boolean;
  collaborationProvinceId: string | null;
  collaborationProvinceName: string | null;
  supportIndustryExpert: string | null;
  customerNeed: string;
  constructionContentRaw: string;
  productPromotionContent: string | null;
  remark: string | null;
  contractNo: string | null;
  signedAmount: number | null;
  cityAccountManagerName: string;
  productSupportExpertNames: string[];
  plannedBidMonth: string | null;
  applicationScenarioCodes: string[];
  versionNo: number;
  updatedAt: string;
}

export interface ProjectProgress {
  id: string;
  progressContent: string;
  nextAction: string;
  occurredAt: string;
  correctsProgressId: string | null;
  progressDate: string | null;
  ownerName: string | null;
  dueDate: string | null;
}

export interface ProjectMilestone {
  id: string;
  stageCode: string;
  sourceType: string;
  occurredAt: string;
  descriptionText: string;
}

export interface ProjectRecentActivity {
  projectId: string;
  projectCode: string;
  projectName: string;
  province: string;
  city: string;
  summary: string;
  operatorName: string;
  occurredAt: string;
}

export interface ExportTask {
  format: import('../api/exportQuery').ExportFormat;
  fields: string[];
  id: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  rowCount: number | null;
  requestedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  errorMessage: string | null;
}

export interface ExportFieldOption {
  code: string;
  label: string;
  defaultSelected: boolean;
}

export interface TrendPoint {
  month: string;
  projectCount: number;
  totalExpectedAmount: number;
}

export interface ProjectChange {
  id: string;
  eventType: string;
  aggregateVersion: number;
  payload: string;
  actorId: string;
  occurredAt: string;
}

export interface MonthlyRevision {
  month: string;
  projectId: string;
  revisionNo: number;
  sourceKind: string;
  sourceId: string;
  reason: string;
  beforeStageCode: string | null;
  afterStageCode: string | null;
  beforeIndustryCode: string | null;
  afterIndustryCode: string | null;
  beforeTotalAmount: number | null;
  afterTotalAmount: number | null;
  revisedAt: string;
  beforeCategories: MonthlyWorkbench['categoryTotals'] | null;
  afterCategories: MonthlyWorkbench['categoryTotals'] | null;
}

export type {
  ImportBatch,
  ImportConfiguration,
  ImportNameReview,
  ImportTask,
  ImportWorkbookInspection,
} from '../imports/types';
