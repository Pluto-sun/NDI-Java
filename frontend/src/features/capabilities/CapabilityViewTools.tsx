import { useLocation } from 'react-router-dom';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import { capabilityRules } from './capabilityLedger';
import { useCapabilityQuery } from './useCapabilityQuery';
export function CapabilityViewTools({ kind, accountId }: { kind: string; accountId: string }) {
  const [, setParams, query] = useCapabilityQuery(kind);
  const { pathname } = useLocation();
  return (
    <LedgerViewTools
      accountId={accountId}
      route={pathname}
      query={query}
      rules={capabilityRules[kind]}
      onChange={setParams}
    />
  );
}
