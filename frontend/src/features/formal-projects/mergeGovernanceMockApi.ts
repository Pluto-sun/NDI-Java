import type {
  FormalProjectItem,
  LinkedRevenueEntry,
  ProductAmounts,
  RefType,
  RevenueStatus,
} from './types';

export type MergeStatus = 'MERGED' | 'ROLLED_BACK';

export type RollbackBlockCode = 'SUBSEQUENT_MERGE' | 'TARGET_MANUALLY_EDITED';

export interface MergeOpportunityItem {
  id: string;
  name: string;
  stage: string;
  owner: string;
  estimatedAmount: number;
}

export interface MergeProjectSnapshot {
  id: string;
  unifiedName: string;
  nameLocked: boolean;
  refType: RefType;
  refNo: string;
  provinceId: string;
  province: string;
  city: string;
  sourceOrg: string;
  sourceProvince: string;
  customerName: string;
  contractName: string;
  reportName: string;
  revenueName: string;
  opportunityName: string;
  contractAmount: number | null;
  products: ProductAmounts | null;
  revenueTotal: string;
  revenueProducts: ProductAmounts;
  revenueStatus: RevenueStatus;
  revenueEntryCount: number;
  benchmark: boolean;
  autoCreated: boolean;
  manuallyEdited: boolean;
  attributionConflict: boolean;
  pendingApproval: boolean;
}

export interface MergePreviewResponse {
  target: MergeProjectSnapshot;
  source: MergeProjectSnapshot;
  canSubmit: boolean;
  blockingErrors: string[];
  warnings: string[];
  canAdoptSourceName: boolean;
  mergedPreview: {
    unifiedName: string;
    nameLocked: boolean;
    province: string;
    city: string;
    reportName: string;
    revenueName: string;
    contractName: string;
    opportunityName: string;
    contractAmount: number | null;
    contractAmountRule: 'KEEP_TARGET' | 'INHERIT_SOURCE' | 'BOTH_HAVE_KEEP_TARGET';
    products: ProductAmounts | null;
    revenueTotal: string;
    revenueProducts: ProductAmounts;
    revenueStatusBefore: RevenueStatus;
    revenueStatusAfter: RevenueStatus;
    benchmark: boolean;
    attributionConflictAfter: boolean;
    aliasRoute: {
      sourceRefType: RefType;
      sourceRefNo: string;
      targetProjectId: string;
      targetProjectName: string;
    };
  };
  migratedOpportunities: MergeOpportunityItem[];
  recalculatedRevenues: LinkedRevenueEntry[];
}

export interface FormalProjectMergeRecord {
  id: string;
  mergeNo: string;
  targetProjectId: string;
  targetProjectName: string;
  targetRefType: RefType;
  targetRefNo: string;
  sourceProjectId: string;
  sourceProjectName: string;
  sourceRefType: RefType;
  sourceRefNo: string;
  province: string;
  aliasActive: boolean;
  aliasRoutedEntryCount: number;
  mergeReason: string;
  operatorName: string;
  approverName: string;
  bypassedApproval: boolean;
  effectiveAt: string;
  status: MergeStatus;
  rollbackBlockCode: RollbackBlockCode | null;
  rollbackBlockReason: string | null;
  rolledBackAt: string | null;
  rolledBackBy: string | null;
  rollbackReason: string | null;
  snapshot: {
    targetBefore: MergeProjectSnapshot;
    sourceBefore: MergeProjectSnapshot;
    mergedResult: {
      unifiedName: string;
      contractAmount: number | null;
      revenueTotal: string;
      revenueStatus: RevenueStatus;
      benchmark: boolean;
    };
    migratedOpportunities: MergeOpportunityItem[];
    linkedRevenueIds: string[];
  };
}

export interface MergeListFilter {
  keyword?: string;
  status?: MergeStatus;
  province?: string;
  rollbackable?: 'true' | 'false';
}

export type GovernanceCategory =
  'INVALID_BIZ_NO' | 'MISSING_PROVINCE' | 'ATTRIBUTION_CONFLICT' | 'NEGATIVE_NET';

export interface InvalidBizNoItem {
  id: string;
  revenueEntryId: string;
  feeMonth: string;
  category: '网络化';
  productName: string;
  projectName: string;
  rawBizNo: string;
  issueReason: '业务号码为空' | '业务号码超长（>100字符）';
  province: string;
  recognizedAmountYuan: string;
  recognizedAt: string;
}

export interface MissingProvinceItem {
  id: string;
  revenueEntryId: string;
  feeMonth: string;
  category: '网络化' | '数字化' | '智能化';
  refType: RefType;
  refNo: string;
  projectName: string;
  sourceOrg: string;
  recognizedAmountYuan: string;
  skippedReason: string;
}

export interface AttributionConflictItem {
  id: string;
  projectId: string;
  projectName: string;
  refType: RefType;
  refNo: string;
  currentProvinceId: string;
  currentProvince: string;
  distinctProvinces: string[];
  revenueTotal: string;
  revenueEntryCount: number;
  entries: {
    entryId: string;
    feeMonth: string;
    provinceName: string;
    productName: string;
    recognizedAmountYuan: string;
  }[];
}

export interface NegativeNetItem {
  id: string;
  projectId: string;
  projectName: string;
  refType: RefType;
  refNo: string;
  province: string;
  contractAmount: number | null;
  revenueTotal: string;
  revenueEntryCount: number;
  entries: {
    entryId: string;
    feeMonth: string;
    category: '网络化' | '数字化' | '智能化';
    productName: string;
    recognizedAmountYuan: string;
    recognizedAt: string;
  }[];
}

export interface GovernanceOverviewResponse {
  counts: Record<GovernanceCategory, number>;
  lastBackfill: {
    executedAt: string;
    operatorName: string;
    status: 'SUCCESS' | 'RUNNING';
    summary: string;
  };
  invalidBizNos: InvalidBizNoItem[];
  missingProvinces: MissingProvinceItem[];
  attributionConflicts: AttributionConflictItem[];
  negativeNets: NegativeNetItem[];
}

const SAMPLE_PROJECTS: MergeProjectSnapshot[] = [
  {
    id: 'fp-mock-001',
    unifiedName: '广东联通某汽车集团5G全连接工厂项目',
    nameLocked: true,
    refType: 'CONTRACT',
    refNo: 'HT-2026-GD-0102',
    provinceId: 'GD',
    province: '广东省',
    city: '广州市',
    sourceOrg: '广东省分公司政企BG',
    sourceProvince: '广东省',
    customerName: '某汽车集团股份有限公司',
    contractName: '广东某汽车集团5G全连接工厂建设合同',
    reportName: '广东联通某汽车集团5G全连接工厂项目',
    revenueName: '汽车集团5G专网一期计收',
    opportunityName: '汽车集团5G工业专网商机',
    contractAmount: 680.0,
    products: { net5g: '420.00', gewu: '160.00', bigData: '60.00', wangwu: '40.00' },
    revenueTotal: '215.4826000000000000000',
    revenueProducts: {
      net5g: '145.2000000000000000000',
      gewu: '50.2826000000000000000',
      bigData: '20.0000000000000000000',
      wangwu: '0',
    },
    revenueStatus: '部分计收',
    revenueEntryCount: 6,
    benchmark: true,
    autoCreated: false,
    manuallyEdited: false,
    attributionConflict: false,
    pendingApproval: false,
  },
  {
    id: 'fp-mock-002',
    unifiedName: '汽车集团5G专网一期（计收自动建项）',
    nameLocked: false,
    refType: 'BIZ',
    refNo: 'BIZ-GD-2026-8841',
    provinceId: 'GD',
    province: '广东省',
    city: '',
    sourceOrg: '广东省分公司政企BG',
    sourceProvince: '广东省',
    customerName: '某汽车集团股份有限公司',
    contractName: '',
    reportName: '',
    revenueName: '汽车集团5G专网一期（计收自动建项）',
    opportunityName: '',
    contractAmount: null,
    products: null,
    revenueTotal: '84.5174000000000000000',
    revenueProducts: {
      net5g: '64.5174000000000000000',
      gewu: '20.0000000000000000000',
      bigData: '0',
      wangwu: '0',
    },
    revenueStatus: '已计收（无签约额）',
    revenueEntryCount: 3,
    benchmark: false,
    autoCreated: true,
    manuallyEdited: false,
    attributionConflict: false,
    pendingApproval: false,
  },
  {
    id: 'fp-mock-003',
    unifiedName: '浙江某化工园区格物设备接入二期项目',
    nameLocked: false,
    refType: 'CONTRACT',
    refNo: 'HT-2026-ZJ-0219',
    provinceId: 'ZJ',
    province: '浙江省',
    city: '宁波市',
    sourceOrg: '浙江省分公司工业互联网军团',
    sourceProvince: '浙江省',
    customerName: '宁波某绿色石化有限公司',
    contractName: '化工园区格物平台接入二期合同',
    reportName: '浙江某化工园区格物设备接入二期项目',
    revenueName: '绿色石化格物接入二期',
    opportunityName: '绿色石化二期商机',
    contractAmount: 320.0,
    products: { net5g: '80.00', gewu: '180.00', bigData: '60.00', wangwu: '0.00' },
    revenueTotal: '128.4000000000000000000',
    revenueProducts: {
      net5g: '40.0000000000000000000',
      gewu: '88.4000000000000000000',
      bigData: '0',
      wangwu: '0',
    },
    revenueStatus: '部分计收',
    revenueEntryCount: 4,
    benchmark: false,
    autoCreated: false,
    manuallyEdited: false,
    attributionConflict: false,
    pendingApproval: false,
  },
];

let mergeRecordsStore: FormalProjectMergeRecord[] = [
  {
    id: 'mrg-001',
    mergeNo: 'MRG-20261224-001',
    targetProjectId: 'fp-mock-001',
    targetProjectName: '广东联通某汽车集团5G全连接工厂项目',
    targetRefType: 'CONTRACT',
    targetRefNo: 'HT-2026-GD-0102',
    sourceProjectId: 'fp-mock-002',
    sourceProjectName: '汽车集团5G专网一期（计收自动建项）',
    sourceRefType: 'BIZ',
    sourceRefNo: 'BIZ-GD-2026-8841',
    province: '广东省',
    aliasActive: true,
    aliasRoutedEntryCount: 0,
    mergeReason:
      '同一汽车集团5G专网合同，因先计收后录合同产生自动建项重复记录，合并归集至主合同项目。',
    operatorName: '陈明（集团接口人）',
    approverName: '免审直通',
    bypassedApproval: true,
    effectiveAt: '2026-12-24 10:18:22',
    status: 'MERGED',
    rollbackBlockCode: null,
    rollbackBlockReason: null,
    rolledBackAt: null,
    rolledBackBy: null,
    rollbackReason: null,
    snapshot: {
      targetBefore: SAMPLE_PROJECTS[0],
      sourceBefore: SAMPLE_PROJECTS[1],
      mergedResult: {
        unifiedName: '广东联通某汽车集团5G全连接工厂项目',
        contractAmount: 680.0,
        revenueTotal: '300.0000000000000000000',
        revenueStatus: '部分计收',
        benchmark: true,
      },
      migratedOpportunities: [
        {
          id: 'OPP-2026-0812',
          name: '汽车集团5G工业专网补充扩容商机',
          stage: '已转正式项目',
          owner: '林浩',
          estimatedAmount: 120,
        },
      ],
      linkedRevenueIds: ['REV-202610-0012', 'REV-202611-0045', 'REV-202612-0089'],
    },
  },
  {
    id: 'mrg-002',
    mergeNo: 'MRG-20261220-004',
    targetProjectId: 'fp-mock-010',
    targetProjectName: '山东某港口智慧调度与5G专网融合项目',
    targetRefType: 'CONTRACT',
    targetRefNo: 'HT-2026-SD-0301',
    sourceProjectId: 'fp-mock-011',
    sourceProjectName: '港口调度5G专网测试单（业务号）',
    sourceRefType: 'BIZ',
    sourceRefNo: 'BIZ-SD-2026-4402',
    province: '山东省',
    aliasActive: true,
    aliasRoutedEntryCount: 1,
    mergeReason: '合并历史业务号与正式合同号，统一港口项目计收口径。',
    operatorName: '王琳（省分经办）',
    approverName: '赵刚（集团审批人）',
    bypassedApproval: false,
    effectiveAt: '2026-12-20 16:40:05',
    status: 'MERGED',
    rollbackBlockCode: 'SUBSEQUENT_MERGE',
    rollbackBlockReason:
      '主保留项目已参与后续合并单 MRG-20261222-002，请先按逆序撤销后续合并后再执行本单撤销。',
    rolledBackAt: null,
    rolledBackBy: null,
    rollbackReason: null,
    snapshot: {
      targetBefore: {
        ...SAMPLE_PROJECTS[0],
        id: 'fp-mock-010',
        unifiedName: '山东某港口智慧调度与5G专网融合项目',
        refNo: 'HT-2026-SD-0301',
        provinceId: 'SD',
        province: '山东省',
        city: '青岛市',
      },
      sourceBefore: {
        ...SAMPLE_PROJECTS[1],
        id: 'fp-mock-011',
        unifiedName: '港口调度5G专网测试单（业务号）',
        refNo: 'BIZ-SD-2026-4402',
        provinceId: 'SD',
        province: '山东省',
      },
      mergedResult: {
        unifiedName: '山东某港口智慧调度与5G专网融合项目',
        contractAmount: 540.0,
        revenueTotal: '286.5000000000000000000',
        revenueStatus: '部分计收',
        benchmark: true,
      },
      migratedOpportunities: [],
      linkedRevenueIds: ['REV-202611-0210', 'REV-202612-0301'],
    },
  },
  {
    id: 'mrg-003',
    mergeNo: 'MRG-20261218-003',
    targetProjectId: 'fp-mock-020',
    targetProjectName: '江苏某装备制造工业大数据分析平台项目',
    targetRefType: 'CONTRACT',
    targetRefNo: 'HT-2026-JS-0144',
    sourceProjectId: 'fp-mock-021',
    sourceProjectName: '装备制造大数据一期自动建项',
    sourceRefType: 'BIZ',
    sourceRefNo: 'BIZ-JS-2026-1099',
    province: '江苏省',
    aliasActive: true,
    aliasRoutedEntryCount: 0,
    mergeReason: '归并自动建项与正式合同项目，保持单一合同总额防双算。',
    operatorName: '刘洋（省分经办）',
    approverName: '赵刚（集团审批人）',
    bypassedApproval: false,
    effectiveAt: '2026-12-18 11:05:40',
    status: 'MERGED',
    rollbackBlockCode: 'TARGET_MANUALLY_EDITED',
    rollbackBlockReason:
      '合并生效后主保留项目于 2026-12-19 14:22 被人工编辑（更新合同签约额与名称锁定），撤销将覆盖人工变更，系统已拦截。',
    rolledBackAt: null,
    rolledBackBy: null,
    rollbackReason: null,
    snapshot: {
      targetBefore: {
        ...SAMPLE_PROJECTS[2],
        id: 'fp-mock-020',
        unifiedName: '江苏某装备制造工业大数据分析平台项目',
        refNo: 'HT-2026-JS-0144',
        provinceId: 'JS',
        province: '江苏省',
        city: '苏州市',
      },
      sourceBefore: {
        ...SAMPLE_PROJECTS[1],
        id: 'fp-mock-021',
        unifiedName: '装备制造大数据一期自动建项',
        refNo: 'BIZ-JS-2026-1099',
        provinceId: 'JS',
        province: '江苏省',
      },
      mergedResult: {
        unifiedName: '江苏某装备制造工业大数据分析平台项目',
        contractAmount: 320.0,
        revenueTotal: '212.9174000000000000000',
        revenueStatus: '部分计收',
        benchmark: false,
      },
      migratedOpportunities: [],
      linkedRevenueIds: ['REV-202609-0118'],
    },
  },
  {
    id: 'mrg-004',
    mergeNo: 'MRG-20261215-002',
    targetProjectId: 'fp-mock-030',
    targetProjectName: '广东某新能源电池基地万悟智能体运维项目',
    targetRefType: 'CONTRACT',
    targetRefNo: 'HT-2026-GD-0518',
    sourceProjectId: 'fp-mock-031',
    sourceProjectName: '新能源基地智能体计收项目',
    sourceRefType: 'BIZ',
    sourceRefNo: 'BIZ-GD-2026-0198',
    province: '广东省',
    aliasActive: true,
    aliasRoutedEntryCount: 2,
    mergeReason: '合并万悟智能体业务号与总集成合同。',
    operatorName: '系统管理员',
    approverName: '免审直通',
    bypassedApproval: true,
    effectiveAt: '2026-12-15 09:30:11',
    status: 'MERGED',
    rollbackBlockCode: null,
    rollbackBlockReason: null,
    rolledBackAt: null,
    rolledBackBy: null,
    rollbackReason: null,
    snapshot: {
      targetBefore: {
        ...SAMPLE_PROJECTS[0],
        id: 'fp-mock-030',
        unifiedName: '广东某新能源电池基地万悟智能体运维项目',
        refNo: 'HT-2026-GD-0518',
      },
      sourceBefore: {
        ...SAMPLE_PROJECTS[1],
        id: 'fp-mock-031',
        unifiedName: '新能源基地智能体计收项目',
        refNo: 'BIZ-GD-2026-0198',
      },
      mergedResult: {
        unifiedName: '广东某新能源电池基地万悟智能体运维项目',
        contractAmount: 680.0,
        revenueTotal: '318.6000000000000000000',
        revenueStatus: '部分计收',
        benchmark: true,
      },
      migratedOpportunities: [],
      linkedRevenueIds: ['REV-202610-0311', 'REV-202612-0902', 'REV-202612-0908'],
    },
  },
  {
    id: 'mrg-006',
    mergeNo: 'MRG-20261205-001',
    targetProjectId: 'fp-mock-050',
    targetProjectName: '浙江某纺织产业大脑格物平台项目',
    targetRefType: 'CONTRACT',
    targetRefNo: 'HT-2026-ZJ-0091',
    sourceProjectId: 'fp-mock-051',
    sourceProjectName: '纺织产业大脑二期计收项',
    sourceRefType: 'BIZ',
    sourceRefNo: 'BIZ-ZJ-2026-3310',
    province: '浙江省',
    aliasActive: false,
    aliasRoutedEntryCount: 0,
    mergeReason: '误判为同一期合同，后核实为独立二期立项。',
    operatorName: '陈明（集团接口人）',
    approverName: '免审直通',
    bypassedApproval: true,
    effectiveAt: '2026-12-05 14:00:00',
    status: 'ROLLED_BACK',
    rollbackBlockCode: null,
    rollbackBlockReason: null,
    rolledBackAt: '2026-12-06 09:42:18',
    rolledBackBy: '系统管理员',
    rollbackReason: '核实二期单独签单，撤销合并并恢复原项目及独立计收汇总。',
    snapshot: {
      targetBefore: {
        ...SAMPLE_PROJECTS[2],
        id: 'fp-mock-050',
        unifiedName: '浙江某纺织产业大脑格物平台项目',
        refNo: 'HT-2026-ZJ-0091',
      },
      sourceBefore: {
        ...SAMPLE_PROJECTS[1],
        id: 'fp-mock-051',
        unifiedName: '纺织产业大脑二期计收项',
        refNo: 'BIZ-ZJ-2026-3310',
        provinceId: 'ZJ',
        province: '浙江省',
      },
      mergedResult: {
        unifiedName: '浙江某纺织产业大脑格物平台项目',
        contractAmount: 320.0,
        revenueTotal: '212.9174000000000000000',
        revenueStatus: '部分计收',
        benchmark: false,
      },
      migratedOpportunities: [],
      linkedRevenueIds: ['REV-202607-0192'],
    },
  },
];

let governanceStore: GovernanceOverviewResponse = {
  counts: {
    INVALID_BIZ_NO: 2,
    MISSING_PROVINCE: 2,
    ATTRIBUTION_CONFLICT: 2,
    NEGATIVE_NET: 1,
  },
  lastBackfill: {
    executedAt: '2026-12-24 02:30:00',
    operatorName: '系统管理员',
    status: 'SUCCESS',
    summary: '重算 418 个正式项目，自动挂接 12 笔补录计收，0 笔失败',
  },
  invalidBizNos: [
    {
      id: 'gov-biz-001',
      revenueEntryId: 'REV-202612-1042',
      feeMonth: '2026-12',
      category: '网络化',
      productName: '5G工业专网（专享版）',
      projectName: '佛山某家电制造基地5G专网',
      rawBizNo: '',
      issueReason: '业务号码为空',
      province: '广东省',
      recognizedAmountYuan: '485000.00',
      recognizedAt: '2026-12-18T09:20:00Z',
    },
    {
      id: 'gov-biz-002',
      revenueEntryId: 'REV-202612-1098',
      feeMonth: '2026-12',
      category: '网络化',
      productName: '5G工业专网（尊享版）',
      projectName: '苏州某精密电子厂区5G专网',
      rawBizNo:
        'BIZ-JS-SUZHOU-2026-ULTRA-LONG-SERIAL-NUMBER-0001-0002-0003-0004-0005-0006-0007-0008-0009-0010-EXTRA-9999',
      issueReason: '业务号码超长（>100字符）',
      province: '江苏省',
      recognizedAmountYuan: '312000.00',
      recognizedAt: '2026-12-19T15:05:00Z',
    },
  ],
  missingProvinces: [
    {
      id: 'gov-prov-001',
      revenueEntryId: 'REV-202611-0871',
      feeMonth: '2026-11',
      category: '数字化',
      refType: 'CONTRACT',
      refNo: 'HT-2026-HQ-0412',
      projectName: '某央企能源集团格物设备物联接入',
      sourceOrg: '集团政企客户事业群（未映射归属省分）',
      recognizedAmountYuan: '620000.00',
      skippedReason: '计收归属省分为空且组织归属省分映射缺失，自动建项已跳过',
    },
    {
      id: 'gov-prov-002',
      revenueEntryId: 'REV-202612-0915',
      feeMonth: '2026-12',
      category: '智能化',
      refType: 'CONTRACT',
      refNo: 'HT-2026-HQ-0508',
      projectName: '工业质检万悟大模型联合交付项目',
      sourceOrg: '联通数字科技有限公司（未映射归属省分）',
      recognizedAmountYuan: '390000.00',
      skippedReason: '计收归属省分为空，不满足 formal_project.province_id NOT NULL 约束',
    },
  ],
  attributionConflicts: [
    {
      id: 'gov-conf-001',
      projectId: 'fp-mock-001',
      projectName: '广东联通某汽车集团5G全连接工厂项目',
      refType: 'CONTRACT',
      refNo: 'HT-2026-GD-0102',
      currentProvinceId: 'GD',
      currentProvince: '广东省',
      distinctProvinces: ['广东省', '湖北省'],
      revenueTotal: '215.4826',
      revenueEntryCount: 6,
      entries: [
        {
          entryId: 'REV-202610-0012',
          feeMonth: '2026-10',
          provinceName: '广东省',
          productName: '5G工业专网',
          recognizedAmountYuan: '1452000.00',
        },
        {
          entryId: 'REV-202611-0045',
          feeMonth: '2026-11',
          provinceName: '湖北省',
          productName: '格物工业互联网平台',
          recognizedAmountYuan: '702826.00',
        },
      ],
    },
    {
      id: 'gov-conf-002',
      projectId: 'fp-mock-003',
      projectName: '浙江某化工园区格物设备接入二期项目',
      refType: 'CONTRACT',
      refNo: 'HT-2026-ZJ-0219',
      currentProvinceId: 'ZJ',
      currentProvince: '浙江省',
      distinctProvinces: ['浙江省', '上海市'],
      revenueTotal: '128.4000',
      revenueEntryCount: 4,
      entries: [
        {
          entryId: 'REV-202609-0201',
          feeMonth: '2026-09',
          provinceName: '浙江省',
          productName: '格物工业互联网平台',
          recognizedAmountYuan: '884000.00',
        },
        {
          entryId: 'REV-202611-0219',
          feeMonth: '2026-11',
          provinceName: '上海市',
          productName: '5G工业专网',
          recognizedAmountYuan: '400000.00',
        },
      ],
    },
  ],
  negativeNets: [
    {
      id: 'gov-neg-001',
      projectId: 'fp-mock-060',
      projectName: '安徽某光伏组件产线大数据监测项目',
      refType: 'CONTRACT',
      refNo: 'HT-2026-AH-0177',
      province: '安徽省',
      contractAmount: 180.0,
      revenueTotal: '-12.4500',
      revenueEntryCount: 3,
      entries: [
        {
          entryId: 'REV-202609-0501',
          feeMonth: '2026-09',
          category: '数字化',
          productName: '工业大数据平台',
          recognizedAmountYuan: '280000.00',
          recognizedAt: '2026-09-25T10:00:00Z',
        },
        {
          entryId: 'REV-202611-0612',
          feeMonth: '2026-11',
          category: '数字化',
          productName: '工业大数据平台',
          recognizedAmountYuan: '-404500.00',
          recognizedAt: '2026-11-28T16:30:00Z',
        },
      ],
    },
  ],
};

function toSnapshot(item: FormalProjectItem): MergeProjectSnapshot {
  return {
    id: item.id,
    unifiedName: item.unifiedName,
    nameLocked: item.nameLocked,
    refType: item.refType,
    refNo: item.refNo,
    provinceId: item.provinceId,
    province: item.province,
    city: item.city,
    sourceOrg: item.sourceOrg,
    sourceProvince: item.sourceProvince,
    customerName: item.customerName,
    contractName: item.contractName,
    reportName: item.reportName,
    revenueName: item.revenueName,
    opportunityName: item.opportunityName,
    contractAmount: item.contractAmount,
    products: item.products,
    revenueTotal: item.revenueTotal,
    revenueProducts: item.revenueProducts,
    revenueStatus: item.revenueStatus,
    revenueEntryCount: item.revenueEntryCount,
    benchmark: item.benchmark,
    autoCreated: item.autoCreated,
    manuallyEdited: item.manuallyEdited,
    attributionConflict: item.attributionConflict,
    pendingApproval: item.pendingApproval,
  };
}

function addDecimals(a: string, b: string): string {
  const num = (Number(a) || 0) + (Number(b) || 0);
  return num.toFixed(6);
}

export const mergeGovernanceMockApi = {
  // TODO(API): GET /api/v1/formal-projects?keyword=... 用于详情抽屉发起合并时检索另一正式项目
  async searchCandidateProjects(excludeId: string, keyword = ''): Promise<MergeProjectSnapshot[]> {
    const q = keyword.trim().toLowerCase();
    return SAMPLE_PROJECTS.filter(
      (p) =>
        p.id !== excludeId &&
        (!q ||
          p.unifiedName.toLowerCase().includes(q) ||
          p.refNo.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q)),
    );
  },

  // TODO(API): POST /api/v1/formal-projects/merges/preview 获取双项目合并对比、防双算签约额、别号路由与预计计收重算预览
  async previewMerge(
    targetInput: FormalProjectItem | MergeProjectSnapshot,
    sourceInput: FormalProjectItem | MergeProjectSnapshot,
    adoptSourceName = false,
  ): Promise<MergePreviewResponse> {
    const target = 'version' in targetInput ? toSnapshot(targetInput) : targetInput;
    const source = 'version' in sourceInput ? toSnapshot(sourceInput) : sourceInput;
    const blockingErrors: string[] = [];
    const warnings: string[] = [];

    if (target.id === source.id) {
      blockingErrors.push('主保留项目与被合并项目不能为同一项目。');
    }
    if (target.pendingApproval || source.pendingApproval) {
      blockingErrors.push('主保留项目或被合并项目存在在途第 6 组待审单，待审期间禁止发起合并。');
    }
    if (source.revenueStatus === '计收完成') {
      warnings.push(
        '被合并项目当前处于「计收完成」状态，默认不建议作为被合并方，请确认是否一键互换主/被合并角色。',
      );
    }

    const canAdoptSourceName =
      target.autoCreated && !target.nameLocked && (source.nameLocked || !source.autoCreated);
    const useSourceName = canAdoptSourceName && adoptSourceName;

    let contractAmountRule: 'KEEP_TARGET' | 'INHERIT_SOURCE' | 'BOTH_HAVE_KEEP_TARGET' =
      'KEEP_TARGET';
    let mergedContractAmount = target.contractAmount;
    let mergedProducts = target.products;

    if (target.contractAmount == null && source.contractAmount != null) {
      contractAmountRule = 'INHERIT_SOURCE';
      mergedContractAmount = source.contractAmount;
      mergedProducts = source.products;
    } else if (target.contractAmount != null && source.contractAmount != null) {
      contractAmountRule = 'BOTH_HAVE_KEEP_TARGET';
      warnings.push(
        `双方均存在合同签约额（主 ${target.contractAmount.toFixed(2)} 万 / 源 ${source.contractAmount.toFixed(2)} 万），按防双算规则仅保留主项目签约额，不自动相加。`,
      );
    }

    const mergedRevenueTotal = addDecimals(target.revenueTotal, source.revenueTotal);
    const mergedRevenueProducts: ProductAmounts = {
      net5g: addDecimals(target.revenueProducts.net5g, source.revenueProducts.net5g),
      gewu: addDecimals(target.revenueProducts.gewu, source.revenueProducts.gewu),
      bigData: addDecimals(target.revenueProducts.bigData, source.revenueProducts.bigData),
      wangwu: addDecimals(target.revenueProducts.wangwu, source.revenueProducts.wangwu),
    };

    const totalNum = Number(mergedRevenueTotal);
    const signedFour = mergedProducts
      ? Object.values(mergedProducts).reduce((acc, v) => acc + (Number(v) || 0), 0)
      : 0;
    let revenueStatusAfter: RevenueStatus = '未计收';
    if (totalNum < 0) revenueStatusAfter = '计收异常';
    else if (totalNum === 0) revenueStatusAfter = '未计收';
    else if (!mergedContractAmount || signedFour <= 0) revenueStatusAfter = '已计收（无签约额）';
    else if (totalNum >= signedFour) revenueStatusAfter = '计收完成';
    else revenueStatusAfter = '部分计收';

    const attributionConflictAfter =
      target.attributionConflict ||
      source.attributionConflict ||
      (target.province !== source.province && Number(source.revenueTotal) !== 0);

    return {
      target,
      source,
      canSubmit: blockingErrors.length === 0,
      blockingErrors,
      warnings,
      canAdoptSourceName,
      mergedPreview: {
        unifiedName: useSourceName ? source.unifiedName : target.unifiedName,
        nameLocked: useSourceName ? source.nameLocked : target.nameLocked,
        province: target.province,
        city: target.city || (target.province === source.province ? source.city : ''),
        reportName: target.reportName || source.reportName,
        revenueName: target.revenueName || source.revenueName,
        contractName: target.contractName || source.contractName,
        opportunityName: target.opportunityName || source.opportunityName,
        contractAmount: mergedContractAmount,
        contractAmountRule,
        products: mergedProducts,
        revenueTotal: mergedRevenueTotal,
        revenueProducts: mergedRevenueProducts,
        revenueStatusBefore: target.revenueStatus,
        revenueStatusAfter,
        benchmark: target.benchmark || source.benchmark,
        attributionConflictAfter,
        aliasRoute: {
          sourceRefType: source.refType,
          sourceRefNo: source.refNo,
          targetProjectId: target.id,
          targetProjectName: useSourceName ? source.unifiedName : target.unifiedName,
        },
      },
      migratedOpportunities: [
        {
          id: 'OPP-2026-0812',
          name: source.opportunityName || `${source.unifiedName}关联商机`,
          stage: '已转正式项目',
          owner: '林浩',
          estimatedAmount: 120,
        },
      ],
      recalculatedRevenues: [
        {
          entryId: 'REV-202610-0012',
          feeMonth: '2026-10',
          category: '网络化',
          productName: '5G工业专网',
          mappedPlatform: '5G工业专网',
          attributionProvinceName: target.province,
          recognizedAmountYuan: '1452000.00',
          recognizedAt: '2026-10-28T09:00:00Z',
        },
        {
          entryId: 'REV-202611-0045',
          feeMonth: '2026-11',
          category: '数字化',
          productName: '格物工业互联网平台',
          mappedPlatform: '格物工业互联网平台',
          attributionProvinceName: source.province,
          recognizedAmountYuan: '845174.00',
          recognizedAt: '2026-11-26T14:15:00Z',
        },
      ],
    };
  },

  // TODO(API): POST /api/v1/formal-projects/merges 提交项目合并（免审角色直通生效；非免审提交第6组审批并锁定双方）
  async submitMerge(params: {
    preview: MergePreviewResponse;
    mergeReason: string;
    isBypass: boolean;
  }): Promise<{ status: 'APPLIED' | 'PENDING'; mergeNo: string }> {
    const mergeNo = `MRG-20261224-${String(mergeRecordsStore.length + 1).padStart(3, '0')}`;
    if (params.isBypass) {
      const next: FormalProjectMergeRecord = {
        id: `mrg-${Date.now()}`,
        mergeNo,
        targetProjectId: params.preview.target.id,
        targetProjectName: params.preview.mergedPreview.unifiedName,
        targetRefType: params.preview.target.refType,
        targetRefNo: params.preview.target.refNo,
        sourceProjectId: params.preview.source.id,
        sourceProjectName: params.preview.source.unifiedName,
        sourceRefType: params.preview.source.refType,
        sourceRefNo: params.preview.source.refNo,
        province: params.preview.mergedPreview.province,
        aliasActive: true,
        aliasRoutedEntryCount: 0,
        mergeReason: params.mergeReason,
        operatorName: '当前登录用户',
        approverName: '免审直通',
        bypassedApproval: true,
        effectiveAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        status: 'MERGED',
        rollbackBlockCode: null,
        rollbackBlockReason: null,
        rolledBackAt: null,
        rolledBackBy: null,
        rollbackReason: null,
        snapshot: {
          targetBefore: params.preview.target,
          sourceBefore: params.preview.source,
          mergedResult: {
            unifiedName: params.preview.mergedPreview.unifiedName,
            contractAmount: params.preview.mergedPreview.contractAmount,
            revenueTotal: params.preview.mergedPreview.revenueTotal,
            revenueStatus: params.preview.mergedPreview.revenueStatusAfter,
            benchmark: params.preview.mergedPreview.benchmark,
          },
          migratedOpportunities: params.preview.migratedOpportunities,
          linkedRevenueIds: params.preview.recalculatedRevenues.map((r) => r.entryId),
        },
      };
      mergeRecordsStore = [next, ...mergeRecordsStore];
      return { status: 'APPLIED', mergeNo };
    }
    return { status: 'PENDING', mergeNo };
  },

  // TODO(API): GET /api/v1/formal-projects/merges 分页查询合并历史与别号路由状态
  async listMerges(
    filter: MergeListFilter,
    page: number,
    size: number,
  ): Promise<{ items: FormalProjectMergeRecord[]; totalElements: number }> {
    const q = (filter.keyword ?? '').trim().toLowerCase();
    const filtered = mergeRecordsStore.filter((r) => {
      if (filter.status && r.status !== filter.status) return false;
      if (filter.province && r.province !== filter.province) return false;
      if (filter.rollbackable === 'true' && (r.status !== 'MERGED' || r.rollbackBlockReason)) {
        return false;
      }
      if (filter.rollbackable === 'false' && r.status === 'MERGED' && !r.rollbackBlockReason) {
        return false;
      }
      if (
        q &&
        !(
          r.mergeNo.toLowerCase().includes(q) ||
          r.targetProjectName.toLowerCase().includes(q) ||
          r.sourceProjectName.toLowerCase().includes(q) ||
          r.targetRefNo.toLowerCase().includes(q) ||
          r.sourceRefNo.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
    const start = page * size;
    return {
      items: filtered.slice(start, start + size),
      totalElements: filtered.length,
    };
  },

  // TODO(API): POST /api/v1/formal-projects/merges/{id}/rollback 一键撤销合并（仅 GROUP_REVIEWER / SYSTEM_ADMIN；仅保留二次合并/主项目人工编辑 2 类硬拦截）
  async rollbackMerge(id: string, reason: string): Promise<FormalProjectMergeRecord> {
    const target = mergeRecordsStore.find((r) => r.id === id);
    if (!target) throw new Error('合并记录不存在');
    if (target.status === 'ROLLED_BACK') throw new Error('该合并记录已撤销，无需重复操作');
    if (target.rollbackBlockReason) {
      throw new Error(target.rollbackBlockReason);
    }
    const updated: FormalProjectMergeRecord = {
      ...target,
      status: 'ROLLED_BACK',
      aliasActive: false,
      rolledBackAt: new Date().toLocaleString('zh-CN', { hour12: false }),
      rolledBackBy: '当前审批/管理员',
      rollbackReason: reason,
    };
    mergeRecordsStore = mergeRecordsStore.map((r) => (r.id === id ? updated : r));
    return updated;
  },

  // TODO(API): GET /api/v1/formal-projects/governance/overview 查询四类异常计收治理计数与分栏列表（按组织 Scope 过滤）
  async getGovernanceOverview(filter: {
    keyword?: string;
    province?: string;
  }): Promise<GovernanceOverviewResponse> {
    const q = (filter.keyword ?? '').trim().toLowerCase();
    const prov = filter.province ?? '';
    const matchText = (...parts: string[]) => !q || parts.some((p) => p.toLowerCase().includes(q));

    const invalidBizNos = governanceStore.invalidBizNos.filter(
      (i) =>
        (!prov || i.province === prov) &&
        matchText(i.revenueEntryId, i.projectName, i.rawBizNo, i.productName),
    );
    const missingProvinces = governanceStore.missingProvinces.filter(
      (i) => !prov && matchText(i.revenueEntryId, i.refNo, i.projectName, i.sourceOrg),
    );
    const attributionConflicts = governanceStore.attributionConflicts.filter(
      (i) =>
        (!prov || i.currentProvince === prov || i.distinctProvinces.includes(prov)) &&
        matchText(i.refNo, i.projectName, i.currentProvince),
    );
    const negativeNets = governanceStore.negativeNets.filter(
      (i) => (!prov || i.province === prov) && matchText(i.refNo, i.projectName, i.province),
    );

    return {
      counts: {
        INVALID_BIZ_NO: governanceStore.invalidBizNos.length,
        MISSING_PROVINCE: governanceStore.missingProvinces.length,
        ATTRIBUTION_CONFLICT: governanceStore.attributionConflicts.length,
        NEGATIVE_NET: governanceStore.negativeNets.length,
      },
      lastBackfill: governanceStore.lastBackfill,
      invalidBizNos,
      missingProvinces,
      attributionConflicts,
      negativeNets,
    };
  },

  // TODO(API): POST /api/v1/formal-projects/governance/invalid-biz-no/{entryId}/fix 补录网络化业务号并触发幂等同步
  async fixInvalidBizNo(id: string, bizNo: string): Promise<void> {
    if (!bizNo.trim() || bizNo.trim().length > 100) {
      throw new Error('网络化业务号码不能为空且长度不能超过 100 字符');
    }
    governanceStore = {
      ...governanceStore,
      invalidBizNos: governanceStore.invalidBizNos.filter((i) => i.id !== id),
    };
  },

  // TODO(API): POST /api/v1/formal-projects/governance/missing-province/{entryId}/fix 补录归属省分并触发回填同步
  async fixMissingProvince(id: string, provinceId: string): Promise<void> {
    if (!provinceId) throw new Error('请选择有效的归属省分');
    governanceStore = {
      ...governanceStore,
      missingProvinces: governanceStore.missingProvinces.filter((i) => i.id !== id),
    };
  },

  // TODO(API): POST /api/v1/formal-projects/governance/attribution-conflict/{projectId}/resolve 人工确认归属省分并解除冲突标记
  async resolveAttributionConflict(id: string, provinceId: string): Promise<void> {
    if (!provinceId) throw new Error('请选择确认后的目标归属省分');
    governanceStore = {
      ...governanceStore,
      attributionConflicts: governanceStore.attributionConflicts.filter((i) => i.id !== id),
    };
  },

  // TODO(API): POST /api/v1/formal-projects/governance/negative-net/{projectId}/recalculate 触发负净额项目幂等重算
  async recalculateNegativeNet(id: string): Promise<void> {
    governanceStore = {
      ...governanceStore,
      negativeNets: governanceStore.negativeNets.filter((i) => i.id !== id),
    };
  },

  // TODO(API): POST /api/v1/formal-projects/governance/backfill 仅 SYSTEM_ADMIN 触发全量回填重算
  async triggerFullBackfill(): Promise<GovernanceOverviewResponse['lastBackfill']> {
    const next = {
      executedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
      operatorName: '系统管理员',
      status: 'SUCCESS' as const,
      summary: '已完成全量回填重算：扫描 420 个正式项目，更新 3 笔补录计收，0 笔失败',
    };
    governanceStore = {
      ...governanceStore,
      lastBackfill: next,
    };
    return next;
  },
};
