import { useLedgerRevision } from '../../shared/ui/ledgerRefresh';
import { useCallback, useEffect, useRef } from 'react';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { useSearchParams } from 'react-router-dom';
import { cleanLedgerQuery } from '../../shared/ui/ledgerState';
import { capabilityRules } from './capabilityLedger';

/** URL remains the source of truth; only validated filters reach the API and drafts. */
export function useCapabilityQuery(kind: string) {
  const [raw, setParams] = useSearchParams();
  const params = cleanLedgerQuery(raw.toString(), capabilityRules[kind]).params;
  return [params, setParams, raw.toString()] as const;
}

/** Let a transient StrictMode subscription abort before issuing a ledger request. */
export function useCapabilityList<T>(
  load: (signal: AbortSignal) => Promise<T>,
  failureMessage: string,
) {
  const ledgerRevision = useLedgerRevision();
  const read = useCallback(
    async (signal: AbortSignal) => {
      await Promise.resolve();
      signal.throwIfAborted();
      return load(signal);
    },
    [load, ledgerRevision],
  );
  return useLiveQuery(read, failureMessage);
}

// An overlay deletion may remove the sole row of the last page.
// Only correct a fresh result, never the previous query's data during a route change.
export function useCapabilityPageCorrection(data: { totalPages: number } | null | undefined) {
  const [params, setParams] = useSearchParams();
  const previous = useRef<typeof data>(undefined);
  useEffect(() => {
    if (previous.current === data) return;
    previous.current = data;
    const page = Number(params.get('page') ?? 0);
    if (!data || page <= 0 || page < data.totalPages) return;
    const next = new URLSearchParams(params);
    next.set('page', String(Math.max(0, data.totalPages - 1)));
    setParams(next, { replace: true });
  }, [data, params, setParams]);
}
