import { useSyncExternalStore } from 'react';
import type { Field, ListId } from './api';

export interface ActiveTableExportMeta {
  columns: Field[];
  visibleIds: string[];
  defaultOrder: string[];
  hiddenFields: string[];
}

const activeMeta = new Map<ListId, ActiveTableExportMeta>();

export function setActiveTableExportMeta(list: ListId, meta: ActiveTableExportMeta) {
  activeMeta.set(list, meta);
  notify();
  return () => {
    if (activeMeta.get(list) === meta) {
      activeMeta.delete(list);
      notify();
    }
  };
}

export function getActiveTableExportMeta(list: ListId): ActiveTableExportMeta | undefined {
  return activeMeta.get(list);
}

const ROOT_TO_LIST_ID: Record<string, ListId> = {
  '/api/v1/revenue/entries': 'REVENUE',
  '/api/v1/production/plans': 'PRODUCTION',
  '/api/v1/capability/gewu-devices': 'GEWU_DEVICE',
  '/api/v1/capability/wangwu': 'WANGWU',
  '/api/v1/capability/agents-live': 'AGENTS_LIVE',
  '/api/v1/capability/agents-development': 'AGENTS_DEVELOPMENT',
  '/api/v1/capability/agent-reviews': 'AGENT_REVIEWS',
};

export function resolveListIdByRoot(root: string): ListId | undefined {
  return ROOT_TO_LIST_ID[root];
}

const listeners = new Set<() => void>();
function notify() {
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useTableMeta(list?: ListId) {
  return useSyncExternalStore(
    subscribe,
    () => (list ? activeMeta.get(list) : undefined),
    () => undefined,
  );
}
