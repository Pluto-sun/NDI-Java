import { jsonBody, request, type Page } from '../api/http';
import type { ProjectUser } from './types';

export interface InactivityCase {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  status: 'OPEN' | 'FORWARDED' | 'RESOLVED';
  lastActivityAt: string;
  createdAt: string;
  closedAt: string | null;
  canForward: boolean;
  unread: boolean;
  events: { kind: string; summary: string; occurredAt: string }[];
}

export interface InactivityAudit {
  id: string;
  action: string;
  actorName: string;
  note: string | null;
  occurredAt: string;
}

export interface InactivityTriggerResult {
  caseId: string;
  audience: 'PROVINCE' | 'INTERFACE' | 'GROUP';
  recipients: number;
  delivered: boolean;
  status: 'DELIVERED' | 'ALREADY_HANDLED' | 'NO_RECIPIENTS' | 'PARTIAL_FAILURE';
}

export const inactivityApi = {
  trigger: (projectId: string, days: number) =>
    request<InactivityTriggerResult>('/admin/inactivity-reminders/trigger', {
      method: 'POST',
      ...jsonBody({ projectId, days }),
    }),
  audit: (projectId: string, page: number) =>
    request<Page<InactivityAudit>>(`/${projectId}/inactivity-audit?page=${page}&size=20`),
  mine: (history: boolean, page: number, size = 20) =>
    request<Page<InactivityCase>>(
      `/inactivity-notices?history=${history}&page=${page}&size=${size}`,
    ),
  recipients: (id: string) => request<ProjectUser[]>(`/inactivity-cases/${id}/recipients`),
  markRead: (id: string) => request<void>(`/inactivity-cases/${id}/read`, { method: 'POST' }),
  forward: (id: string, recipientId: string, note: string) =>
    request<void>(`/inactivity-cases/${id}/forward`, {
      method: 'POST',
      ...jsonBody({ recipientId, note }),
    }),
};
