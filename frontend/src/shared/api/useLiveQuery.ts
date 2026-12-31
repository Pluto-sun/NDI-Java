import { scheduleRefresh } from './refreshPolicy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './http';

/** 清单与详情按依赖和写入刷新，离开时取消。驾驶舱由页面统一调度。 */
export function useLiveQuery<T>(
  load: (signal: AbortSignal) => Promise<T>,
  failureMessage: string,
  enabled = true,
) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    setData(null);
    setUpdatedAt(null);
    setError('');
    setAccessDenied(false);
    if (!enabled) {
      setBusy(false);
      refreshRef.current = async () => {};
      return;
    }
    let active = true;
    let inFlight = false;
    let controller: AbortController | null = null;
    let queued = false;
    async function run() {
      if (!active) return;
      if (inFlight) {
        queued = true;
        return;
      }
      inFlight = true;
      controller = new AbortController();
      setBusy(true);
      try {
        const result = await load(controller.signal);
        if (!active) return;
        setData(result);
        setAccessDenied(false);
        setError('');
        setUpdatedAt(new Date().toISOString());
      } catch (cause) {
        if (active) {
          // 旧值仅用于临时网络失败；权限失效时不能继续展示缓存的业务数据。
          if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
            setAccessDenied(true);
            setData(null);
            setUpdatedAt(null);
          }
          setError(cause instanceof Error ? cause.message : failureMessage);
        }
      } finally {
        if (active) setBusy(false);
        inFlight = false;
        if (active && queued) {
          queued = false;
          void run();
        }
      }
    }
    refreshRef.current = run;
    const stopRefresh = scheduleRefresh('ledger', run);
    void run();
    return () => {
      stopRefresh();
      active = false;
      controller?.abort();
    };
  }, [load, failureMessage, enabled]);

  return { data, busy, error, accessDenied, updatedAt, refresh };
}
