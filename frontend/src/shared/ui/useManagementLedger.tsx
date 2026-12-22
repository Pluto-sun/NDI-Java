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
    tools: (refresh: () => void, loading = false, labels: Record<string, string> = {}) => (
      <LedgerViewTools
        accountId={accountId}
        route={location.pathname}
        query={raw.toString()}
        rules={rules}
        labels={{
          keyword: '组织名称',
          status: '状态',
          query: '关键词',
          appliedSearch: '账号查询',
          role: '角色',
          enabled: '启用状态',
          projectName: '项目名称',
          projectCode: '项目编号',
          business: '业务',
          category: '消息分类',
          view: '视图',
          unreadOnly: '仅未读',
          month: '月份',
          revenueView: '计收视图',
          history: '处理历史',
          project: '项目审批',
          revenue: '计收',
          'agent-review': '智能体评审',
          approval: '审批通知',
          inactivity: '项目督办',
          inbox: '待我审批',
          submitted: '我发起的申请',
          records: '可见审批记录',
          mine: '我发起的申请',
          pending: '待我审核',
          true: '是',
          false: '否',
          PENDING: '待审批',
          APPROVED: '已通过',
          REJECTED: '已驳回',
          WITHDRAWN: '已撤销',
          CONFLICT: '数据冲突',
          assigned: '已分配',
          unassigned: '未分配',
          ...labels,
        }}
        onChange={change}
        onRefresh={refresh}
        loading={loading}
      />
    ),
  };
}
