import { scheduleRefresh } from '../../shared/api/refreshPolicy';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { NOTIFICATION_COUNTS_CHANGED } from '../../shared/events/notificationEvents';
import { projectsApi } from '../../shared/projects/api';
import type { NotificationCounts } from '../../shared/types';

type Snapshot = { actorId: string; counts: NotificationCounts | null; failed: boolean };

export function useNotificationCounts(actorId: string) {
  const { pathname, search } = useLocation();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  useEffect(() => {
    let active = true;
    let inFlight = false;
    let queued = false;
    const controller = new AbortController();
    async function refresh() {
      if (!active) return;
      if (inFlight) {
        queued = true;
        return;
      }
      inFlight = true;
      try {
        const counts = await projectsApi.notificationCounts(controller.signal);
        if (active) setSnapshot({ actorId, counts, failed: false });
      } catch {
        if (active) setSnapshot({ actorId, counts: null, failed: true });
      } finally {
        inFlight = false;
        if (active && queued) {
          queued = false;
          void refresh();
        }
      }
    }
    const onChanged = () => {
      void refresh();
    };
    void refresh();
    const stopRefresh = scheduleRefresh('ledger', refresh);
    window.addEventListener(NOTIFICATION_COUNTS_CHANGED, onChanged);
    return () => {
      stopRefresh();
      active = false;
      controller.abort();
      window.removeEventListener(NOTIFICATION_COUNTS_CHANGED, onChanged);
    };
  }, [actorId, pathname, search]);
  return snapshot?.actorId === actorId ? snapshot : { actorId, counts: null, failed: false };
}
