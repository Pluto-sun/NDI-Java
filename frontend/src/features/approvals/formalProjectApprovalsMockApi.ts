// TODO(API): 替换为审批中心第 6 组「正式项目审批」真实后端接口（/api/v1/approvals/formal-projects/*）

export type Group6Status = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Group6ApprovalItem {
  id: string;
  type: '单条新增' | '单条编辑' | '批量导入（批次单）' | '批量软删（批次单）';
  title: string;
  refLabel: string;
  province: string;
  applicant: string;
  submittedAt: string;
  status: Group6Status;
  summary: string;
  isBatch: boolean;
  detailRows?: { field: string; before: string; after: string }[];
  batchItems?: { ref: string; name: string; action: string; amount: string }[];
}

const group6Store: Group6ApprovalItem[] = [
  {
    id: 'APR-P6-001',
    type: '单条新增',
    title: '新增正式项目：合肥新能源汽车压铸质检项目',
    refLabel: '合同编号 CT-2026-0209',
    province: '安徽',
    applicant: '李明（安徽联通）',
    submittedAt: '2026-12-23 10:15',
    status: 'PENDING',
    summary: '合同总额 760.00 万元（格物 460 万 + 万悟 300 万）',
    isBatch: false,
    detailRows: [
      { field: '统一项目名称', before: '—', after: '合肥新能源汽车压铸质检项目' },
      { field: '编号类型 / 编号', before: '—', after: '合同编号 / CT-2026-0209' },
      { field: '签约项目来源组织', before: '—', after: '安徽联通合肥分公司' },
      { field: '签约计收归属省分', before: '—', after: '安徽 / 合肥市' },
      { field: '合同签约总金额', before: '—', after: '760.00 万元' },
    ],
  },
  {
    id: 'APR-P6-002',
    type: '单条编辑',
    title: '变更正式项目：宁波石化园区工业专网覆盖项目',
    refLabel: '业务编号 BIZ-ZJ-20260412',
    province: '浙江',
    applicant: '周海涛（浙江联通）',
    submittedAt: '2026-12-23 09:40',
    status: 'PENDING',
    summary: '调增合同签约总金额 860 → 920 万元，锁定统一项目名称',
    isBatch: false,
    detailRows: [
      { field: '合同签约总金额', before: '860.00 万元', after: '920.00 万元' },
      { field: '5G工业专网签约额', before: '860.00 万元', after: '920.00 万元' },
      { field: '统一项目名称锁定', before: '未锁定', after: '人工已锁定' },
    ],
  },
  {
    id: 'APR-P6-003',
    type: '批量导入（批次单）',
    title: '2026Q4 广东正式项目批量导入批次（共 12 条）',
    refLabel: '批次号 IMP-20261223-08',
    province: '广东',
    applicant: '陈志明（广东联通）',
    submittedAt: '2026-12-22 17:20',
    status: 'PENDING',
    summary: '新增 10 条、覆盖已有编号 2 条（不累加签约额）；通过落库瞬间重检唯一性',
    isBatch: true,
    batchItems: [
      { ref: 'CT-2026-0211', name: '东莞精密模具5G工厂', action: '新增', amount: '540.00 万' },
      {
        ref: 'CT-2026-0081',
        name: '佛山智慧家电5G全连接工厂一期',
        action: '覆盖已有',
        amount: '1280.00 万',
      },
      { ref: 'BIZ-GD-2026091', name: '深圳电子制造专网扩容', action: '新增', amount: '420.00 万' },
    ],
  },
  {
    id: 'APR-P6-004',
    type: '批量软删（批次单）',
    title: '批量软删重复录入测试项目（共 2 条）',
    refLabel: '批次号 DEL-20261222-03',
    province: '山东',
    applicant: '王建国（山东联通）',
    submittedAt: '2026-12-22 15:05',
    status: 'PENDING',
    summary: '待审期已锁定勾选项防并行编辑/删除；审批通过后释放编号可复用',
    isBatch: true,
    batchItems: [
      {
        ref: 'CT-2026-0190',
        name: '济南测试联调项目A',
        action: '待审锁定软删',
        amount: '120.00 万',
      },
      {
        ref: 'BIZ-SD-2026012',
        name: '烟台重复录入专网项',
        action: '待审锁定软删',
        amount: '95.00 万',
      },
    ],
  },
];

export const formalProjectApprovalsMockApi = {
  // TODO(API): GET /api/v1/approvals/formal-projects?view=...
  async list(view: string): Promise<Group6ApprovalItem[]> {
    if (view === 'inbox') return group6Store.filter((x) => x.status === 'PENDING');
    return [...group6Store];
  },

  // TODO(API): POST /api/v1/approvals/formal-projects/:id/decision
  async decide(id: string, decision: 'APPROVED' | 'REJECTED'): Promise<void> {
    const target = group6Store.find((x) => x.id === id);
    if (target) target.status = decision;
  },
};
