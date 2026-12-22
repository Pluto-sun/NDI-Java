import { useCallback } from 'react';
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
  const read = useCallback(
    async (signal: AbortSignal) => {
      await Promise.resolve();
      signal.throwIfAborted();
      return load(signal);
    },
    [load],
  );
  return useLiveQuery(read, failureMessage);
}
