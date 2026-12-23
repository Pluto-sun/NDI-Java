export type PermissionAction =
  'view' | 'create' | 'edit' | 'delete' | 'import' | 'export' | 'direct_recognize';

export interface PermissionPageItem {
  id: string;
  label: string;
  route: string;
  actions: Partial<Record<PermissionAction, string>>;
  note?: string;
}

export interface PermissionModuleGroup {
  id: string;
  title: string;
  description: string;
  items: PermissionPageItem[];
}

export interface ApprovalRuleItem {
  id: string;
  module: string;
  label: string;
  initiateKey: string;
  approveKey: string;
  scopeHint: string;
}

export interface RoleDefinition {
  code: string;
  label: string;
  scope: string;
  description: string;
  lockedAdmin?: boolean;
}

export interface RolePermissionRecord {
  roleCode: string;
  version: number;
  permissions: string[];
  updatedAt: string;
  updatedBy: string;
}

export const PERMISSION_ACTION_COLUMNS: { key: PermissionAction; label: string }[] = [
  { key: 'view', label: '页面访问' },
  { key: 'create', label: '新增' },
  { key: 'edit', label: '编辑/维护' },
  { key: 'delete', label: '删除' },
  { key: 'import', label: '导入' },
  { key: 'export', label: '导出' },
  { key: 'direct_recognize', label: '直接认定' },
];

const moduleGroups: PermissionModuleGroup[] = [
  {
    id: 'cockpit',
    title: '驾驶舱',
    description: '仅控制页面访问权，开启后可见对应导航入口与驾驶舱大屏。',
    items: [
      {
        id: 'cockpit-projects',
        label: '项目管理驾驶舱',
        route: '/workbench',
        actions: { view: 'cockpit.projects:view' },
      },
      {
        id: 'cockpit-revenue',
        label: '工业三化计收驾驶舱',
        route: '/workbench/revenue',
        actions: { view: 'cockpit.revenue:view' },
      },
      {
        id: 'cockpit-scheduling',
        label: '排产驾驶舱',
        route: '/workbench/scheduling',
        actions: { view: 'cockpit.scheduling:view' },
      },
      {
        id: 'cockpit-gewu',
        label: '格物能力指标驾驶舱',
        route: '/external/gewu/',
        actions: { view: 'cockpit.gewu:view' },
      },
      {
        id: 'cockpit-wangwu',
        label: '万悟能力指标驾驶舱',
        route: '/workbench/wangwu',
        actions: { view: 'cockpit.wangwu:view' },
      },
    ],
  },
  {
    id: 'formal-projects',
    title: '项目管理（正式项目台账）',
    description:
      '正式项目台账维护，按签约计收归属省分控权；集团审核员与系统管理员默认免审直通并记审计。',
    items: [
      {
        id: 'formal-projects-ledger',
        label: '项目列表与详情',
        route: '/projects',
        actions: {
          view: 'projects:view',
          create: 'projects:create',
          edit: 'projects:edit',
          delete: 'projects:delete',
          import: 'projects:import',
          export: 'projects:export',
        },
        note: '登录后默认首选首页；含多来源名称锁定、防双算覆盖与批量软删',
      },
    ],
  },
  {
    id: 'opportunities',
    title: '商机管理',
    description: '商机跟进、行业版产品维护与转正式项目发起（标杆标记仅只读展示）。',
    items: [
      {
        id: 'opportunities-ledger',
        label: '商机列表与详情',
        route: '/opportunities',
        actions: {
          view: 'opportunities:view',
          create: 'opportunities:create',
          edit: 'opportunities:edit',
          delete: 'opportunities:delete',
          import: 'opportunities:import',
          export: 'opportunities:export',
        },
        note: '含新建、导入、阶段推进及发起转正式项目（1 商机多合同）',
      },
    ],
  },
  {
    id: 'benchmarks',
    title: '标杆项目分配',
    description: '统一收口商机与正式项目的「是否标杆项目」读写权限，默认仅集团审核员与管理员可见。',
    items: [
      {
        id: 'benchmarks-assign',
        label: '标杆项目分配',
        route: '/benchmarks',
        actions: {
          view: 'benchmarks:view',
          edit: 'benchmarks:edit',
        },
        note: '支持单个/批量分配或取消标杆标记并记录审计',
      },
    ],
  },
  {
    id: 'digital-mappings',
    title: '数字化产品映射字典',
    description:
      '维护数字化产品名称/别名至格物/工业大数据平台的唯一映射，默认管理员与集团审核员可见。',
    items: [
      {
        id: 'digital-product-mappings',
        label: '数字化产品映射字典',
        route: '/admin/digital-product-mappings',
        actions: {
          view: 'digital_mappings:view',
          create: 'digital_mappings:create',
          edit: 'digital_mappings:edit',
          delete: 'digital_mappings:delete',
        },
      },
    ],
  },
  {
    id: 'revenue',
    title: '计收管理',
    description: '计收列表/详情维护，单列「直接认定」开关控制免审批直接认定能力。',
    items: [
      {
        id: 'revenue-ledger',
        label: '计收列表与详情',
        route: '/revenue',
        actions: {
          view: 'revenue:view',
          create: 'revenue:create',
          edit: 'revenue:edit',
          delete: 'revenue:delete',
          import: 'revenue:import',
          export: 'revenue:export',
          direct_recognize: 'revenue:direct_recognize',
        },
        note: '关闭页面访问时同步禁用直接认定等全部操作',
      },
    ],
  },
  {
    id: 'production',
    title: '排产管理',
    description: '按月维护排产计划、导入导出及软删除操作。',
    items: [
      {
        id: 'production-ledger',
        label: '排产计划',
        route: '/scheduling',
        actions: {
          view: 'production:view',
          create: 'production:create',
          edit: 'production:edit',
          delete: 'production:delete',
          import: 'production:import',
          export: 'production:export',
        },
      },
    ],
  },
  {
    id: 'capability',
    title: '能力指标管理',
    description:
      '格物归档归入格物「编辑/维护」；已上线智能体 Token 录入/导入归入对应「编辑/维护」「导入」。',
    items: [
      {
        id: 'cap-gewu',
        label: '已部署格物项目清单',
        route: '/capability/gewu',
        actions: {
          view: 'capability.gewu:view',
          create: 'capability.gewu:create',
          edit: 'capability.gewu:edit',
          delete: 'capability.gewu:delete',
          import: 'capability.gewu:import',
          export: 'capability.gewu:export',
        },
        note: '编辑/维护含格物归档上传',
      },
      {
        id: 'cap-gewu-devices',
        label: '已部署格物项目明细',
        route: '/capability/gewu-devices',
        actions: {
          view: 'capability.gewu_devices:view',
          edit: 'capability.gewu_devices:edit',
          delete: 'capability.gewu_devices:delete',
          import: 'capability.gewu_devices:import',
          export: 'capability.gewu_devices:export',
        },
      },
      {
        id: 'cap-wangwu',
        label: '万悟部署情况',
        route: '/capability/wangwu',
        actions: {
          view: 'capability.wangwu:view',
          create: 'capability.wangwu:create',
          edit: 'capability.wangwu:edit',
          delete: 'capability.wangwu:delete',
          import: 'capability.wangwu:import',
          export: 'capability.wangwu:export',
        },
      },
      {
        id: 'cap-agents-live',
        label: '已上线智能体指标追踪',
        route: '/capability/agents-live',
        actions: {
          view: 'capability.agents_live:view',
          create: 'capability.agents_live:create',
          edit: 'capability.agents_live:edit',
          delete: 'capability.agents_live:delete',
          import: 'capability.agents_live:import',
          export: 'capability.agents_live:export',
        },
        note: '含月度 Token 录入与批量导入',
      },
      {
        id: 'cap-agents-dev',
        label: '开发中智能体指标追踪',
        route: '/capability/agents-development',
        actions: {
          view: 'capability.agents_development:view',
          create: 'capability.agents_development:create',
          edit: 'capability.agents_development:edit',
          delete: 'capability.agents_development:delete',
          import: 'capability.agents_development:import',
          export: 'capability.agents_development:export',
        },
      },
      {
        id: 'cap-agent-reviews',
        label: '智能体评审结果',
        route: '/capability/agent-reviews',
        actions: {
          view: 'capability.agent_reviews:view',
          create: 'capability.agent_reviews:create',
          edit: 'capability.agent_reviews:edit',
          delete: 'capability.agent_reviews:delete',
          import: 'capability.agent_reviews:import',
          export: 'capability.agent_reviews:export',
        },
      },
    ],
  },
  {
    id: 'messages',
    title: '消息与审批',
    description: '控制顶栏右上角消息下拉入口与对应页面访问权；两项均关闭时隐藏顶栏消息图标。',
    items: [
      {
        id: 'approvals-inbox',
        label: '审批待办',
        route: '/approvals',
        actions: { view: 'approvals:view' },
      },
      {
        id: 'notifications-inbox',
        label: '消息通知',
        route: '/notifications',
        actions: { view: 'notifications:view' },
      },
    ],
  },
];

// Only publish modules whose keys can already be saved and reset by the server.
export const PERMISSION_MODULE_GROUPS = moduleGroups.filter(
  (group) => !['formal-projects', 'benchmarks', 'digital-mappings'].includes(group.id),
);

export const LOCKED_ADMIN_PAGES: { label: string; route: string }[] = [
  { label: '账号与组织', route: '/admin/accounts' },
  { label: '角色权限配置', route: '/admin/permissions' },
  { label: '列表列配置', route: '/admin/list-columns' },
  { label: '接口人范围', route: '/admin/reviewer-provinces' },
  { label: '督办管理', route: '/admin/inactivity' },
  { label: '督办接收人配置', route: '/admin/reminder-recipients' },
  { label: '备份管理', route: '/admin/backups' },
  { label: '历史快照导入', route: '/admin/historical-snapshots' },
  { label: '组织归属省份', route: '/revenue/organizations' },
];

const approvalRules: ApprovalRuleItem[] = [
  {
    id: 'project-stage',
    module: '项目管理',
    label: '商机管理 - 阶段推进',
    initiateKey: 'approval.project_stage:initiate',
    approveKey: 'approval.project_stage:approve',
    scopeHint: '叠加授予审批权限的角色组织范围，具备权限时可选本人',
  },
  {
    id: 'project-city-change',
    module: '项目管理',
    label: '商机管理 - 地市级重大变更',
    initiateKey: 'approval.project_city_change:initiate',
    approveKey: 'approval.project_city_change:approve',
    scopeHint: '地市级发起后由组织范围覆盖项目且具备审批权限的账号处理',
  },
  {
    id: 'project-province-change',
    module: '项目管理',
    label: '商机管理 - 省分级重大变更',
    initiateKey: 'approval.project_province_change:initiate',
    approveKey: 'approval.project_province_change:approve',
    scopeHint: '省分级发起后由组织范围覆盖项目且具备审批权限的账号处理',
  },
  {
    id: 'revenue-recognition',
    module: '计收管理',
    label: '计收管理 - 计收认定',
    initiateKey: 'approval.revenue_recognition:initiate',
    approveKey: 'approval.revenue_recognition:approve',
    scopeHint: '提交计收认定申请及审核通过/退回',
  },
  {
    id: 'agent-review',
    module: '能力指标',
    label: '能力指标 - 智能体评审',
    initiateKey: 'approval.agent_review:initiate',
    approveKey: 'approval.agent_review:approve',
    scopeHint: '提交智能体评审申请及评审结论认定',
  },
  {
    id: 'formal-project-approval',
    module: '正式项目',
    label: '正式项目审批（第 6 组）',
    initiateKey: 'approval.formal_project:initiate',
    approveKey: 'approval.formal_project:approve',
    scopeHint: '覆盖单条新增/编辑及批量导入/批量软删批次审批单；集团审核员与管理员免审直通',
  },
];

export const APPROVAL_RULE_ITEMS = approvalRules.filter(
  (rule) => rule.id !== 'formal-project-approval',
);

export const ALL_BUSINESS_VIEW_ROUTES: { key: string; route: string }[] = [
  { key: 'projects:view', route: '/projects' },
  { key: 'opportunities:view', route: '/opportunities' },
  { key: 'benchmarks:view', route: '/benchmarks' },
  { key: 'digital_mappings:view', route: '/admin/digital-product-mappings' },
  { key: 'revenue:view', route: '/revenue' },
  { key: 'production:view', route: '/scheduling' },
  { key: 'capability.agent_reviews:view', route: '/capability/agent-reviews' },
  { key: 'capability.gewu:view', route: '/capability/gewu' },
  { key: 'capability.gewu_devices:view', route: '/capability/gewu-devices' },
  { key: 'capability.wangwu:view', route: '/capability/wangwu' },
  { key: 'capability.agents_live:view', route: '/capability/agents-live' },
  { key: 'capability.agents_development:view', route: '/capability/agents-development' },
  { key: 'approvals:view', route: '/approvals' },
  { key: 'notifications:view', route: '/notifications' },
  { key: 'cockpit.projects:view', route: '/workbench' },
  { key: 'cockpit.revenue:view', route: '/workbench/revenue' },
  { key: 'cockpit.scheduling:view', route: '/workbench/scheduling' },
  { key: 'cockpit.gewu:view', route: '/external/gewu/' },
  { key: 'cockpit.wangwu:view', route: '/workbench/wangwu' },
];

export const ALL_CONFIGURABLE_PERMISSION_KEYS: string[] = [
  ...PERMISSION_MODULE_GROUPS.flatMap((group) =>
    group.items.flatMap((item) => Object.values(item.actions).filter((v): v is string => !!v)),
  ),
  ...APPROVAL_RULE_ITEMS.flatMap((rule) => [rule.initiateKey, rule.approveKey]),
];

/**
 * 取消页面访问权限时，自动联动移除该页下属全部操作权限。
 */
export function togglePagePermission(
  current: ReadonlySet<string>,
  item: PermissionPageItem,
  action: PermissionAction,
  checked: boolean,
): Set<string> {
  const next = new Set(current);
  const key = item.actions[action];
  if (!key) return next;
  if (action === 'view') {
    if (checked) {
      next.add(key);
    } else {
      for (const actionKey of Object.values(item.actions)) {
        if (actionKey) next.delete(actionKey);
      }
    }
    return next;
  }
  const viewKey = item.actions.view;
  if (checked && viewKey && !next.has(viewKey)) {
    return next;
  }
  if (checked) next.add(key);
  else next.delete(key);
  return next;
}

/**
 * 登录或无权路由回退：优先项目列表及其他有权业务页，其次驾驶舱，全无权落至 /account。
 */
export function firstAccessibleRoute(permissions: ReadonlySet<string>): string {
  for (const item of ALL_BUSINESS_VIEW_ROUTES) {
    if (permissions.has(item.key)) return item.route;
  }
  return '/account';
}

export const PERMISSION_DENIED_MESSAGE = '当前角色没有该操作权限';
