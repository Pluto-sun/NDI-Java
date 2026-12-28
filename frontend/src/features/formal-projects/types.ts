export type RefType = 'CONTRACT';
export const revenueStatuses = [
  '未计收',
  '部分计收',
  '计收完成',
  '已计收（无签约额）',
  '计收异常',
] as const;
export type RevenueStatus = (typeof revenueStatuses)[number];
export const formalProductFilters = ['NET5G', 'GEWU', 'BIG_DATA', 'WANGWU'] as const;
export type FormalProductFilter = (typeof formalProductFilters)[number];
export const formalProductFilterOptions: { value: FormalProductFilter; label: string }[] = [
  { value: 'NET5G', label: '专网' },
  { value: 'GEWU', label: '格物' },
  { value: 'BIG_DATA', label: '大数据' },
  { value: 'WANGWU', label: '万悟' },
];
export type ProductAmounts<T = string> = Record<'net5g' | 'gewu' | 'bigData' | 'wangwu', T>;

export interface LinkedRevenueEntry {
  entryId: string;
  feeMonth: string;
  category: '网络化' | '数字化' | '智能化';
  productName: string | null;
  mappedPlatform: string;
  attributionProvinceName: string | null;
  recognizedAmountYuan: string;
  recognizedAt: string;
}
export interface FormalProjectDetail extends FormalProjectItem {
  linkedRevenueSummary: {
    effectiveEntryCount: number;
    hasNegativeOffset: boolean;
    distinctProvinces: string[];
    entries: LinkedRevenueEntry[];
  };
}

export interface FormalProjectItem {
  id: string;
  version: number;
  canEdit: boolean;
  canEditNumber: boolean;
  bizNoFallback: boolean;
  provinceId: string;
  cityId?: string | null;
  industryCode?: string;
  unifiedName: string;
  nameLocked: boolean;
  refType: RefType;
  refNo: string;
  sourceOrg: string;
  sourceProvince: string;
  province: string;
  city: string;
  customerName: string;
  owner: string;
  industry: string;
  scenario: string;
  signEntity: string;
  signDate: string;
  contractName: string;
  reportName: string;
  revenueName: string;
  opportunityName: string;
  opportunityId: string;
  contractAmount: number | null;
  products: ProductAmounts | null;
  revenueTotal: string;
  revenueProducts: ProductAmounts;
  pendingRevenue: number | null;
  completionRate: number | null;
  revenueYears: number[];
  autoCreated: boolean;
  manuallyEdited: boolean;
  attributionConflict: boolean;
  revenueEntryCount: number;
  revenueStatus: RevenueStatus;
  benchmark: boolean;
  pendingApproval: boolean;
  updatedAt?: string | null;
}

export interface FormalProjectNationalKpi {
  year: number;
  projectCount: number;
  contractTotal: number;
  fourProductTotal: number;
  productBreakdown: ProductAmounts<number>;
  revenueTotal: number;
  completionRate: number | null;
}

export interface FormalProjectFilter {
  keyword?: string;
  numberStatus?: 'CONTRACT' | 'BIZ_FALLBACK';
  revenueStatus?: RevenueStatus;
  products?: FormalProductFilter[];
  attributionConflict?: 'true' | 'false';
  signYear?: string;
  revenueYear?: string;
  province?: string;
  industry?: string;
  benchmark?: string;
  sortField?: string;
  sortDirection?: string;
}

export interface FormalDeletionPreview {
  total: number;
  completed: number;
  pending: number;
  token?: string;
  expiresAt?: string;
}
