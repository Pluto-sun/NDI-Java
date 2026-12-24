import { ApiError, request } from '../../shared/api/http';

export type NotificationSourceType = 'APPROVAL' | 'INACTIVITY' | 'REVENUE' | 'AGENT_REVIEW';
export type NotificationReadFilter = '' | 'UNREAD' | 'READ';

export interface UnifiedNotificationItem {
  id: string;
  sourceType: NotificationSourceType;
  title: string;
  summary: string;
  targetRoute: string;
  readAt: string | null;
  createdAt: string;
}

export interface UnifiedNotificationPage {
  items: UnifiedNotificationItem[];
  totalElements: number;
  page: number;
  size: number;
}

export const NOTIFICATION_SOURCE_META: Record<
  NotificationSourceType,
  { label: string; color: string }
> = {
  APPROVAL: { label: '审批通知', color: 'blue' },
  INACTIVITY: { label: '项目督办', color: 'orange' },
  REVENUE: { label: '计收通知', color: 'cyan' },
  AGENT_REVIEW: { label: '智能体评审', color: 'purple' },
};

// TODO(API): 后端落库 GET /api/v1/notifications/unified 与 POST /api/v1/notifications/unified/:id/read 后移除本地 MOCK_DATA 降级适配层
const MOCK_NOTIFICATIONS: UnifiedNotificationItem[] = [
  {
    id: 'mock-notif-01',
    sourceType: 'APPROVAL',
    title: '有新的审批申请：广东制造业 5G 专网项目阶段推进',
    summary: '陈强提交了「项目立项 → 签约落地」阶段推进申请，请及时处理。',
    targetRoute: '/approvals/demo-req-01',
    readAt: null,
    createdAt: '2026-12-24T15:40:00+08:00',
  },
  {
    id: 'mock-notif-02',
    sourceType: 'INACTIVITY',
    title: '项目超时未更新督办提醒：江苏智能工厂数字化改造',
    summary: '商机已超过 30 天未更新跟进记录，请尽快核实项目进展并反馈。',
    targetRoute: '/opportunities',
    readAt: null,
    createdAt: '2026-12-24T14:22:00+08:00',
  },
  {
    id: 'mock-notif-03',
    sourceType: 'REVENUE',
    title: '计收认定已通过：浙江工业互联网平台 2026Q4 计收',
    summary: '计收金额 1,280.00 万元已通过认定并同步至工业三化计收台账。',
    targetRoute: '/revenue',
    readAt: null,
    createdAt: '2026-12-24T11:05:00+08:00',
  },
  {
    id: 'mock-notif-04',
    sourceType: 'AGENT_REVIEW',
    title: '智能体评审待办：设备预测性维护智能体上线评审',
    summary: '省分填报人已提交评审材料，请进入智能体评审结果页查看并出具结论。',
    targetRoute: '/capability/agent-reviews',
    readAt: null,
    createdAt: '2026-12-23T17:48:00+08:00',
  },
  {
    id: 'mock-notif-05',
    sourceType: 'APPROVAL',
    title: '申请已通过：山东钢铁视觉质检正式项目合并审批',
    summary: '合并 2 条关联正式项目记录的审批已通过，不可变快照已归档。',
    targetRoute: '/projects/merges',
    readAt: '2026-12-23T16:10:00+08:00',
    createdAt: '2026-12-23T15:30:00+08:00',
  },
  {
    id: 'mock-notif-06',
    sourceType: 'REVENUE',
    title: '计收来源变更申请被驳回：四川能源大模型二期',
    summary: '驳回意见：请补充合同附件中的计收归属省分说明后重新提交。',
    targetRoute: '/revenue',
    readAt: '2026-12-22T10:15:00+08:00',
    createdAt: '2026-12-22T09:50:00+08:00',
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

export async function listUnifiedNotifications(
  params: {
    source?: NotificationSourceType | '';
    readStatus?: NotificationReadFilter;
    page: number;
    size: number;
    reviewAccess: boolean;
  },
  signal?: AbortSignal,
): Promise<UnifiedNotificationPage> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('size', String(params.size));
  if (params.source) qs.set('sourceType', params.source);
  if (params.readStatus === 'UNREAD') qs.set('read', 'false');
  if (params.readStatus === 'READ') qs.set('read', 'true');
  try {
    // TODO(API): GET /api/v1/notifications/unified 按权限与组织 Scope 聚合 4 类消息并按 createdAt 倒序分页
    return await request<UnifiedNotificationPage>(
      `/api/v1/notifications/unified?${qs.toString()}`,
      {
        signal,
      },
    );
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (isMissingBackendEndpoint(cause)) {
      const filtered = MOCK_NOTIFICATIONS.filter((item) => {
        if (!params.reviewAccess && item.sourceType === 'AGENT_REVIEW') return false;
        if (params.source && item.sourceType !== params.source) return false;
        if (params.readStatus === 'UNREAD' && item.readAt !== null) return false;
        if (params.readStatus === 'READ' && item.readAt === null) return false;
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

export async function markUnifiedNotificationRead(item: UnifiedNotificationItem): Promise<void> {
  try {
    // TODO(API): POST /api/v1/notifications/unified/:id/read 按 sourceType 路由更新原表已读态并同步刷新顶栏计数
    await request<void>(`/api/v1/notifications/unified/${encodeURIComponent(item.id)}/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceType: item.sourceType }),
    });
  } catch (cause) {
    if (isMissingBackendEndpoint(cause)) {
      const target = MOCK_NOTIFICATIONS.find((entry) => entry.id === item.id);
      if (target && !target.readAt) {
        target.readAt = new Date().toISOString();
      }
      return;
    }
    throw cause;
  }
}
