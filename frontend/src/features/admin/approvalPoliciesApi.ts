import { requestAt, jsonBody } from '../../shared/api/http';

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

export async function getApprovalPolicies(signal?: AbortSignal): Promise<ApprovalPolicySnapshot> {
  return requestAt<ApprovalPolicySnapshot>('/api/v1', '/admin/approval-policies', { signal });
}

export async function saveApprovalPolicies(
  version: number,
  rules: ApprovalPolicyRule[],
): Promise<ApprovalPolicySnapshot> {
  return requestAt<ApprovalPolicySnapshot>('/api/v1', '/admin/approval-policies', {
    method: 'PUT',
    ...jsonBody({ version, rules }),
  });
}
