import type { InitiatorLevel, ProvinceOption } from './common';

export interface CategoryAmount {
  categoryCode: string;
  expectedAmount: number;
}

export interface ProjectResponsiblePerson {
  id: string | null;
  name: string;
  responsibility: 'PROVINCE_LEADER' | 'CITY_MANAGER' | 'SUPPORT_EXPERT' | 'SOLUTION_SUPPORT' | null;
  userId: string | null;
  accountName: string | null;
  accountEnabled: boolean;
}

export interface ProjectSummary {
  version: number;
  responsiblePersons: ProjectResponsiblePerson[];
  provinceId: string;
  cityId: string | null;
  provinceLeaderUserId: string | null;
  provinceLeaderName: string | null;
  signingSubjectCode: 'PROVINCE_SIGN' | 'DS_SIGN';
  attributionMonth: string;
  importanceCode: string;
  id: string;
  projectCode: string;
  projectName: string;
  customerName: string;
  industryCode: string;
  industryProduct?: string | null;
  coCreationBenchmark?: boolean;
  totalAmount: number;
  currentStageCode: string;
  categoryAmounts: CategoryAmount[];
  createdAt: string;
  updatedAt?: string | null;
  cityAccountManagerName?: string | null;
  productSupportExpertNames?: string[];
  opportunityDate: string | null;
}

export interface WorkbenchOverview {
  projectCount: number;
  totalExpectedAmount: number;
  stages: { stageCode: string; projectCount: number; expectedAmount: number }[];
  approvals: { pendingCount: number; overdueCount: number };
}

export interface WorkbenchBreakdown {
  cities: {
    cityId: string | null;
    cityName: string;
    projectCount: number;
    expectedAmount: number;
  }[];
  industries: {
    industryCode: string;
    industryName: string;
    projectCount: number;
    expectedAmount: number;
  }[];
}

export interface MonthlyWorkbench {
  month: string;
  includeTerminated: boolean;
  projectCount: number;
  totalExpectedAmount: number;
  categoryTotals: {
    network: number;
    gewu: number;
    bigData: number;
    wangwu: number;
  };
  stages: WorkbenchOverview['stages'];
  cities: WorkbenchBreakdown['cities'];
  industries: WorkbenchBreakdown['industries'];
}

export interface ProjectMapView {
  attributionFrom: string | null;
  attributionTo: string | null;
  level: 'NATIONAL' | 'PROVINCE';
  mapAdcode: string | null;
  province: ProvinceOption | null;
  month: string | null;
  includeTerminated: boolean;
  stageCode: string | null;
  stageCodes: string[];
  regions: {
    id: string;
    name: string;
    adcode: string | null;
    projectCount: number;
    expectedAmount: number;
    categoryTotals: MonthlyWorkbench['categoryTotals'];
    authorized: boolean;
  }[];
}

export interface StageTrendPoint {
  month: string;
  stageCode: string;
  projectCount: number;
  totalExpectedAmount: number;
  categoryTotals: MonthlyWorkbench['categoryTotals'];
}

export interface AttributionRegion {
  id: string;
  name: string;
  projectCount: number;
  expectedAmount: number;
  categoryTotals: MonthlyWorkbench['categoryTotals'];
}

export interface AttributionWorkbench {
  from: string;
  to: string;
  includeTerminated: boolean;
  projectCount: number;
  totalExpectedAmount: number;
  categoryTotals: MonthlyWorkbench['categoryTotals'];
  trend: StageTrendPoint[];
  provinces: AttributionRegion[];
  cities: AttributionRegion[];
}

export type ProjectChangeField =
  | 'PROJECT_NAME'
  | 'TOTAL_AMOUNT'
  | 'NETWORK_AMOUNT'
  | 'GEWU_AMOUNT'
  | 'BIG_DATA_AMOUNT'
  | 'WANGWU_AMOUNT'
  | 'STAGE';

export interface ApprovalSummary {
  canReview: boolean;
  initiatorLevel: InitiatorLevel;
  id: string;
  projectId: string;
  requestType: 'STAGE_ADVANCEMENT' | 'MAJOR_CHANGE';
  changeType:
    'PROJECT_NAME' | 'TOTAL_AMOUNT' | 'STAGE_ROLLBACK' | 'TERMINATE' | 'FIELD_CHANGES' | null;
  fieldChanges: {
    fieldCode: ProjectChangeField;
    originalValue: string | null;
    proposedValue: string;
  }[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | 'CONFLICT';
  initiatorId: string;
  approverId: string;
  fromStageCode: string;
  targetStageCode: string | null;
  originalProjectName: string;
  originalTotalAmount: number;
  proposedProjectName: string | null;
  proposedTotalAmount: number | null;
  proposedContractNo: string | null;
  proposedSignedAmount: number | null;
  evidenceDocumentId: string | null;
  stageOccurredAt: string | null;
  proposedPlannedBidMonth: string | null;
  changeReason: string | null;
  reviewOpinion: string | null;
  submittedAt: string;
  dueAt: string;
}

export interface ApprovalTask {
  requestId: string;
  projectId: string;
  projectName: string;
  requestType: string;
  fromStageCode: string;
  targetStageCode: string | null;
  submittedAt: string;
  dueAt: string;
  overdue: boolean;
}

export interface ApprovalNotification {
  id: string;
  requestId: string;
  kind: string;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationCounts {
  count: number;
  approvalUnreadCount: number;
  inactivityPendingCount: number;
  inactivityUnreadCount: number;
  pendingApprovalCount: number;
}
