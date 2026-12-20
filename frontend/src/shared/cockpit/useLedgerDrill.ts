import { useNavigate, useSearchParams } from 'react-router-dom';
import { App } from 'antd';
import { requestAt } from '../api/http';
import { usePermissions } from '../auth/PermissionContext';
import { ledgerDrillUrl, type LedgerKind } from './ledgerDrill';

const roots = {
  revenue: '/api/v1/revenue/entries',
  scheduling: '/api/v1/production/plans',
  wangwu: '/api/v1/capability/agents-live',
};
const permissions = {
  revenue: 'revenue:view',
  scheduling: 'production:view',
  wangwu: 'capability.agents_live:view',
};
export function useLedgerDrill(kind: LedgerKind, year?: number) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const selectedYear =
    year ??
    (kind === 'scheduling'
      ? /^\d{4}$/.test(params.get('year') ?? '')
        ? Number(params.get('year'))
        : new Date().getFullYear()
      : undefined);
  const { message } = App.useApp();
  const { hasPermission } = usePermissions();
  if (!hasPermission(permissions[kind])) return undefined;
  return async (name: string) => {
    try {
      const reference = await requestAt<{
        provinces: { id: string; name: string }[];
        filterProvinces?: { id: string; name: string }[];
      }>(roots[kind], '/reference-data');
      const url = ledgerDrillUrl(
        kind,
        name,
        reference.filterProvinces ?? reference.provinces,
        selectedYear,
      );
      if (url) navigate(url);
      else void message.warning('该省分不在当前台账可见范围内');
    } catch (error) {
      void message.error(error instanceof Error ? error.message : '无法打开台账');
    }
  };
}
