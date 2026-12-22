import './managementLedger.css';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useRef } from 'react';
import { LedgerViewTools } from './LedgerViewTools';
import { cleanLedgerQuery, type LedgerRules } from './ledgerState';

export function useManagementLedger(accountId: string, rules: LedgerRules) {
  const [raw, change] = useSearchParams();
  const location = useLocation();
  const pending = useRef(raw);
  pending.current = raw;
  const params = cleanLedgerQuery(raw.toString(), rules).params;
  function set(key: string, value: string | number | boolean) {
    const next = new URLSearchParams(pending.current);
    if (value === '') next.delete(key);
    else next.set(key, String(value));
    if (key !== 'page') next.delete('page');
    pending.current = next;
    change(next);
  }
  return {
    params,
    pageSize: Number(params.get('size') ?? 20),
    setPageSize: (size: number) => set('size', size),
    get: (key: string, fallback = '') => params.get(key) ?? fallback,
    set,
    change,
    tools: (refresh: () => void, loading = false) => (
      <LedgerViewTools
        accountId={accountId}
        route={location.pathname}
        query={raw.toString()}
        rules={rules}
        onChange={change}
        onRefresh={refresh}
        loading={loading}
      />
    ),
  };
}
