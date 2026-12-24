import { ApiError, request } from '../../shared/api/http';
import type { Group6MergeApprovalPreview } from './formalProjectApprovalsApi';

export type ApprovalSourceType =
  | 'PROJECT_STAGE'
  | 'PROJECT_CITY_CHANGE'
  | 'PROJECT_PROVINCE_CHANGE'
  | 'REVENUE_RECOGNITION'
  | 'AGENT_REVIEW'
  | 'FORMAL_PROJECT';

export type UnifiedApprovalView = 'inbox' | 'submitted' | 'processed';
export type UnifiedApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | 'CONFLICT';

export interface UnifiedApprovalItem {
  id: string;
  sourceType: ApprovalSourceType;
  subTypeLabel: string;
  title: string;
  summary: string;
  provinceName: string;
  applicantName: string;
  assigneeSummary: string;
  status: UnifiedApprovalStatus;
  submittedAt: string;
  decidedAt?: string | null;
  decidedByName?: string | null;
  opinion?: string | null;
  canDecide: boolean;
  viewBucket: UnifiedApprovalView;
  detailRoute?: string;
  detailFields?: { label: string; value: string }[];
  mergePreview?: Group6MergeApprovalPreview;
}

export interface UnifiedApprovalPage {
  items: UnifiedApprovalItem[];
  totalElements: number;
  page: number;
  size: number;
}

export const APPROVAL_SOURCE_META: Record<
  ApprovalSourceType,
  { label: string; color: string; shortLabel: string }
> = {
  PROJECT_STAGE: { label: '商机阶段推进', shortLabel: '商机阶段推进', color: 'blue' },
  PROJECT_CITY_CHANGE: {
    label: '商机地市级重大变更',
    shortLabel: '地市重大变更',
    color: 'geekblue',
  },
  PROJECT_PROVINCE_CHANGE: {
    label: '商机省分级重大变更',
    shortLabel: '省分重大变更',
    color: 'purple',
  },
  REVENUE_RECOGNITION: { label: '计收认定', shortLabel: '计收认定', color: 'cyan' },
  AGENT_REVIEW: { label: '智能体评审', shortLabel: '智能体评审', color: 'orange' },
  FORMAL_PROJECT: { label: '正式项目审批', shortLabel: '正式项目审批', color: 'red' },
};

export const UNIFIED_STATUS_META: Record<
  UnifiedApprovalStatus,
  { label: string; tone: 'processing' | 'success' | 'error' | 'default' | 'warning' }
> = {
  PENDING: { label: '待审批', tone: 'processing' },
  APPROVED: { label: '已通过', tone: 'success' },
  REJECTED: { label: '已驳回', tone: 'error' },
  WITHDRAWN: { label: '已撤销', tone: 'default' },
  CONFLICT: { label: '数据冲突', tone: 'warning' },
};

// TODO(API): 后端落库 GET /api/v1/approvals/unified 与 POST /api/v1/approvals/unified/:id/decision 后移除本地 MOCK_DATA 降级适配层
const MOCK_APPROVALS: UnifiedApprovalItem[] = [
  {
    id: 'mock-appr-01',
    sourceType: 'FORMAL_PROJECT',
    subTypeLabel: '项目合并',
    title: '合并正式项目：广东智能制造 5G 专网（一期）← 广东制造专网补充合同',
    summary: '将重复立项的补充合同记录合并至主保留项目，保留双来源映射与计收归集。',
    provinceName: '广东省',
    applicantName: '陈强',
    assigneeSummary: '集团审核员（角色）',
    status: 'PENDING',
    submittedAt: '2026-12-24T15:20:00+08:00',
    canDecide: true,
    viewBucket: 'inbox',
    mergePreview: {
      approvalId: 'mock-appr-01',
      targetName: '广东智能制造 5G 专网（一期）',
      targetRef: 'FP-GD-2026-0018',
      sourceName: '广东制造专网补充合同',
      sourceRef: 'FP-GD-2026-0042',
      province: '广东省',
      mergeReason: '同一客户同一实施主体拆分录入，合并统一归集签约与计收口径',
      aliasRouteDesc: '源项目名称写入别名路由表，后续导入自动映射至主保留项目',
      contractRuleDesc: '合同金额按非双算口径合并累加，保留两份合同明细附件',
      revenueBefore: '1,250.00 万元 + 320.00 万元',
      revenueAfter: '1,570.00 万元（合并归集）',
      statusTransition: '已生效 → 已生效（源项目标记已合并）',
      migratedOpportunityCount: 1,
      linkedRevenueCount: 3,
      fieldDiffs: [
        {
          field: '合同总额（万元）',
          targetVal: '1,250.00',
          sourceVal: '320.00',
          mergedVal: '1,570.00',
        },
        {
          field: '签约计收归属省分',
          targetVal: '广东省',
          sourceVal: '广东省',
          mergedVal: '广东省',
        },
      ],
    },
  },
  {
    id: 'mock-appr-02',
    sourceType: 'PROJECT_STAGE',
    subTypeLabel: '转正式项目',
    title: '江苏工业互联网平台二期：签约落地 → 转正式项目',
    summary: '商机已签署正式合同（金额 860.00 万元），申请推进并生成正式项目台账。',
    provinceName: '江苏省',
    applicantName: '王芳',
    assigneeSummary: '集团审核员（角色）',
    status: 'PENDING',
    submittedAt: '2026-12-24T14:05:00+08:00',
    canDecide: true,
    viewBucket: 'inbox',
    detailRoute: '/approvals/mock-appr-02',
    detailFields: [
      { label: '当前阶段', value: '签约落地' },
      { label: '目标阶段', value: '转正式项目' },
      { label: '预计合同额', value: '860.00 万元' },
      { label: '归属地市', value: '苏州市' },
    ],
  },
  {
    id: 'mock-appr-03',
    sourceType: 'REVENUE_RECOGNITION',
    subTypeLabel: '计收认定',
    title: '浙江某汽车主机厂 AI 质检 2026 年 12 月计收认定',
    summary: '申请认定 2026-12 工业三化计收 415.60 万元，已附发票与验收单。',
    provinceName: '浙江省',
    applicantName: '周敏',
    assigneeSummary: '集团审核员（角色）',
    status: 'PENDING',
    submittedAt: '2026-12-24T11:30:00+08:00',
    canDecide: true,
    viewBucket: 'inbox',
    detailFields: [
      { label: '计收月份', value: '2026-12' },
      { label: '认定金额', value: '415.60 万元' },
      { label: '来源类型', value: '省分提报认定' },
    ],
  },
  {
    id: 'mock-appr-04',
    sourceType: 'AGENT_REVIEW',
    subTypeLabel: '智能体评审',
    title: '设备预测性维护智能体（v2.1）上线前数智评审',
    summary: '已完成试点产线准确率验证（96.4%），申请上线评审认定（禁止提交人自审）。',
    provinceName: '山东省',
    applicantName: '赵磊',
    assigneeSummary: '张伟、李娜（或签 · 跨 Scope）',
    status: 'PENDING',
    submittedAt: '2026-12-24T09:45:00+08:00',
    canDecide: true,
    viewBucket: 'inbox',
    detailFields: [
      { label: '智能体名称', value: '设备预测性维护智能体（v2.1）' },
      { label: '归属省分', value: '山东省' },
      { label: '评审规则', value: '指定具体账号或签 · 禁止提交人自审' },
    ],
  },
  {
    id: 'mock-appr-05',
    sourceType: 'PROJECT_CITY_CHANGE',
    subTypeLabel: '金额变更',
    title: '佛山家电柔性产线改造：合同预计金额调整（520万 → 680万）',
    summary: '客户追加二期视觉检测工位采购，申请地市级重大变更审批。',
    provinceName: '广东省',
    applicantName: '林涛',
    assigneeSummary: '省分负责人、省分接口人（角色）',
    status: 'PENDING',
    submittedAt: '2026-12-23T18:10:00+08:00',
    canDecide: false,
    viewBucket: 'submitted',
    detailFields: [
      { label: '变更字段', value: '预计总金额' },
      { label: '变更前', value: '520.00 万元' },
      { label: '变更后', value: '680.00 万元' },
    ],
  },
  {
    id: 'mock-appr-06',
    sourceType: 'PROJECT_PROVINCE_CHANGE',
    subTypeLabel: '项目终止',
    title: '河北某化工厂能耗监测一期：客户预算冻结申请终止',
    summary: '客户年度技改预算延期至明年，省分发起终止变更申请。',
    provinceName: '河北省',
    applicantName: '孙丽',
    assigneeSummary: '集团审核员（角色）',
    status: 'APPROVED',
    submittedAt: '2026-12-22T14:20:00+08:00',
    decidedAt: '2026-12-22T16:40:00+08:00',
    decidedByName: '张伟',
    opinion: '同意终止归档，待客户明年重启后重新立项。',
    canDecide: false,
    viewBucket: 'processed',
  },
  {
    id: 'mock-appr-07',
    sourceType: 'FORMAL_PROJECT',
    subTypeLabel: '批量导入（批次单）',
    title: '2026Q4 华东区正式项目批量导入（共 18 条）',
    summary: '校验通过 18 条新增/更新记录，驳回原因为部分合同编号缺失。',
    provinceName: '上海市',
    applicantName: '吴刚',
    assigneeSummary: '集团审核员（角色）',
    status: 'REJECTED',
    submittedAt: '2026-12-21T10:15:00+08:00',
    decidedAt: '2026-12-21T15:05:00+08:00',
    decidedByName: '李娜',
    opinion: '第 7、12 行缺少正式合同编号，请补全后重新上传批次。',
    canDecide: false,
    viewBucket: 'processed',
  },
];

function isMissingBackendEndpoint(cause: unknown): boolean {
  if (cause instanceof ApiError) {
    return (
      cause.status === 403 ||
      cause.status === 404 ||
      cause.status === 405 ||
      cause.status === 502 ||
      cause.status === 503
    );
  }
  return cause instanceof TypeError;
}

export async function listUnifiedApprovals(
  params: {
    view: UnifiedApprovalView;
    sourceType?: ApprovalSourceType | '';
    status?: UnifiedApprovalStatus | '';
    keyword?: string;
    page: number;
    size: number;
    reviewAccess: boolean;
  },
  signal?: AbortSignal,
): Promise<UnifiedApprovalPage> {
  const qs = new URLSearchParams();
  qs.set('view', params.view);
  qs.set('page', String(params.page));
  qs.set('size', String(params.size));
  if (params.sourceType) qs.set('sourceType', params.sourceType);
  if (params.status && params.view === 'processed') qs.set('status', params.status);
  if (params.keyword?.trim()) qs.set('keyword', params.keyword.trim());

  try {
    // TODO(API): GET /api/v1/approvals/unified 按三视图（inbox/submitted/processed）聚合 6 类审批并按时间倒序分页
    return await request<UnifiedApprovalPage>(`/api/v1/approvals/unified?${qs.toString()}`, {
      signal,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (isMissingBackendEndpoint(cause)) {
      const kw = (params.keyword ?? '').trim().toLowerCase();
      const filtered = MOCK_APPROVALS.filter((item) => {
        if (!params.reviewAccess && item.sourceType === 'AGENT_REVIEW') return false;
        if (params.view === 'inbox' && (item.viewBucket !== 'inbox' || item.status !== 'PENDING')) {
          return false;
        }
        if (params.view === 'submitted' && item.viewBucket !== 'submitted') return false;
        if (params.view === 'processed' && item.status === 'PENDING') return false;
        if (params.sourceType && item.sourceType !== params.sourceType) return false;
        if (params.view === 'processed' && params.status && item.status !== params.status) {
          return false;
        }
        if (
          kw &&
          !item.title.toLowerCase().includes(kw) &&
          !item.applicantName.toLowerCase().includes(kw) &&
          !item.provinceName.toLowerCase().includes(kw)
        ) {
          return false;
        }
        return true;
      });
      const start = params.page * params.size;
      return {
        items: filtered.slice(start, start + params.size),
        totalElements: filtered.length,
        page: params.page,
        size: params.size,
      };
    }
    throw cause;
  }
}

export async function decideUnifiedApproval(
  item: UnifiedApprovalItem,
  decision: 'APPROVED' | 'REJECTED',
  opinion: string,
): Promise<void> {
  try {
    // TODO(API): POST /api/v1/approvals/unified/:id/decision 按 sourceType 路由至对应业务域事务与锁语义执行审批
    await request<void>(`/api/v1/approvals/unified/${encodeURIComponent(item.id)}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceType: item.sourceType,
        decision,
        opinion,
      }),
    });
  } catch (cause) {
    if (isMissingBackendEndpoint(cause)) {
      const target = MOCK_APPROVALS.find((entry) => entry.id === item.id);
      if (target) {
        target.status = decision;
        target.canDecide = false;
        target.viewBucket = 'processed';
        target.decidedAt = new Date().toISOString();
        target.decidedByName = '当前审批人（本地预览）';
        target.opinion = opinion || (decision === 'APPROVED' ? '审批通过' : '');
      }
      return;
    }
    throw cause;
  }
}
