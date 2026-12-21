import { useLocation } from 'react-router-dom';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import { capabilityLabels, capabilityRules } from './capabilityLedger';
import { useCapabilityQuery } from './useCapabilityQuery';
export function CapabilityViewTools({
  kind,
  accountId,
  loading,
  onRefresh,
  labels = {},
}: {
  kind: string;
  accountId: string;
  loading: boolean;
  onRefresh: () => void;
  labels?: Record<string, string>;
}) {
  const [, setParams, query] = useCapabilityQuery(kind);
  const { pathname } = useLocation();
  return (
    <LedgerViewTools
      accountId={accountId}
      route={pathname}
      query={query}
      rules={capabilityRules[kind]}
      labels={{ ...capabilityLabels, ...labels }}
      onChange={setParams}
      onRefresh={onRefresh}
      loading={loading}
    />
  );
}
