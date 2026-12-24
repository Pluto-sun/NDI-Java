import { ApiError, request } from '../../shared/api/http';

export type ApprovalOperationType =
  | 'PROJECT_STAGE'
  | 'PROJECT_CITY_CHANGE'
  | 'PROJECT_PROVINCE_CHANGE'
  | 'REVENUE_RECOGNITION'
  | 'AGENT_REVIEW'
  | 'FORMAL_PROJECT';

export type ApprovalMode = 'EXEMPT' | 'REQUIRED';
export type ApproverTargetType = 'ROLE' | 'ACCOUNT';

export interface ApprovalOperationMeta {
  code: ApprovalOperationType;
  label: string;
  module: string;
  description: string;
  exemptHint?: string;
  selfApproveAllowed: boolean;
}

export interface ApprovalPolicyRoleOption {
  code: string;
  label: string;
  scope: 'NATIONAL' | 'PROVINCE' | 'CITY' | 'REVIEWER' | string;
  lockedAdmin?: boolean;
}

export interface ApprovalPolicyAccountOption {
  id: string;
  loginName: string;
  displayName: string;
  orgName: string;
  roleLabels: string[];
  enabled: boolean;
}

export interface ApprovalPolicyRule {
  operationType: ApprovalOperationType;
  initiatorRoleCode: string;
  mode: ApprovalMode;
  targetType: ApproverTargetType | null;
  targetRoleCodes: string[];
  targetAccountIds: string[];
}

export interface ApprovalPolicySnapshot {
  version: number;
  updatedAt: string;
  updatedBy: string;
  roles: ApprovalPolicyRoleOption[];
  accounts: ApprovalPolicyAccountOption[];
  rules: ApprovalPolicyRule[];
}

export const APPROVAL_OPERATIONS: ApprovalOperationMeta[] = [
  {
    code: 'PROJECT_STAGE',
    label: '商机阶段推进（含转正式项目）',
    module: '商机管理',
    description: '控制商机阶段推进与发起转正式项目的审批流转。',
    selfApproveAllowed: true,
  },
  {
    code: 'PROJECT_CITY_CHANGE',
    label: '商机地市级重大变更',
    module: '商机管理',
    description: '控制地市维度发起的商机重大变更审批流转。',
    selfApproveAllowed: true,
  },
  {
    code: 'PROJECT_PROVINCE_CHANGE',
    label: '商机省分级重大变更',
    module: '商机管理',
    description: '控制省分维度发起的商机重大变更审批流转。',
    selfApproveAllowed: true,
  },
  {
    code: 'REVENUE_RECOGNITION',
    label: '计收认定（含来源变更）',
    module: '计收管理',
    description: '控制计收认定与来源变更；设为「免审直通」即等同原「计收直接认定」。',
    exemptHint: '等同原直接认定',
    selfApproveAllowed: true,
  },
  {
    code: 'AGENT_REVIEW',
    label: '智能体评审',
    module: '能力指标',
    description: '控制智能体评审申请及结论认定；延续基线禁止提交人自审。',
    selfApproveAllowed: false,
  },
  {
    code: 'FORMAL_PROJECT',
    label: '正式项目审批（单条/批次/合并）',
    module: '正式项目',
    description: '覆盖正式项目单条新增/编辑、批次导入/软删及项目合并审批。',
    selfApproveAllowed: true,
  },
];

// TODO(API): 后端落库 GET/PUT /api/v1/admin/approval-policies 后，移除下方本地 MOCK_DATA 降级适配层
const MOCK_ROLES: ApprovalPolicyRoleOption[] = [
  { code: 'SYSTEM_ADMIN', label: '系统管理员', scope: 'NATIONAL', lockedAdmin: true },
  { code: 'GROUP_REVIEWER', label: '集团审核员', scope: 'NATIONAL' },
  { code: 'GROUP_LEADER', label: '集团领导', scope: 'NATIONAL' },
  { code: 'DS_TECH', label: '产互技术支撑', scope: 'NATIONAL' },
  { code: 'PROVINCE_INTERFACE', label: '省分接口人', scope: 'REVIEWER' },
  { code: 'PROVINCE_LEADER', label: '省分负责人', scope: 'PROVINCE' },
  { code: 'PROVINCE_DIGITAL_LEADER', label: '省分数智负责人', scope: 'PROVINCE' },
  { code: 'PROVINCE_INTELLIGENT_LEADER', label: '省分智能体负责人', scope: 'PROVINCE' },
  { code: 'PROVINCE_REPORTER', label: '省分填报人', scope: 'PROVINCE' },
  { code: 'CITY_MANAGER', label: '地市客户经理', scope: 'CITY' },
];

const MOCK_ACCOUNTS: ApprovalPolicyAccountOption[] = [
  {
    id: 'acc-group-01',
    loginName: 'zhangwei',
    displayName: '张伟',
    orgName: '集团工业互联网部',
    roleLabels: ['集团审核员'],
    enabled: true,
  },
  {
    id: 'acc-group-02',
    loginName: 'lina',
    displayName: '李娜',
    orgName: '集团工业互联网部',
    roleLabels: ['集团审核员', '集团领导'],
    enabled: true,
  },
  {
    id: 'acc-gd-01',
    loginName: 'chenqiang',
    displayName: '陈强',
    orgName: '广东联通政企部',
    roleLabels: ['省分负责人'],
    enabled: true,
  },
  {
    id: 'acc-js-01',
    loginName: 'wangfang',
    displayName: '王芳',
    orgName: '江苏联通工业互联网中心',
    roleLabels: ['省分接口人'],
    enabled: true,
  },
  {
    id: 'acc-disabled-01',
    loginName: 'liuyang_old',
    displayName: '刘洋（已离职）',
    orgName: '浙江联通政企部',
    roleLabels: ['省分负责人'],
    enabled: false,
  },
];

function buildInitialMockRules(): ApprovalPolicyRule[] {
  const rules: ApprovalPolicyRule[] = [];
  for (const op of APPROVAL_OPERATIONS) {
    for (const role of MOCK_ROLES) {
      if (role.code === 'SYSTEM_ADMIN') {
        rules.push({
          operationType: op.code,
          initiatorRoleCode: role.code,
          mode: 'EXEMPT',
          targetType: null,
          targetRoleCodes: [],
          targetAccountIds: [],
        });
        continue;
      }
      const exemptByDefault =
        (op.code === 'FORMAL_PROJECT' && role.code === 'GROUP_REVIEWER') ||
        (op.code === 'REVENUE_RECOGNITION' &&
          (role.code === 'GROUP_REVIEWER' || role.code === 'GROUP_LEADER'));
      if (exemptByDefault) {
        rules.push({
          operationType: op.code,
          initiatorRoleCode: role.code,
          mode: 'EXEMPT',
          targetType: null,
          targetRoleCodes: [],
          targetAccountIds: [],
        });
      } else if (op.code === 'AGENT_REVIEW' && role.code === 'PROVINCE_REPORTER') {
        rules.push({
          operationType: op.code,
          initiatorRoleCode: role.code,
          mode: 'REQUIRED',
          targetType: 'ACCOUNT',
          targetRoleCodes: [],
          targetAccountIds: ['acc-group-01', 'acc-group-02'],
        });
      } else {
        const defaultApproverRoles =
          op.code === 'PROJECT_CITY_CHANGE'
            ? ['PROVINCE_LEADER', 'PROVINCE_INTERFACE']
            : ['GROUP_REVIEWER'];
        rules.push({
          operationType: op.code,
          initiatorRoleCode: role.code,
          mode: 'REQUIRED',
          targetType: 'ROLE',
          targetRoleCodes: defaultApproverRoles,
          targetAccountIds: [],
        });
      }
    }
  }
  return rules;
}

let mockSnapshot: ApprovalPolicySnapshot = {
  version: 1,
  updatedAt: '2026-12-24T09:30:00+08:00',
  updatedBy: '系统管理员',
  roles: MOCK_ROLES,
  accounts: MOCK_ACCOUNTS,
  rules: buildInitialMockRules(),
};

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

export async function getApprovalPolicies(signal?: AbortSignal): Promise<ApprovalPolicySnapshot> {
  try {
    // TODO(API): GET /api/v1/admin/approval-policies 返回全量审批规则快照（roles, accounts, rules, version）
    return await request<ApprovalPolicySnapshot>('/api/v1/admin/approval-policies', { signal });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (isMissingBackendEndpoint(cause)) {
      return structuredClone(mockSnapshot);
    }
    throw cause;
  }
}

export async function saveApprovalPolicies(
  version: number,
  rules: ApprovalPolicyRule[],
): Promise<ApprovalPolicySnapshot> {
  try {
    // TODO(API): PUT /api/v1/admin/approval-policies 提交全量规则并校验 version 乐观锁与 system_audit_event 落库
    return await request<ApprovalPolicySnapshot>('/api/v1/admin/approval-policies', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, rules }),
    });
  } catch (cause) {
    if (isMissingBackendEndpoint(cause)) {
      mockSnapshot = {
        ...mockSnapshot,
        version: version + 1,
        updatedAt: new Date().toISOString(),
        updatedBy: '系统管理员（本地预览）',
        rules: structuredClone(rules),
      };
      return structuredClone(mockSnapshot);
    }
    throw cause;
  }
}
