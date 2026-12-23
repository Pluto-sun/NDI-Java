export type RefType = 'CONTRACT' | 'BIZ';
export type RevenueStatus = '未计收' | '计收中' | '已完成';

export interface ProductSignedAmounts {
  net5g: number;
  gewu: number;
  bigData: number;
  wangwu: number;
}

export interface FormalProjectItem {
  id: string;
  version: number;
  canEdit: boolean;
  provinceId: string;
  cityId?: string;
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
  contractAmount: number;
  products: ProductSignedAmounts;
  revenueTotal: number;
  revenueStatus: RevenueStatus;
  benchmark: boolean;
  pendingApproval: boolean;
}

export interface FormalProjectNationalKpi {
  year: number;
  projectCount: number;
  contractTotal: number;
  fourProductTotal: number;
  productBreakdown: ProductSignedAmounts;
  revenueTotal: number;
  completionRate: number | null;
}

export interface FormalProjectFilter {
  keyword?: string;
  revenueStatus?: string;
  signYear?: string;
  revenueYear?: string;
  province?: string;
  industry?: string;
  benchmark?: string;
}

export function sumFourProducts(p: ProductSignedAmounts): number {
  return Number((p.net5g + p.gewu + p.bigData + p.wangwu).toFixed(2));
}
