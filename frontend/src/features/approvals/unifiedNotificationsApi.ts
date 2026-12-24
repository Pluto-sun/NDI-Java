import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { requestAt, jsonBody } from '../../shared/api/http';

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

export async function listUnifiedNotifications(
  params: {
    source?: NotificationSourceType | '';
    readStatus?: NotificationReadFilter;
    page: number;
    size: number;
  },
  signal?: AbortSignal,
): Promise<UnifiedNotificationPage> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('size', String(params.size));
  if (params.source) qs.set('sourceType', params.source);
  if (params.readStatus === 'UNREAD') qs.set('read', 'false');
  if (params.readStatus === 'READ') qs.set('read', 'true');
  return requestAt<UnifiedNotificationPage>('/api/v1', `/notifications/unified?${qs.toString()}`, {
    signal,
  });
}

export async function markUnifiedNotificationRead(item: UnifiedNotificationItem): Promise<void> {
  await requestAt<void>('/api/v1', `/notifications/unified/${encodeURIComponent(item.id)}/read`, {
    method: 'POST',
    ...jsonBody({ sourceType: item.sourceType }),
  });

  refreshNotificationCounts();
}
