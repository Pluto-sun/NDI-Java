type Products = Record<'net5g' | 'gewu' | 'bigData' | 'wangwu', string>;
export interface MergeProject {
  id: string;
  unifiedName: string;
  nameLocked: boolean;
  bizNoFallback?: boolean;
  refType: 'CONTRACT';
  aliases?: { refNo: string; targetId: string }[];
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
  sources: MergeProject[];
  blockingErrors: string[];
  warnings: string[];
  canAdoptSourceName: boolean;
  mergedPreview?: MergeProject & {
    contractAmountRule: 'KEEP_TARGET' | 'INHERIT_SOURCE';
  };
  migratedOpportunities: MergeOpportunity[];
  recalculatedRevenues: MergeEntry[];
}

export function sourceNumbers(s: MergeProject) {
  const aliases = s.aliases?.map((a) => a.refNo).join('、');
  return aliases ? s.refNo + '（传递别名：' + aliases + '）' : s.refNo;
}
export function amountRule(preview: MergePreview) {
  // 使用服务端 UUID 排序，避免 JS 字符串排序与 Java UUID.compareTo 不一致。
  if (preview.target.contractAmount != null) return '保留主项目签约额与四类产品金额，不累加';
  const donor = preview.sources.find((s) => s.contractAmount != null);
  return donor
    ? '主项目无签约额，按 UUID 顺序沿用首个有金额的源项目 ' +
        donor.refNo +
        ' 的签约额与四类产品金额'
    : '所有项目均无签约额';
}
