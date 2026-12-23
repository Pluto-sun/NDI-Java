// TODO(API): 替换为包 1 正式项目真实后端接口（/api/v1/formal-projects/*）
// 本文件为独立、可一键替换的本地 mock 适配层，严禁反向污染现有真实业务 API。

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
  completionRate: number;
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

export const FORMAL_PROJECT_PROVINCES = [
  '广东',
  '浙江',
  '江苏',
  '山东',
  '四川',
  '湖北',
  '河南',
  '安徽',
  '北京',
  '上海',
] as const;

export const FORMAL_PROJECT_INDUSTRIES = [
  'P01 能源电力',
  'P02 石油化工',
  'P03 电子信息',
  'P04 轻工纺织',
  'P05 采矿冶金',
  'P06 汽车制造',
  'P07 装备制造',
  'P08 钢铁材料',
  'P09 其他工业',
] as const;

const mockStore: FormalProjectItem[] = [
  {
    id: 'PRJ-2026-001',
    unifiedName: '佛山智慧家电5G全连接工厂一期',
    nameLocked: true,
    refType: 'CONTRACT',
    refNo: 'CT-2026-0081',
    sourceOrg: '广东联通佛山分公司',
    sourceProvince: '广东',
    province: '广东',
    city: '佛山市',
    customerName: '广东美的智能制造有限公司',
    owner: '陈志明',
    industry: 'P03 电子信息',
    scenario: '产线AI质检与设备互联',
    signEntity: '中国联合网络通信有限公司广东省分公司',
    signDate: '2026-03-18',
    contractName: '美的佛山基地工业互联网平台及专网建设合同',
    reportName: '佛山智慧家电5G全连接工厂一期',
    revenueName: '美的佛山5G专网与格物平台计收项',
    opportunityName: '佛山家电5G全连接工厂商机',
    opportunityId: 'OPP-2026-101',
    contractAmount: 1280,
    products: { net5g: 480, gewu: 520, bigData: 160, wangwu: 0 },
    revenueTotal: 640,
    revenueStatus: '计收中',
    benchmark: true,
    pendingApproval: false,
  },
  {
    id: 'PRJ-2026-002',
    unifiedName: '宁波石化园区工业专网覆盖项目',
    nameLocked: false,
    refType: 'BIZ',
    refNo: 'BIZ-ZJ-20260412',
    sourceOrg: '浙江联通宁波分公司',
    sourceProvince: '浙江',
    province: '浙江',
    city: '宁波市',
    customerName: '镇海炼化新能源科技有限公司',
    owner: '周海涛',
    industry: 'P02 石油化工',
    scenario: '化工园区5G专网安全巡检',
    signEntity: '中国联通浙江省分公司',
    signDate: '2026-04-09',
    contractName: '',
    reportName: '',
    revenueName: '宁波石化园区工业专网覆盖项目',
    opportunityName: '镇海炼化5G专网覆盖商机',
    opportunityId: 'OPP-2026-102',
    contractAmount: 860,
    products: { net5g: 860, gewu: 0, bigData: 0, wangwu: 0 },
    revenueTotal: 0,
    revenueStatus: '未计收',
    benchmark: false,
    pendingApproval: true,
  },
  {
    id: 'PRJ-2026-003',
    unifiedName: '苏州新能源汽车装备万悟智能体平台',
    nameLocked: false,
    refType: 'CONTRACT',
    refNo: 'CT-2026-0115',
    sourceOrg: '联通数科华东分部',
    sourceProvince: '上海',
    province: '江苏',
    city: '苏州市',
    customerName: '苏州汇川联合动力系统有限公司',
    owner: '林晓燕',
    industry: 'P06 汽车制造',
    scenario: '工艺参数大模型与排产优化',
    signEntity: '联通数字科技有限公司',
    signDate: '2026-02-25',
    contractName: '苏州汇川万悟工业智能体与大数据底座项目合同',
    reportName: '苏州新能源汽车装备万悟智能体平台',
    revenueName: '汇川联合动力智能体计收项目',
    opportunityName: '苏州新能源装备智能体商机',
    opportunityId: 'OPP-2026-101',
    contractAmount: 2150,
    products: { net5g: 0, gewu: 450, bigData: 500, wangwu: 1050 },
    revenueTotal: 2000,
    revenueStatus: '已完成',
    benchmark: true,
    pendingApproval: false,
  },
  {
    id: 'PRJ-2026-004',
    unifiedName: '青岛海尔工业大数据治理二期',
    nameLocked: true,
    refType: 'CONTRACT',
    refNo: 'CT-2026-0142',
    sourceOrg: '山东联通青岛分公司',
    sourceProvince: '山东',
    province: '山东',
    city: '青岛市',
    customerName: '青岛海尔智家股份有限公司',
    owner: '王建国',
    industry: 'P04 轻工纺织',
    scenario: '跨厂区质量与能耗数据治理',
    signEntity: '中国联通山东省分公司',
    signDate: '2026-05-11',
    contractName: '海尔智家工业大数据平台扩容合同',
    reportName: '',
    revenueName: '海尔智家大数据二期计收项',
    opportunityName: '',
    opportunityId: '',
    contractAmount: 940,
    products: { net5g: 0, gewu: 320, bigData: 580, wangwu: 0 },
    revenueTotal: 315,
    revenueStatus: '计收中',
    benchmark: false,
    pendingApproval: false,
  },
  {
    id: 'PRJ-2026-005',
    unifiedName: '宜宾动力电池园区5G专网二期',
    nameLocked: false,
    refType: 'BIZ',
    refNo: 'BIZ-SC-20260588',
    sourceOrg: '四川联通宜宾分公司',
    sourceProvince: '四川',
    province: '四川',
    city: '宜宾市',
    customerName: '四川时代新能源科技有限公司',
    owner: '张宇航',
    industry: 'P01 能源电力',
    scenario: 'AGV集群调度与低时延专网',
    signEntity: '中国联通四川省分公司',
    signDate: '2026-06-03',
    contractName: '',
    reportName: '',
    revenueName: '',
    opportunityName: '四川时代动力电池5G专网商机',
    opportunityId: 'OPP-2026-105',
    contractAmount: 1520,
    products: { net5g: 1380, gewu: 140, bigData: 0, wangwu: 0 },
    revenueTotal: 0,
    revenueStatus: '未计收',
    benchmark: true,
    pendingApproval: false,
  },
];

export function sumFourProducts(p: ProductSignedAmounts): number {
  return Number((p.net5g + p.gewu + p.bigData + p.wangwu).toFixed(2));
}

export const formalProjectsMockApi = {
  // TODO(API): GET /api/v1/formal-projects/national-kpis
  async getNationalKpis(): Promise<FormalProjectNationalKpi> {
    return {
      year: 2026,
      projectCount: 128,
      contractTotal: 46820.5,
      fourProductTotal: 38940.0,
      productBreakdown: { net5g: 15240.0, gewu: 11850.0, bigData: 6420.0, wangwu: 5430.0 },
      revenueTotal: 14265.8,
      completionRate: 36.6,
    };
  },

  // TODO(API): GET /api/v1/formal-projects
  async list(filter: FormalProjectFilter): Promise<FormalProjectItem[]> {
    return mockStore.filter((item) => {
      if (filter.keyword) {
        const kw = filter.keyword.trim().toLowerCase();
        const hay =
          `${item.unifiedName} ${item.refNo} ${item.customerName} ${item.sourceOrg} ${item.sourceProvince}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      if (filter.revenueStatus && item.revenueStatus !== filter.revenueStatus) return false;
      if (filter.signYear && !item.signDate.startsWith(filter.signYear)) return false;
      if (filter.province && item.province !== filter.province) return false;
      if (filter.industry && item.industry !== filter.industry) return false;
      if (filter.benchmark === 'true' && !item.benchmark) return false;
      if (filter.benchmark === 'false' && item.benchmark) return false;
      return true;
    });
  },

  // TODO(API): GET /api/v1/formal-projects/:id
  async detail(id: string): Promise<FormalProjectItem | null> {
    return mockStore.find((item) => item.id === id) ?? null;
  },

  // TODO(API): POST /api/v1/formal-projects/check-conflict
  findConflict(refType: RefType, refNo: string): FormalProjectItem | null {
    return (
      mockStore.find(
        (item) => item.refType === refType && item.refNo.toLowerCase() === refNo.toLowerCase(),
      ) ?? null
    );
  },

  // TODO(API): POST /api/v1/formal-projects
  async save(
    payload: Omit<
      FormalProjectItem,
      'id' | 'nameLocked' | 'revenueTotal' | 'revenueStatus' | 'benchmark' | 'pendingApproval'
    >,
    overwriteExistingId?: string,
  ): Promise<FormalProjectItem> {
    if (overwriteExistingId) {
      const target = mockStore.find((item) => item.id === overwriteExistingId);
      if (target) {
        Object.assign(target, payload);
        return target;
      }
    }
    const created: FormalProjectItem = {
      ...payload,
      id: `PRJ-2026-${String(mockStore.length + 1).padStart(3, '0')}`,
      nameLocked: false,
      revenueTotal: 0,
      revenueStatus: '未计收',
      benchmark: false,
      pendingApproval: false,
    };
    mockStore.unshift(created);
    return created;
  },

  // TODO(API): PATCH /api/v1/formal-projects/:id/unified-name
  async lockUnifiedName(id: string, unifiedName: string): Promise<FormalProjectItem | null> {
    const target = mockStore.find((item) => item.id === id);
    if (!target) return null;
    target.unifiedName = unifiedName;
    target.nameLocked = true;
    return { ...target };
  },

  // TODO(API): POST /api/v1/formal-projects/batch-delete
  async batchSoftDelete(ids: string[]): Promise<{ count: number }> {
    const set = new Set(ids);
    for (let i = mockStore.length - 1; i >= 0; i--) {
      if (set.has(mockStore[i].id)) mockStore.splice(i, 1);
    }
    return { count: ids.length };
  },

  getAllSync(): FormalProjectItem[] {
    return mockStore;
  },
};
