// TODO(API): 替换为迁移后的商机管理接口（/api/v1/opportunities/*）及转正式项目接口
// 独立、可一键替换的本地 mock 适配层，不污染既有 shared/projects/api.ts。

export type OpportunityStage = '方案交流' | '招投标' | '已转签约' | '已签约（旧）' | '已终止';
export type SigningSubject = 'PROVINCE_SIGN' | 'DS_SIGN';
export type OpportunityCategoryCode = 'NETWORK' | 'GEWU' | 'BIG_DATA' | 'WANGWU';

export const OPPORTUNITY_STAGES: OpportunityStage[] = [
  '方案交流',
  '招投标',
  '已转签约',
  '已签约（旧）',
  '已终止',
];

export const INDUSTRY_PRODUCT_OPTIONS = [
  '能源版',
  '化工版',
  '电子版',
  '轻工版',
  '矿山版',
  '汽车版',
  '装备版',
  '钢铁版',
  '其他',
] as const;

export const OPPORTUNITY_CATEGORY_META: {
  code: OpportunityCategoryCode;
  label: string;
  short: string;
}[] = [
  { code: 'NETWORK', label: '5G工业专网', short: '5G' },
  { code: 'GEWU', label: '格物工业互联网平台', short: '格物' },
  { code: 'BIG_DATA', label: '工业大数据平台', short: '大数据' },
  { code: 'WANGWU', label: '万悟工业智能体平台', short: '万悟' },
];

export const OPPORTUNITY_SCENARIOS = [
  '产线AI质检与设备互联',
  '化工园区5G专网安全巡检',
  '晶圆缺陷视觉大模型检测',
  '井下5G专网与采掘面远程控制',
  '焊装机器人数据采集与预测性维护',
  '工艺参数大模型与排产优化',
] as const;

export interface OpportunityPerson {
  name: string;
  role: string;
  org: string;
  phone?: string;
}

export interface OpportunityProgressItem {
  id: string;
  progressDate: string;
  occurredAt: string;
  progressContent: string;
  nextAction: string;
  ownerName: string;
  dueDate?: string;
}

export interface OpportunityMilestoneItem {
  id: string;
  occurredAt: string;
  stage: OpportunityStage;
  description: string;
}

export interface OpportunityDocumentItem {
  id: string;
  fileName: string;
  docType: string;
  uploadedBy: string;
  uploadedAt: string;
  sizeLabel: string;
}

export interface OpportunityApprovalItem {
  id: string;
  type: string;
  applicant: string;
  submittedAt: string;
  status: '已通过' | '待审批' | '已退回';
  comment: string;
}

export interface OpportunityAuditItem {
  id: string;
  time: string;
  actor: string;
  action: string;
  detail: string;
}

export interface OpportunityInactivityAuditItem {
  id: string;
  time: string;
  level: string;
  status: string;
  note: string;
}

export interface OpportunityItem {
  id: string;
  code: string;
  name: string;
  customerName: string;
  province: string;
  city: string;
  collaborationProvince: string;
  stage: OpportunityStage;
  signingSubject: SigningSubject;
  categories: OpportunityCategoryCode[];
  industry: string;
  industryProduct: string;
  scenarios: string[];
  customerNeed: string;
  remark: string;
  opportunityDate: string;
  attributionMonth: string;
  plannedBidMonth: string;
  estAmount: number;
  estProducts: { net5g: number; gewu: number; bigData: number; wangwu: number };
  owners: OpportunityPerson[];
  supportExpert: string;
  benchmark: boolean;
  linkedProjectIds: string[];
  stopSupervision: boolean;
  versionNo: number;
  updatedAt: string;
  progress: OpportunityProgressItem[];
  milestones: OpportunityMilestoneItem[];
  documents: OpportunityDocumentItem[];
  approvals: OpportunityApprovalItem[];
  operationAudits: OpportunityAuditItem[];
  inactivityAudits: OpportunityInactivityAuditItem[];
}

export interface OpportunityNationalKpi {
  total: { count: number; amount: number };
  network: { count: number; amount: number };
  digital: { count: number; amount: number };
  intelligent: { count: number; amount: number };
  stageRows: {
    stage: OpportunityStage;
    network: { count: number; amount: number };
    gewu: { count: number; amount: number };
    bigData: { count: number; amount: number };
    wangwu: { count: number; amount: number };
  }[];
}

export interface OpportunityFilter {
  keyword?: string;
  code?: string;
  stageMode?: 'active' | 'all';
  stage?: string;
  signingSubject?: string;
  province?: string;
  city?: string;
  category?: string;
  industry?: string;
  industryProduct?: string;
  benchmark?: string;
  owner?: string;
}

const oppStore: OpportunityItem[] = [
  {
    id: 'OPP-2026-101',
    code: 'OPP-GD-2026-101',
    name: '佛山家电5G全连接工厂商机',
    customerName: '广东美的智能制造有限公司',
    province: '广东',
    city: '佛山市',
    collaborationProvince: '江苏',
    stage: '已转签约',
    signingSubject: 'PROVINCE_SIGN',
    categories: ['NETWORK', 'GEWU', 'BIG_DATA'],
    industry: 'P03 电子信息',
    industryProduct: '电子版',
    scenarios: ['产线AI质检与设备互联'],
    customerNeed: '建设多厂区5G工业专网及格物设备接入平台，打通产线AI质检闭环。',
    remark: '集团重点跟进项目，已拆分为两份正式合同落地。',
    opportunityDate: '2026-01-12',
    attributionMonth: '2026-01',
    plannedBidMonth: '2026-03',
    estAmount: 1350,
    estProducts: { net5g: 500, gewu: 550, bigData: 180, wangwu: 0 },
    owners: [
      { name: '陈志明', role: '主负责人', org: '广东联通佛山分公司', phone: '186****1021' },
      { name: '林晓燕', role: '数科方案协同', org: '联通数科华南分部', phone: '186****3308' },
    ],
    supportExpert: '周明远（工业互联网架构师）',
    benchmark: true,
    linkedProjectIds: ['PRJ-2026-001', 'PRJ-2026-003'],
    stopSupervision: true,
    versionNo: 5,
    updatedAt: '2026-03-20 14:35',
    progress: [
      {
        id: 'PRG-101-2',
        progressDate: '2026-03-18',
        occurredAt: '2026-03-18 16:20',
        progressContent: '客户完成评标定标并签署一期合同，已发起转正式项目并同步合同编号。',
        nextAction: '跟进二期大数据扩容子合同签约。',
        ownerName: '陈志明',
        dueDate: '2026-04-15',
      },
      {
        id: 'PRG-101-1',
        progressDate: '2026-02-10',
        occurredAt: '2026-02-10 10:05',
        progressContent: '完成美的佛山基地5G专网现场工勘与格物网关POC验证，性能达标。',
        nextAction: '提交招投标技术应答文件及报价清单。',
        ownerName: '林晓燕',
        dueDate: '2026-03-05',
      },
    ],
    milestones: [
      {
        id: 'MS-101-3',
        occurredAt: '2026-03-18 17:00',
        stage: '已转签约',
        description: '审批通过，已关联 2 个正式项目，停止不活跃督办。',
      },
      {
        id: 'MS-101-2',
        occurredAt: '2026-02-22 11:10',
        stage: '招投标',
        description: '客户发布正式招标公告，进入应标阶段。',
      },
      {
        id: 'MS-101-1',
        occurredAt: '2026-01-12 09:30',
        stage: '方案交流',
        description: '新建商机并完成初次高层对接。',
      },
    ],
    documents: [
      {
        id: 'DOC-101-1',
        fileName: '美的佛山5G全连接工厂技术方案V2.3.pdf',
        docType: '技术方案',
        uploadedBy: '林晓燕',
        uploadedAt: '2026-02-14 15:12',
        sizeLabel: '8.4 MB',
      },
      {
        id: 'DOC-101-2',
        fileName: '中标通知书-CT-2026-0081.pdf',
        docType: '中标/签约佐证',
        uploadedBy: '陈志明',
        uploadedAt: '2026-03-18 16:40',
        sizeLabel: '1.9 MB',
      },
    ],
    approvals: [
      {
        id: 'APR-101-2',
        type: '商机转正式项目',
        applicant: '陈志明',
        submittedAt: '2026-03-18 16:45',
        status: '已通过',
        comment: '合同编号 CT-2026-0081 核验无误，同意转正式项目。',
      },
      {
        id: 'APR-101-1',
        type: '阶段推进（方案交流 → 招投标）',
        applicant: '陈志明',
        submittedAt: '2026-02-21 18:00',
        status: '已通过',
        comment: '招标文件佐证齐全，同意推进。',
      },
    ],
    operationAudits: [
      {
        id: 'AUD-101-2',
        time: '2026-03-18 17:00',
        actor: '集团审核员',
        action: '转正式项目通过',
        detail: '关联正式项目 PRJ-2026-001，阶段更新为「已转签约」。',
      },
      {
        id: 'AUD-101-1',
        time: '2026-01-12 09:30',
        actor: '陈志明',
        action: '新建商机',
        detail: '归属广东/佛山市，预计总金额 1,350 万元，行业版产品：电子版。',
      },
    ],
    inactivityAudits: [
      {
        id: 'INA-101-1',
        time: '2026-03-18 17:00',
        level: '督办终止',
        status: '已停止',
        note: '商机已进入「已转签约」阶段，自动停止不活跃督办。',
      },
    ],
  },
  {
    id: 'OPP-2026-102',
    code: 'OPP-ZJ-2026-102',
    name: '镇海炼化5G专网覆盖商机',
    customerName: '镇海炼化新能源科技有限公司',
    province: '浙江',
    city: '宁波市',
    collaborationProvince: '',
    stage: '招投标',
    signingSubject: 'PROVINCE_SIGN',
    categories: ['NETWORK'],
    industry: 'P02 石油化工',
    industryProduct: '化工版',
    scenarios: ['化工园区5G专网安全巡检'],
    customerNeed: '全厂区防爆基站部署与高可靠专网SLA保障，满足安全巡检机器人低时延接入。',
    remark: '预计下月中旬完成二期标段开标。',
    opportunityDate: '2026-02-05',
    attributionMonth: '2026-02',
    plannedBidMonth: '2026-05',
    estAmount: 920,
    estProducts: { net5g: 920, gewu: 0, bigData: 0, wangwu: 0 },
    owners: [{ name: '周海涛', role: '主负责人', org: '浙江联通宁波分公司', phone: '186****2214' }],
    supportExpert: '赵启明（5G专网规划专家）',
    benchmark: false,
    linkedProjectIds: ['PRJ-2026-002'],
    stopSupervision: false,
    versionNo: 3,
    updatedAt: '2026-04-12 11:20',
    progress: [
      {
        id: 'PRG-102-1',
        progressDate: '2026-04-10',
        occurredAt: '2026-04-10 14:15',
        progressContent: '已完成一期业务编号签约并转出正式项目，二期防爆专网进入招投标答疑。',
        nextAction: '提交二期报价澄清并锁定防爆设备供货周期。',
        ownerName: '周海涛',
        dueDate: '2026-05-12',
      },
    ],
    milestones: [
      {
        id: 'MS-102-2',
        occurredAt: '2026-03-15 10:00',
        stage: '招投标',
        description: '完成技术规范书冻结，进入招标评审。',
      },
      {
        id: 'MS-102-1',
        occurredAt: '2026-02-05 15:20',
        stage: '方案交流',
        description: '省市联合拜访镇海炼化信息部。',
      },
    ],
    documents: [
      {
        id: 'DOC-102-1',
        fileName: '镇海炼化防爆5G专网覆盖设计书.pdf',
        docType: '技术方案',
        uploadedBy: '周海涛',
        uploadedAt: '2026-03-10 09:42',
        sizeLabel: '5.2 MB',
      },
    ],
    approvals: [
      {
        id: 'APR-102-1',
        type: '阶段推进（方案交流 → 招投标）',
        applicant: '周海涛',
        submittedAt: '2026-03-14 17:10',
        status: '已通过',
        comment: '同意推进至招投标阶段。',
      },
    ],
    operationAudits: [
      {
        id: 'AUD-102-1',
        time: '2026-04-10 14:15',
        actor: '周海涛',
        action: '追加商机进展',
        detail: '更新二期防爆专网招投标答疑情况。',
      },
    ],
    inactivityAudits: [
      {
        id: 'INA-102-1',
        time: '2026-03-28 09:00',
        level: '常规提醒',
        status: '已响应',
        note: '距上次更新满14天，负责人已补充最新进展。',
      },
    ],
  },
  {
    id: 'OPP-2026-103',
    code: 'OPP-HB-2026-103',
    name: '武汉光谷半导体智能检测商机',
    customerName: '武汉长江存储科技有限责任公司',
    province: '湖北',
    city: '武汉市',
    collaborationProvince: '广东',
    stage: '方案交流',
    signingSubject: 'DS_SIGN',
    categories: ['NETWORK', 'GEWU', 'BIG_DATA', 'WANGWU'],
    industry: 'P03 电子信息',
    industryProduct: '电子版',
    scenarios: ['晶圆缺陷视觉大模型检测'],
    customerNeed: '私有化部署万悟工业智能体与大数据质检闭环，实现晶圆良率实时分析。',
    remark: '数科牵头方案设计，需持续跟进POC评测结果。',
    opportunityDate: '2026-03-08',
    attributionMonth: '2026-03',
    plannedBidMonth: '2026-07',
    estAmount: 1860,
    estProducts: { net5g: 200, gewu: 360, bigData: 450, wangwu: 850 },
    owners: [
      { name: '刘思远', role: '主负责人', org: '湖北联通武汉分公司', phone: '186****8812' },
      { name: '沈佳宁', role: '智能体方案负责人', org: '联通数科工业BU', phone: '186****9904' },
    ],
    supportExpert: '孙志强（万悟大模型首席专家）',
    benchmark: false,
    linkedProjectIds: [],
    stopSupervision: false,
    versionNo: 2,
    updatedAt: '2026-05-16 17:45',
    progress: [
      {
        id: 'PRG-103-1',
        progressDate: '2026-05-15',
        occurredAt: '2026-05-15 17:30',
        progressContent: '万悟视觉检测POC在客户测试环境上线，缺陷检出率达到 99.3%。',
        nextAction: '5月底汇报POC验收报告，推动客户立项招标。',
        ownerName: '刘思远',
        dueDate: '2026-05-30',
      },
    ],
    milestones: [
      {
        id: 'MS-103-1',
        occurredAt: '2026-03-08 10:15',
        stage: '方案交流',
        description: '完成商机立项与客户技术团队首轮交流。',
      },
    ],
    documents: [
      {
        id: 'DOC-103-1',
        fileName: '晶圆视觉大模型POC测试方案.pptx',
        docType: 'POC材料',
        uploadedBy: '沈佳宁',
        uploadedAt: '2026-04-28 11:05',
        sizeLabel: '12.6 MB',
      },
    ],
    approvals: [],
    operationAudits: [
      {
        id: 'AUD-103-1',
        time: '2026-05-15 17:30',
        actor: '刘思远',
        action: '追加商机进展',
        detail: '记录POC检出率 99.3% 阶段成果。',
      },
    ],
    inactivityAudits: [],
  },
  {
    id: 'OPP-2026-104',
    code: 'OPP-SD-2026-104',
    name: '淄博智能矿山无人驾驶调度（存量迁移）',
    customerName: '山东能源集团淄博矿业有限公司',
    province: '山东',
    city: '淄博市',
    collaborationProvince: '',
    stage: '已签约（旧）',
    signingSubject: 'PROVINCE_SIGN',
    categories: ['NETWORK', 'GEWU'],
    industry: 'P05 采矿冶金',
    industryProduct: '矿山版',
    scenarios: ['井下5G专网与采掘面远程控制'],
    customerNeed: '历史已签约待补齐正式合同编号并转正式项目纳管。',
    remark: '存量迁移状态，支持一键补录编号转正式项目。',
    opportunityDate: '2025-11-18',
    attributionMonth: '2025-11',
    plannedBidMonth: '2025-12',
    estAmount: 1120,
    estProducts: { net5g: 720, gewu: 400, bigData: 0, wangwu: 0 },
    owners: [{ name: '王建国', role: '主负责人', org: '山东联通淄博分公司', phone: '186****4419' }],
    supportExpert: '马文博（矿山军团专家）',
    benchmark: true,
    linkedProjectIds: [],
    stopSupervision: false,
    versionNo: 4,
    updatedAt: '2026-01-10 09:15',
    progress: [
      {
        id: 'PRG-104-1',
        progressDate: '2026-01-08',
        occurredAt: '2026-01-08 16:00',
        progressContent: '存量已签约商机完成历史数据核对，待补录正式合同编号转正式项目。',
        nextAction: '核实纸质合同归档编号后发起转正式项目。',
        ownerName: '王建国',
        dueDate: '2026-06-15',
      },
    ],
    milestones: [
      {
        id: 'MS-104-1',
        occurredAt: '2026-01-08 16:00',
        stage: '已签约（旧）',
        description: '存量「已签约」商机平滑迁移至「已签约（旧）」。',
      },
    ],
    documents: [],
    approvals: [],
    operationAudits: [
      {
        id: 'AUD-104-1',
        time: '2026-01-08 16:00',
        actor: '系统迁移',
        action: '存量阶段映射',
        detail: '原「已签约」阶段保留为「已签约（旧）」。',
      },
    ],
    inactivityAudits: [],
  },
  {
    id: 'OPP-2026-105',
    code: 'OPP-AH-2026-105',
    name: '芜湖奇瑞焊装车间柔性产线商机',
    customerName: '奇瑞汽车股份有限公司',
    province: '安徽',
    city: '芜湖市',
    collaborationProvince: '浙江',
    stage: '招投标',
    signingSubject: 'DS_SIGN',
    categories: ['NETWORK', 'GEWU', 'BIG_DATA', 'WANGWU'],
    industry: 'P06 汽车制造',
    industryProduct: '汽车版',
    scenarios: ['焊装机器人数据采集与预测性维护'],
    customerNeed: '部署格物平台边缘网关及设备健康预测模型，降低非计划停机率。',
    remark: '多标段推进中，已有一期专网子项转为正式项目。',
    opportunityDate: '2026-02-20',
    attributionMonth: '2026-02',
    plannedBidMonth: '2026-06',
    estAmount: 1450,
    estProducts: { net5g: 350, gewu: 650, bigData: 250, wangwu: 200 },
    owners: [{ name: '张宇航', role: '主负责人', org: '安徽联通芜湖分公司', phone: '186****6620' }],
    supportExpert: '陈立新（汽车制造行业总监）',
    benchmark: false,
    linkedProjectIds: ['PRJ-2026-005'],
    stopSupervision: false,
    versionNo: 3,
    updatedAt: '2026-05-19 10:05',
    progress: [
      {
        id: 'PRG-105-1',
        progressDate: '2026-05-18',
        occurredAt: '2026-05-18 15:20',
        progressContent: '完成奇瑞焊装二车间技术标应答评审，格物边缘网关方案获客户认可。',
        nextAction: '准备商务报价澄清与二轮谈判。',
        ownerName: '张宇航',
        dueDate: '2026-06-10',
      },
    ],
    milestones: [
      {
        id: 'MS-105-2',
        occurredAt: '2026-04-20 14:00',
        stage: '招投标',
        description: '进入正式招标阶段。',
      },
      {
        id: 'MS-105-1',
        occurredAt: '2026-02-20 11:00',
        stage: '方案交流',
        description: '完成客户需求调研与方案初稿输出。',
      },
    ],
    documents: [
      {
        id: 'DOC-105-1',
        fileName: '奇瑞焊装车间柔性产线格物方案.pdf',
        docType: '技术方案',
        uploadedBy: '张宇航',
        uploadedAt: '2026-04-12 16:22',
        sizeLabel: '6.8 MB',
      },
    ],
    approvals: [],
    operationAudits: [
      {
        id: 'AUD-105-1',
        time: '2026-05-18 15:20',
        actor: '张宇航',
        action: '追加商机进展',
        detail: '记录焊装二车间技术标应答评审情况。',
      },
    ],
    inactivityAudits: [],
  },
  {
    id: 'OPP-2026-106',
    code: 'OPP-HN-2026-106',
    name: '郑州钢铁烧结机能耗优化商机',
    customerName: '河南安阳钢铁集团有限公司',
    province: '河南',
    city: '郑州市',
    collaborationProvince: '',
    stage: '已终止',
    signingSubject: 'PROVINCE_SIGN',
    categories: ['GEWU', 'BIG_DATA'],
    industry: 'P08 钢铁材料',
    industryProduct: '钢铁版',
    scenarios: ['工艺参数大模型与排产优化'],
    customerNeed: '客户年度预算暂缓，本商机终止归档。',
    remark: '后续若客户重启预算可重新立项。',
    opportunityDate: '2026-01-19',
    attributionMonth: '2026-01',
    plannedBidMonth: '2026-04',
    estAmount: 680,
    estProducts: { net5g: 0, gewu: 380, bigData: 300, wangwu: 0 },
    owners: [{ name: '李明轩', role: '主负责人', org: '河南联通政企部', phone: '186****5103' }],
    supportExpert: '周明远（工业互联网架构师）',
    benchmark: false,
    linkedProjectIds: [],
    stopSupervision: true,
    versionNo: 2,
    updatedAt: '2026-04-02 18:00',
    progress: [
      {
        id: 'PRG-106-1',
        progressDate: '2026-04-02',
        occurredAt: '2026-04-02 18:00',
        progressContent: '客户通知年度技改预算削减，商机经审批终止。',
        nextAction: '归档材料，保持季度回访。',
        ownerName: '李明轩',
      },
    ],
    milestones: [
      {
        id: 'MS-106-2',
        occurredAt: '2026-04-02 18:00',
        stage: '已终止',
        description: '客户预算暂缓，审批终止并停止督办。',
      },
      {
        id: 'MS-106-1',
        occurredAt: '2026-01-19 09:00',
        stage: '方案交流',
        description: '立项并开展烧结机能耗摸底。',
      },
    ],
    documents: [],
    approvals: [
      {
        id: 'APR-106-1',
        type: '商机终止审批',
        applicant: '李明轩',
        submittedAt: '2026-04-01 14:20',
        status: '已通过',
        comment: '情况属实，同意终止归档。',
      },
    ],
    operationAudits: [
      {
        id: 'AUD-106-1',
        time: '2026-04-02 18:00',
        actor: '集团审核员',
        action: '商机终止',
        detail: '阶段变更为「已终止」，历史进展转为只读。',
      },
    ],
    inactivityAudits: [
      {
        id: 'INA-106-1',
        time: '2026-04-02 18:00',
        level: '督办终止',
        status: '已停止',
        note: '商机已终止，自动停止不活跃督办。',
      },
    ],
  },
];

export const opportunitiesMockApi = {
  // TODO(API): GET /api/v1/opportunities/national-summary（移除待计收，补已签约（旧））
  async getNationalKpis(): Promise<OpportunityNationalKpi> {
    return {
      total: { count: 246, amount: 89420.0 },
      network: { count: 138, amount: 34260.0 },
      digital: { count: 112, amount: 36840.0 },
      intelligent: { count: 64, amount: 18320.0 },
      stageRows: [
        {
          stage: '方案交流',
          network: { count: 52, amount: 12400 },
          gewu: { count: 44, amount: 9800 },
          bigData: { count: 28, amount: 5200 },
          wangwu: { count: 31, amount: 8900 },
        },
        {
          stage: '招投标',
          network: { count: 39, amount: 9650 },
          gewu: { count: 32, amount: 7420 },
          bigData: { count: 19, amount: 4100 },
          wangwu: { count: 18, amount: 5420 },
        },
        {
          stage: '已转签约',
          network: { count: 28, amount: 7810 },
          gewu: { count: 22, amount: 5120 },
          bigData: { count: 14, amount: 2680 },
          wangwu: { count: 10, amount: 3100 },
        },
        {
          stage: '已签约（旧）',
          network: { count: 12, amount: 3120 },
          gewu: { count: 9, amount: 1620 },
          bigData: { count: 5, amount: 820 },
          wangwu: { count: 3, amount: 620 },
        },
        {
          stage: '已终止',
          network: { count: 7, amount: 1280 },
          gewu: { count: 5, amount: 720 },
          bigData: { count: 3, amount: 360 },
          wangwu: { count: 2, amount: 280 },
        },
      ],
    };
  },

  // TODO(API): GET /api/v1/opportunities
  async list(filter: OpportunityFilter): Promise<OpportunityItem[]> {
    return oppStore.filter((o) => {
      if (filter.keyword) {
        const kw = filter.keyword.trim().toLowerCase();
        const hay = `${o.name} ${o.code} ${o.customerName} ${o.industryProduct}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      if (filter.code) {
        if (!o.code.toLowerCase().includes(filter.code.trim().toLowerCase())) return false;
      }
      if (filter.stage) {
        if (o.stage !== filter.stage) return false;
      } else if ((filter.stageMode ?? 'active') === 'active') {
        if (o.stage !== '方案交流' && o.stage !== '招投标') return false;
      }
      if (filter.signingSubject && o.signingSubject !== filter.signingSubject) return false;
      if (filter.province && o.province !== filter.province) return false;
      if (filter.city && !o.city.includes(filter.city.trim())) return false;
      if (filter.category && !o.categories.includes(filter.category as OpportunityCategoryCode)) {
        return false;
      }
      if (filter.industry && o.industry !== filter.industry) return false;
      if (filter.industryProduct && o.industryProduct !== filter.industryProduct) return false;
      if (filter.benchmark === 'true' && !o.benchmark) return false;
      if (filter.benchmark === 'false' && o.benchmark) return false;
      if (filter.owner) {
        const kw = filter.owner.trim().toLowerCase();
        if (!o.owners.some((p) => p.name.toLowerCase().includes(kw))) return false;
      }
      return true;
    });
  },

  // TODO(API): GET /api/v1/opportunities/:id
  async detail(id: string): Promise<OpportunityItem | null> {
    return oppStore.find((o) => o.id === id) ?? null;
  },

  // TODO(API): POST /api/v1/opportunities
  async save(payload: {
    id?: string;
    name: string;
    customerName: string;
    province: string;
    city?: string;
    collaborationProvince?: string;
    signingSubject: SigningSubject;
    industry: string;
    industryProduct?: string;
    scenarios: string[];
    customerNeed: string;
    remark?: string;
    plannedBidMonth?: string;
    responsibleText: string;
    estAmount: number;
    estProducts: { net5g: number; gewu: number; bigData: number; wangwu: number };
    initialProgress?: string;
    nextAction?: string;
  }): Promise<OpportunityItem> {
    const categories: OpportunityCategoryCode[] = [];
    if (payload.estProducts.net5g > 0) categories.push('NETWORK');
    if (payload.estProducts.gewu > 0) categories.push('GEWU');
    if (payload.estProducts.bigData > 0) categories.push('BIG_DATA');
    if (payload.estProducts.wangwu > 0) categories.push('WANGWU');
    const owners: OpportunityPerson[] = payload.responsibleText
      .split(/[；;,，]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name, idx) => ({
        name,
        role: idx === 0 ? '主负责人' : '协同负责人',
        org: `${payload.province}联通`,
      }));

    if (payload.id) {
      const target = oppStore.find((o) => o.id === payload.id);
      if (target) {
        target.name = payload.name;
        target.customerName = payload.customerName;
        target.province = payload.province;
        target.city = payload.city ?? '';
        target.collaborationProvince = payload.collaborationProvince ?? '';
        target.signingSubject = payload.signingSubject;
        target.industry = payload.industry;
        target.industryProduct = payload.industryProduct ?? '';
        target.scenarios = payload.scenarios;
        target.customerNeed = payload.customerNeed;
        target.remark = payload.remark ?? '';
        target.plannedBidMonth = payload.plannedBidMonth ?? '';
        target.estAmount = payload.estAmount;
        target.estProducts = payload.estProducts;
        target.categories = categories.length ? categories : target.categories;
        if (owners.length) target.owners = owners;
        target.versionNo += 1;
        target.updatedAt = '2026-12-23 19:00';
        return { ...target };
      }
    }

    const seq = 100 + oppStore.length + 1;
    const created: OpportunityItem = {
      id: `OPP-2026-${seq}`,
      code: `OPP-CN-2026-${seq}`,
      name: payload.name,
      customerName: payload.customerName,
      province: payload.province,
      city: payload.city ?? '',
      collaborationProvince: payload.collaborationProvince ?? '',
      stage: '方案交流',
      signingSubject: payload.signingSubject,
      categories: categories.length ? categories : ['NETWORK'],
      industry: payload.industry,
      industryProduct: payload.industryProduct ?? '',
      scenarios: payload.scenarios,
      customerNeed: payload.customerNeed,
      remark: payload.remark ?? '',
      opportunityDate: '2026-12-23',
      attributionMonth: '2026-12',
      plannedBidMonth: payload.plannedBidMonth ?? '',
      estAmount: payload.estAmount,
      estProducts: payload.estProducts,
      owners: owners.length ? owners : [{ name: '系统管理员', role: '主负责人', org: '集团' }],
      supportExpert: '待分配',
      benchmark: false,
      linkedProjectIds: [],
      stopSupervision: false,
      versionNo: 1,
      updatedAt: '2026-12-23 19:00',
      progress: payload.initialProgress
        ? [
            {
              id: `PRG-${seq}-1`,
              progressDate: '2026-12-23',
              occurredAt: '2026-12-23 19:00',
              progressContent: payload.initialProgress,
              nextAction: payload.nextAction ?? '',
              ownerName: owners[0]?.name ?? '系统管理员',
            },
          ]
        : [],
      milestones: [
        {
          id: `MS-${seq}-1`,
          occurredAt: '2026-12-23 19:00',
          stage: '方案交流',
          description: '新建商机。',
        },
      ],
      documents: [],
      approvals: [],
      operationAudits: [
        {
          id: `AUD-${seq}-1`,
          time: '2026-12-23 19:00',
          actor: owners[0]?.name ?? '系统管理员',
          action: '新建商机',
          detail: `新建商机「${payload.name}」，预计总金额 ${payload.estAmount} 万元。`,
        },
      ],
      inactivityAudits: [],
    };
    oppStore.unshift(created);
    return created;
  },

  // TODO(API): POST /api/v1/opportunities/:id/progress
  async appendProgress(
    id: string,
    draft: { content: string; nextAction: string; ownerName?: string; dueDate?: string },
  ): Promise<OpportunityItem | null> {
    const target = oppStore.find((o) => o.id === id);
    if (!target) return null;
    target.progress.unshift({
      id: `PRG-${Date.now()}`,
      progressDate: '2026-12-23',
      occurredAt: '2026-12-23 19:10',
      progressContent: draft.content,
      nextAction: draft.nextAction,
      ownerName: draft.ownerName || target.owners[0]?.name || '系统管理员',
      dueDate: draft.dueDate,
    });
    target.versionNo += 1;
    target.updatedAt = '2026-12-23 19:10';
    return { ...target, progress: [...target.progress] };
  },

  // TODO(API): POST /api/v1/opportunities/batch-delete
  async batchDelete(ids: string[]): Promise<{ count: number }> {
    const set = new Set(ids);
    for (let i = oppStore.length - 1; i >= 0; i--) {
      if (set.has(oppStore[i].id)) oppStore.splice(i, 1);
    }
    return { count: ids.length };
  },

  getAllSync(): OpportunityItem[] {
    return oppStore;
  },
};
