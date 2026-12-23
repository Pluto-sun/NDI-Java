import { pageRevenue } from '../../shared/revenue/format';
import { DeleteFilteredRevenue } from './components/DeleteFilteredRevenue';
import { hasLedgerFilters } from '../../shared/ui/ledgerFilters';
import { useFeedback } from '../../shared/ui/feedbackService';
import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { ActionLink } from '../../shared/ui/ActionButton';

import { Alert, Button, Skeleton, Space, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { filterPage, filterValues, replaceFilter } from '../../shared/ui/ledgerFilters';
import { cleanLedgerQuery, type LedgerRules } from '../../shared/ui/ledgerState';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { RevenueNationalKpis } from './components/RevenueNationalKpis';
import { LedgerPagination, ledgerSizeProps } from '../../shared/ui/LedgerPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { money, revenueApi, type Entry, type Listing, type Reference } from './api';
import { RecognitionFormModal } from './components/RecognitionFormModal';
import { useRevenueColumns } from './components/RevenueColumns';
import { RevenueFilterBar, type RevenueFilterValues } from './components/RevenueFilterBar';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '操作失败，请稍后重试';

const filterRules: LedgerRules = {
  month: 'month',
  feeMonth: 'month',
  category: ['网络化', '数字化', '智能化'],
  province: 'id',
  organization: 'text',
  state: ['UNRECOGNIZED', 'PENDING', 'RECOGNIZED', 'CHANGE_PENDING'],
  search: 'text',
  sortField: 'id',
  sortDirection: ['asc', 'desc', 'ASC', 'DESC'],
};

function readFilterValues(params: URLSearchParams): RevenueFilterValues {
  return {
    months: [...new Set([...filterValues(params, 'month'), ...filterValues(params, 'feeMonth')])],
    category: filterValues(params, 'category'),
    province: filterValues(params, 'province'),
    organization: params.get('organization') ?? '',
    state: filterValues(params, 'state'),
    search: params.get('search') ?? '',
  };
}

function writeFilterValues(values: RevenueFilterValues): URLSearchParams {
  let next = new URLSearchParams();
  next = replaceFilter(next, 'month', values.months);
  next = replaceFilter(next, 'category', values.category);
  next = replaceFilter(next, 'province', values.province);
  next = replaceFilter(next, 'organization', values.organization.trim());
  next = replaceFilter(next, 'state', values.state);
  next = replaceFilter(next, 'search', values.search.trim());
  return next;
}

export function RevenueListPage({ admin, accountId }: { admin: boolean; accountId: string }) {
  const navigate = useNavigate();
  const { hasPermission, isAdmin } = usePermissions();
  const canExport = hasPermission('revenue:export');
  const canImport = hasPermission('revenue:import');
  const canCreate = hasPermission('revenue:create');
  const canInitiate = hasPermission('approval.revenue_recognition:initiate');

  const [params, setParams] = useSearchParams();
  const rawQuery = params.toString();
  const query = cleanLedgerQuery(rawQuery, filterRules).params.toString();
  const currentFilters = useMemo(() => readFilterValues(new URLSearchParams(query)), [query]);

  const [reference, setReference] = useState<Reference | null>(null);
  const [data, setData] = useState<Listing | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [recognizing, setRecognizing] = useState<Entry | null>(null);
  const { success } = useFeedback();

  const listScroll = useLedgerScroll(accountId, !loading && !!data);
  const batch = useBatchDelete(admin, 'REVENUE', query, data?.items ?? [], () => {
    if (data?.page && data.items.length) setParams(filterPage(params, 0));
    else setReload((value) => value + 1);
  });
  const columns = useRevenueColumns(reference);

  useEffect(() => {
    let active = true;
    setLoading(true);
    queueMicrotask(() => {
      if (!active) return;
      Promise.all([revenueApi.reference(), revenueApi.list(new URLSearchParams(query))])
        .then(([ref, listing]) => {
          if (active) {
            setReference(ref);
            setData(listing);
            setError('');
          }
        })
        .catch((cause) => {
          if (active) setError(errorMessage(cause));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [query, reload]);

  const headerExtra = (
    <Space orientation="horizontal" size={8} wrap>
      {isAdmin && admin && (
        <DeleteFilteredRevenue
          key={query}
          query={query}
          values={currentFilters}
          reference={reference}
          disabled={loading || !!error || !data}
          onDeleted={(count) => {
            batch.clearSelection();
            setParams(filterPage(params, 0));
            setReload((value) => value + 1);
            success(`已删除 ${count} 条计收记录`);
          }}
        />
      )}
      {canExport && (
        <CsvExportButton root="/api/v1/revenue/entries" query={query} filename="计收列表" />
      )}
      {canImport && (
        <ActionLink kind="import" to="/revenue/import">
          计收导入
        </ActionLink>
      )}
      {canCreate && (
        <ActionLink
          kind="create"
          onClick={listScroll.remember}
          to={{ pathname: '/revenue/new', search: rawQuery }}
          data-testid="revenue-create-link"
        >
          新增计收
        </ActionLink>
      )}
    </Space>
  );

  const summaryBar = data ? (
    <Space role="region" aria-label="当前筛选汇总" size={12} wrap>
      {[
        ['明细数', data.summary.total],
        ['未认定（含待审）', data.summary.unrecognized],
        ['已认定（含修改待审）', data.summary.recognized],
        ['待审核', data.summary.pending],
        ['生效认定金额（元）', money(data.summary.recognizedAmount)],
      ].map(([label, value]) => (
        <Typography.Text type="secondary" style={{ fontSize: 12 }} key={label}>
          {label}：<strong>{value}</strong>
        </Typography.Text>
      ))}
    </Space>
  ) : null;

  const feedback = error ? (
    <Space orientation="vertical" size={8} style={{ width: '100%' }}>
      {error && (
        <Alert
          type="error"
          showIcon
          title={error}
          action={<Button onClick={() => setReload((v) => v + 1)}>重试</Button>}
        />
      )}
    </Space>
  ) : undefined;

  const viewTools = (
    <LedgerViewTools
      accountId={accountId}
      route="/revenue"
      query={rawQuery}
      rules={filterRules}
      onChange={setParams}
      onRefresh={() => setReload((value) => value + 1)}
      loading={loading}
    />
  );
  return (
    <LedgerPageShell
      compact
      title="计收管理"
      headerExtra={
        <Space size={24} wrap>
          {summaryBar}
          {headerExtra}
        </Space>
      }
      data-testid="revenue-page"
      kpis={<RevenueNationalKpis key={reload} />}
      filters={
        <RevenueFilterBar
          reference={reference}
          values={currentFilters}
          loading={loading}
          onSearch={(next) => setParams(withLedgerSize(params, writeFilterValues(next), true))}
          onReset={() => setParams(withLedgerSize(params))}
        />
      }
      selectionAlert={
        admin && batch.selectedCount > 0
          ? {
              count: batch.selectedCount,
              onClear: batch.clearSelection,
              'data-testid': 'revenue-selection-alert',
            }
          : null
      }

      feedback={feedback}
      pagination={
        <LedgerPagination
          label="计收列表"
          disabled={loading}
          page={data?.page ?? 0}
          {...ledgerSizeProps(params, setParams)}
          totalElements={data?.totalElements ?? 0}
          onPageChange={(page) => setParams(filterPage(params, page))}
        />
      }
      overlays={
        recognizing && reference ? (
          <RecognitionFormModal
            entry={recognizing}
            reference={reference}
            onClose={() => setRecognizing(null)}
            onSaved={() => {
              setRecognizing(null);
              success('认定申请已提交');
              setReload((current) => current + 1);
            }}
          />
        ) : undefined
      }
    >
      {loading && viewTools}
      {loading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <PersonalizedTable
          sticky
          summary={
            data?.items.length ? (
              <span>
                本页合计（当前筛选，本页 {data.items.length} 条） · 本页认定金额（元）：
                {pageRevenue(data.items.map((entry) => entry.recognition?.amount))}
              </span>
            ) : undefined
          }
          heading={
            <>
              <Typography.Title
                level={5}
                id="revenue-list-title"
                style={{ margin: 0, fontSize: 15 }}
              >
                计收明细{' '}
                <Typography.Text type="secondary" className="tabular-nums" style={{ fontSize: 13 }}>
                  共 {data?.totalElements ?? 0} 条 · 元
                </Typography.Text>
              </Typography.Title>
              {viewTools}
            </>
          }
          list="REVENUE"
          accountId={accountId}
          label="计收明细清单"
          className="revenue-list-table"
          scrollLabel="计收明细横向滚动区域"
          rows={data?.items ?? []}
          loading={loading}
          resetEmpty={
            hasLedgerFilters(params) ? () => setParams(withLedgerSize(params)) : undefined
          }
          scrollRef={listScroll.table}
          selection={admin ? batch : undefined}
          columns={columns}
          actionWidth={canInitiate && data?.items.some((item) => item.canRecognize) ? 116 : 72}
          actions={(entry) => (
            <TableActionCell
              data-testid={`revenue-actions-${entry.id}`}
              items={[
                {
                  key: 'detail',
                  label: '详情',
                  'data-testid': `revenue-detail-${entry.id}`,
                  onClick: () => {
                    listScroll.remember();
                    void navigate(
                      { pathname: `/revenue/${entry.id}`, search: listScroll.state.listSearch },
                      { state: listScroll.state },
                    );
                  },
                },
                {
                  key: 'recognize',
                  label: '认定',
                  hidden: !(canInitiate && entry.canRecognize),
                  disabled: loading || !reference,
                  'data-testid': `revenue-recognize-${entry.id}`,
                  onClick: () => {
                    setRecognizing(entry);
                  },
                },
              ]}
            />
          )}
        />
      )}
    </LedgerPageShell>
  );
}
