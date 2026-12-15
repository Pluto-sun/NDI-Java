/**
 * 角色权限配置模型与静态 MOCK 数据。
 * // TODO(API): 后端就绪后，登录后由 GET /api/v1/auth/me（及 /api/v1/projects/me）直接下发 permissions: string[]；
 * //            角色权限配置页由 GET/PUT/POST /api/v1/admin/role-permissions* 接口读写。
 */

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

export const PERMISSION_MODULE_GROUPS: PermissionModuleGroup[] = [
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
    id: 'projects',
    title: '项目管理',
    description: '项目资料上传、进展补充、人员维护统一归入「编辑/维护」。',
    items: [
      {
        id: 'projects-ledger',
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
        note: '含新建、导入、资料/进展/人员维护及单条/批量软删除',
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

export const APPROVAL_RULE_ITEMS: ApprovalRuleItem[] = [
  {
    id: 'project-stage',
    module: '项目管理',
    label: '项目管理 - 阶段推进',
    initiateKey: 'approval.project_stage:initiate',
    approveKey: 'approval.project_stage:approve',
    scopeHint: '叠加角色固有组织范围，审批人不可选申请人本人',
  },
  {
    id: 'project-city-change',
    module: '项目管理',
    label: '项目管理 - 地市级重大变更',
    initiateKey: 'approval.project_city_change:initiate',
    approveKey: 'approval.project_city_change:approve',
    scopeHint: '地市级发起后由同省具备审批权限的角色处理',
  },
  {
    id: 'project-province-change',
    module: '项目管理',
    label: '项目管理 - 省分级重大变更',
    initiateKey: 'approval.project_province_change:initiate',
    approveKey: 'approval.project_province_change:approve',
    scopeHint: '省分级发起后由覆盖该省的集团/接口人审批角色处理',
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
];

export const ALL_BUSINESS_VIEW_ROUTES: { key: string; route: string }[] = [
  { key: 'cockpit.projects:view', route: '/workbench' },
  { key: 'projects:view', route: '/projects' },
  { key: 'revenue:view', route: '/revenue' },
  { key: 'production:view', route: '/scheduling' },
  { key: 'capability.gewu:view', route: '/capability/gewu' },
  { key: 'capability.gewu_devices:view', route: '/capability/gewu-devices' },
  { key: 'capability.wangwu:view', route: '/capability/wangwu' },
  { key: 'capability.agents_live:view', route: '/capability/agents-live' },
  { key: 'capability.agents_development:view', route: '/capability/agents-development' },
  { key: 'capability.agent_reviews:view', route: '/capability/agent-reviews' },
  { key: 'approvals:view', route: '/approvals' },
  { key: 'notifications:view', route: '/notifications' },
];

export const ALL_CONFIGURABLE_PERMISSION_KEYS: string[] = [
  ...PERMISSION_MODULE_GROUPS.flatMap((group) =>
    group.items.flatMap((item) => Object.values(item.actions).filter((v): v is string => !!v)),
  ),
  ...APPROVAL_RULE_ITEMS.flatMap((rule) => [rule.initiateKey, rule.approveKey]),
];

// MOCK_DATA: 系统当前 10 个角色清单（组件动态读取，兼容后续新增角色）
export const MOCK_ROLES: RoleDefinition[] = [
  {
    code: 'SYSTEM_ADMIN',
    label: '系统管理员',
    scope: '全国范围',
    description: '拥有全局业务与系统管理权限，系统管理页面固定锁定不可取消。',
    lockedAdmin: true,
  },
  {
    code: 'GROUP_REVIEWER',
    label: '集团审核人',
    scope: '全国范围',
    description: '集团侧项目管理与计收审核角色，覆盖全国数据。',
  },
  {
    code: 'DS_TECH',
    label: '数科角色',
    scope: '全国范围',
    description: '数科业务维护与计收/能力指标协同角色，覆盖全国数据。',
  },
  {
    code: 'DS_INTELLIGENCE',
    label: '数智角色',
    scope: '全国范围',
    description: '负责万悟与智能体能力指标追踪及智能体评审。',
  },
  {
    code: 'GD_DPASS',
    label: '广东 DPASS',
    scope: '全国范围',
    description: '负责格物项目清单与设备明细全量查看与维护。',
  },
  {
    code: 'INTERFACE_REVIEWER',
    label: '接口人',
    scope: '所负责省分',
    description: '按接口人范围配置覆盖对应省分，承担项目、计收与评审协同。',
  },
  {
    code: 'PROVINCE_DIGITAL_LEADER',
    label: '省分数字化负责人',
    scope: '本省范围',
    description: '负责本省数字化项目审批、推进与指标管理。',
  },
  {
    code: 'PROVINCE_INTELLIGENT_LEADER',
    label: '省分智能化负责人',
    scope: '本省范围',
    description: '负责本省智能化项目审批、推进与智能体申报。',
  },
  {
    code: 'PROVINCE_REPORTER',
    label: '省分填报人',
    scope: '本省范围',
    description: '负责本省项目、排产、计收与能力指标日常填报。',
  },
  {
    code: 'CITY_REPORTER',
    label: '地市填报人',
    scope: '本地市范围',
    description: '负责本地市项目商机填报、进展维护与地市级变更发起。',
  },
];

const COMMON_COCKPITS = [
  'cockpit.projects:view',
  'cockpit.revenue:view',
  'cockpit.scheduling:view',
  'cockpit.gewu:view',
  'cockpit.wangwu:view',
];

const COMMON_MESSAGES = ['approvals:view', 'notifications:view'];

// MOCK_DATA: 10 个角色的初始默认权限（与现行系统硬编码行为一致）
export const MOCK_DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  SYSTEM_ADMIN: [...ALL_CONFIGURABLE_PERMISSION_KEYS],
  GROUP_REVIEWER: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:create',
    'revenue:edit',
    'revenue:import',
    'revenue:export',
    'revenue:direct_recognize',
    'production:view',
    'production:create',
    'production:edit',
    'production:import',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:export',
    'approval.project_stage:approve',
    'approval.project_province_change:approve',
    'approval.revenue_recognition:approve',
  ],
  DS_TECH: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:create',
    'revenue:edit',
    'revenue:import',
    'revenue:export',
    'production:view',
    'production:create',
    'production:edit',
    'production:import',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:create',
    'capability.gewu:edit',
    'capability.gewu:import',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:edit',
    'capability.gewu_devices:import',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:export',
    'approval.project_stage:initiate',
    'approval.revenue_recognition:initiate',
  ],
  DS_INTELLIGENCE: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:export',
    'revenue:view',
    'revenue:export',
    'production:view',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:create',
    'capability.wangwu:edit',
    'capability.wangwu:import',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:create',
    'capability.agents_live:edit',
    'capability.agents_live:import',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:create',
    'capability.agents_development:edit',
    'capability.agents_development:import',
    'capability.agents_development:export',
    'capability.agent_reviews:view',
    'capability.agent_reviews:create',
    'capability.agent_reviews:edit',
    'capability.agent_reviews:import',
    'capability.agent_reviews:export',
    'approval.agent_review:approve',
  ],
  GD_DPASS: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:export',
    'revenue:view',
    'revenue:export',
    'production:view',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:create',
    'capability.gewu:edit',
    'capability.gewu:import',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:edit',
    'capability.gewu_devices:import',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:export',
  ],
  INTERFACE_REVIEWER: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:create',
    'revenue:edit',
    'revenue:import',
    'revenue:export',
    'production:view',
    'production:create',
    'production:edit',
    'production:import',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:edit',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:edit',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:export',
    'capability.agent_reviews:view',
    'capability.agent_reviews:create',
    'capability.agent_reviews:edit',
    'capability.agent_reviews:export',
    'approval.project_stage:initiate',
    'approval.project_stage:approve',
    'approval.project_province_change:approve',
    'approval.revenue_recognition:initiate',
    'approval.agent_review:initiate',
  ],
  PROVINCE_DIGITAL_LEADER: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:export',
    'production:view',
    'production:create',
    'production:edit',
    'production:import',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:export',
    'capability.agent_reviews:view',
    'capability.agent_reviews:create',
    'capability.agent_reviews:edit',
    'capability.agent_reviews:export',
    'approval.project_stage:initiate',
    'approval.project_stage:approve',
    'approval.project_city_change:approve',
    'approval.project_province_change:initiate',
    'approval.revenue_recognition:initiate',
    'approval.agent_review:initiate',
  ],
  PROVINCE_INTELLIGENT_LEADER: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:export',
    'production:view',
    'production:create',
    'production:edit',
    'production:import',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:edit',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:edit',
    'capability.agents_development:export',
    'capability.agent_reviews:view',
    'capability.agent_reviews:create',
    'capability.agent_reviews:edit',
    'capability.agent_reviews:export',
    'approval.project_stage:initiate',
    'approval.project_stage:approve',
    'approval.project_city_change:approve',
    'approval.project_province_change:initiate',
    'approval.revenue_recognition:initiate',
    'approval.agent_review:initiate',
  ],
  PROVINCE_REPORTER: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:export',
    'production:view',
    'production:create',
    'production:edit',
    'production:import',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:edit',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:edit',
    'capability.agents_development:export',
    'capability.agent_reviews:view',
    'capability.agent_reviews:create',
    'capability.agent_reviews:edit',
    'capability.agent_reviews:export',
    'approval.project_stage:initiate',
    'approval.project_province_change:initiate',
    'approval.revenue_recognition:initiate',
    'approval.agent_review:initiate',
  ],
  CITY_REPORTER: [
    ...COMMON_COCKPITS,
    ...COMMON_MESSAGES,
    'projects:view',
    'projects:create',
    'projects:edit',
    'projects:import',
    'projects:export',
    'revenue:view',
    'revenue:export',
    'production:view',
    'production:export',
    'capability.gewu:view',
    'capability.gewu:export',
    'capability.gewu_devices:view',
    'capability.gewu_devices:export',
    'capability.wangwu:view',
    'capability.wangwu:export',
    'capability.agents_live:view',
    'capability.agents_live:export',
    'capability.agents_development:view',
    'capability.agents_development:export',
    'approval.project_stage:initiate',
    'approval.project_city_change:initiate',
  ],
};

export function createInitialMockRecords(): Record<string, RolePermissionRecord> {
  const entries = MOCK_ROLES.map((role) => [
    role.code,
    {
      roleCode: role.code,
      version: 1,
      permissions: [...(MOCK_DEFAULT_ROLE_PERMISSIONS[role.code] ?? [])],
      updatedAt: '2026-12-15 09:30:00',
      updatedBy: '系统初始化',
    },
  ]);
  return Object.fromEntries(entries);
}

/**
 * 计算当前账号的生效权限并集。
 * 优先使用后端登录态下发的 permissions 快照；后端未下发时回退为按 roleCodes 合并默认权限并集。
 */
export function computeEffectivePermissions(
  roleCodes: string[],
  serverPermissions?: string[] | null,
): Set<string> {
  if (Array.isArray(serverPermissions)) {
    return new Set(serverPermissions);
  }
  const merged = new Set<string>();
  for (const roleCode of roleCodes) {
    for (const key of MOCK_DEFAULT_ROLE_PERMISSIONS[roleCode] ?? []) {
      merged.add(key);
    }
  }
  return merged;
}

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
 * 登录或无权路由回退：优先 /workbench，无权时跳转首个有权限业务页，全无权落至 /account。
 */
export function firstAccessibleRoute(permissions: ReadonlySet<string>): string {
  for (const item of ALL_BUSINESS_VIEW_ROUTES) {
    if (permissions.has(item.key)) return item.route;
  }
  return '/account';
}

export const PERMISSION_DENIED_MESSAGE = '当前角色没有该操作权限';
