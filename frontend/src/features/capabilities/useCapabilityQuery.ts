import { useSearchParams } from 'react-router-dom';
import { cleanLedgerQuery } from '../../shared/ui/ledgerState';
import { capabilityRules } from './capabilityLedger';

/** URL remains the source of truth; only validated filters reach the API and drafts. */
export function useCapabilityQuery(kind: string) {
  const [raw, setParams] = useSearchParams();
  const params = cleanLedgerQuery(raw.toString(), capabilityRules[kind]).params;
  return [params, setParams, raw.toString()] as const;
}
