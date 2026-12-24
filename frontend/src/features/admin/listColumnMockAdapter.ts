import type { Catalog, Field, ListId } from '../../shared/list-columns/api';

type CatalogList = Catalog['lists'][number];

/**
 * TODO(API): 后端 GET/PUT /api/v1/admin/list-columns 补齐 FORMAL_PROJECTS、BENCHMARKS
 * 以及 hiddenFields、lockedFields、reset-default 后，移除本本地补齐适配层。
 */
const SUPPLEMENTAL_LISTS: CatalogList[] = [
  {
    id: 'FORMAL_PROJECTS',
    title: '正式项目',
    fixedFields: ['unifiedName'],
    defaultOrder: [
      'unifiedName',
      'contractNo',
      'bizNo',
      'customerName',
      'provinceName',
      'industryLabel',
      'signYear',
      'contractAmount',
      'fourProductTotal',
      'revenueTotal',
      'completionRate',
      'revenueStatus',
      'benchmark',
      'attributionConflict',
    ],
    sortableFields: ['signYear', 'contractAmount', 'revenueTotal'],
    sortCandidates: ['signYear', 'contractAmount', 'fourProductTotal', 'revenueTotal'],
    hiddenFields: [],
    lockedFields: ['unifiedName'],
    version: 1,
    fields: [
      { id: 'unifiedName', label: '统一项目名称' },
      { id: 'contractNo', label: '合同编号' },
      { id: 'bizNo', label: '业务编号' },
      { id: 'customerName', label: '客户名称' },
      { id: 'provinceName', label: '归属省分' },
      { id: 'industryLabel', label: '客户行业' },
      { id: 'signYear', label: '签约年份' },
      { id: 'contractAmount', label: '合同签约总额（万元）' },
      { id: 'fourProductTotal', label: '四类产品签约额（万元）' },
      { id: 'revenueTotal', label: '当年累计计收（万元）' },
      { id: 'completionRate', label: '计收完成率' },
      { id: 'revenueStatus', label: '计收状态' },
      { id: 'benchmark', label: '标杆项目' },
      { id: 'attributionConflict', label: '归属冲突' },
    ],
  },
  {
    id: 'BENCHMARKS',
    title: '标杆项目分配',
    fixedFields: ['name'],
    defaultOrder: ['entityType', 'name', 'refOrStage', 'province', 'customerName', 'benchmark'],
    sortableFields: [],
    sortCandidates: ['province', 'benchmark'],
    hiddenFields: [],
    lockedFields: ['name'],
    version: 1,
    fields: [
      { id: 'entityType', label: '对象类型' },
      { id: 'name', label: '项目 / 商机名称' },
      { id: 'refOrStage', label: '合同/业务编号或阶段' },
      { id: 'province', label: '归属省分' },
      { id: 'customerName', label: '客户名称' },
      { id: 'benchmark', label: '是否标杆项目' },
    ],
  },
];

const FALLBACK_PRIMARY_KEY_IDS: Partial<Record<ListId, string[]>> = {
  FORMAL_PROJECTS: ['unifiedName'],
  BENCHMARKS: ['name'],
  PROJECTS: ['projectName', 'projectCode'],
  REVENUE: ['projectName', 'contractNo'],
  PRODUCTION: ['projectName', 'month'],
  GEWU: ['projectName'],
  GEWU_DEVICE: ['projectName', 'deviceName'],
  WANGWU: ['projectName'],
  AGENTS_LIVE: ['agentName', 'projectName'],
  AGENTS_DEVELOPMENT: ['agentName', 'projectName'],
  AGENT_REVIEWS: ['agentName', 'projectName'],
};

const LIST_DISPLAY_ORDER: ListId[] = [
  'FORMAL_PROJECTS',
  'PROJECTS',
  'REVENUE',
  'PRODUCTION',
  'BENCHMARKS',
  'GEWU',
  'GEWU_DEVICE',
  'WANGWU',
  'AGENTS_LIVE',
  'AGENTS_DEVELOPMENT',
  'AGENT_REVIEWS',
];

function inferLockedFields(list: CatalogList): string[] {
  if (list.lockedFields?.length) return list.lockedFields;
  const preferred = FALLBACK_PRIMARY_KEY_IDS[list.id] ?? [];
  const matched = preferred.filter((id) => list.fields.some((f) => f.id === id));
  if (matched.length) return [matched[0]];
  return list.fields.length ? [list.fields[0].id] : [];
}

export function isLocalSupplementalList(id: ListId, serverIds: Set<ListId>): boolean {
  return !serverIds.has(id);
}

/** 合并服务端返回的台账列表与本期新增的 2 张台账，统一至全站 11 张表。 */
export function mergeFullListCatalog(serverCatalog: Catalog): {
  catalog: Catalog;
  serverIds: Set<ListId>;
} {
  const serverIds = new Set(serverCatalog.lists.map((item) => item.id));
  const mergedMap = new Map<ListId, CatalogList>();

  for (const item of serverCatalog.lists) {
    mergedMap.set(item.id, {
      ...item,
      hiddenFields: item.hiddenFields ?? [],
      lockedFields: inferLockedFields(item),
    });
  }

  for (const extra of SUPPLEMENTAL_LISTS) {
    if (!mergedMap.has(extra.id)) {
      mergedMap.set(extra.id, extra);
    }
  }

  const ordered = LIST_DISPLAY_ORDER.flatMap((id) => {
    const found = mergedMap.get(id);
    return found ? [found] : [];
  });
  for (const [id, item] of mergedMap.entries()) {
    if (!LIST_DISPLAY_ORDER.includes(id)) ordered.push(item);
  }

  return {
    catalog: {
      maxFixed: serverCatalog.maxFixed || 4,
      lists: ordered,
    },
    serverIds,
  };
}

export function defaultFieldsOrder(fields: Field[]): string[] {
  return fields.map((f) => f.id);
}
