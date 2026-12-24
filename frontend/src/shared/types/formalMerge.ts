type Products = Record<'net5g' | 'gewu' | 'bigData' | 'wangwu', string>;
export interface MergeProject {
  id: string;
  unifiedName: string;
  nameLocked: boolean;
  refType: 'CONTRACT' | 'BIZ';
  refNo: string;
  provinceId: string;
  province: string;
  city?: string;
  reportName?: string;
  contractName?: string;
  revenueName?: string;
  opportunityName?: string;
  contractAmount?: string;
  products?: Products;
  revenueTotal: string;
  revenueProducts: Products;
  revenueStatus: '未计收' | '部分计收' | '计收完成' | '已计收（无签约额）' | '计收异常';
  revenueEntryCount: number;
  attributionConflict: boolean;
  benchmark: boolean;
}
export interface MergeEntry {
  entryId: string;
  feeMonth: string;
  category: string;
  businessNo?: string;
  contractNo?: string;
  province?: string;
  recognizedAmountYuan: string;
  reasonMessage?: string;
}
export interface MergeOpportunity {
  opportunityId: string;
  projectId: string;
  name: string;
}
export interface MergePreview {
  target: MergeProject;
  source: MergeProject;
  blockingErrors: string[];
  warnings: string[];
  canAdoptSourceName: boolean;
  mergedPreview?: MergeProject & {
    contractAmountRule: 'KEEP_TARGET' | 'INHERIT_SOURCE';
    aliasRoute: { refType: string; refNo: string; targetId: string };
  };
  migratedOpportunities: MergeOpportunity[];
  recalculatedRevenues: MergeEntry[];
}
