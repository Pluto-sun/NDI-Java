import { PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Skeleton, Space, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Page } from '../../shared/api/http';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { AppModal } from '../../shared/ui/AppModal';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { filterPage, filterValues, replaceFilter } from '../../shared/ui/ledgerFilters';
import { cleanLedgerQuery, pageAmount, type LedgerRules } from '../../shared/ui/ledgerState';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { SchedulingNationalKpis } from './components/SchedulingNationalKpis';
import { ListPagination } from '../../shared/ui/ListPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { categories, productionApi, type Plan, type Reference } from './api';
import { useProductionColumns } from './components/ProductionColumns';
import { ProductionFilterBar, type ProductionFilterValues } from './components/ProductionFilterBar';

const filterRules: LedgerRules = {
  month: 'month',
  provinceId: 'id',
  cityId: 'id',
  category: categories.map((c) => c.code),
  search: 'text',
};

function readFilterValues(params: URLSearchParams): ProductionFilterValues {
  return {
    month: filterValues(params, 'month'),
    provinceId: filterValues(params, 'provinceId'),
    cityId: filterValues(params, 'cityId'),
    category: filterValues(params, 'category'),
    search: params.get('search') ?? '',
  };
}

function writeFilterValues(values: ProductionFilterValues): URLSearchParams {
  let next = new URLSearchParams();
  next = replaceFilter(next, 'month', values.month);
  next = replaceFilter(next, 'provinceId', values.provinceId);
  next = replaceFilter(next, 'cityId', values.cityId);
  next = replaceFilter(next, 'category', values.category);
  next = replaceFilter(next, 'search', values.search.trim());
  return next;
}

export function ProductionListPage({ admin, accountId }: { admin: boolean; accountId: string }) {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('production:export');
  const canImport = hasPermission('production:import');
  const canCreate = hasPermission('production:create');
  const canEdit = hasPermission('production:edit');

  const [params, setParams] = useSearchParams();
  const rawQuery = params.toString();
  const query = cleanLedgerQuery(rawQuery, filterRules).params.toString();
  const currentFilters = useMemo(() => readFilterValues(new URLSearchParams(query)), [query]);

  const [reference, setReference] = useState<Reference | null>(null);
  const [result, setResult] = useState<Page<Plan> | null>(null);
  const [error, setError] = useState('');
  const [deletedId, setDeletedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Plan | null>(null);

  const listScroll = useLedgerScroll(!loading && !!result);
  const columns = useProductionColumns();

  useEffect(() => {
    if (!deletedId) return;
    const timer = window.setTimeout(() => {
      setDeletedId((current) => (current === deletedId ? '' : current));
    }, 5_000);
    return () => window.clearTimeout(timer);
  }, [deletedId]);

  const load = useCallback(async () => {
    const request = new URLSearchParams(query);
    request.set('size', '20');
    const [ref, page] = await Promise.all([productionApi.reference(), productionApi.list(request)]);
    setReference(ref);
    setResult(page);
    setError('');
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load()
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '排产计划加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load, reload]);

  const batch = useBatchDelete(admin, 'PRODUCTION', query, result?.items ?? [], async () => {
    if (result?.page) setParams(filterPage(params, 0));
    else await load();
  });

  async function remove() {
    if (!action) return;
    setBusy(true);
    try {
      await productionApi.delete(action);
      setAction(null);
      setDeletedId(action.id);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败');
    } finally {
      setBusy(false);
    }
  }

  const headerExtra = (
    <Space orientation="horizontal" size={8} wrap>
      {canExport && (
        <CsvExportButton root="/api/v1/production/plans" query={query} filename="排产计划" />
      )}
      {canImport && (
        <Link
          to="/scheduling/import"
          state={{ listSearch: query }}
          className="ant-btn ant-btn-default ant-btn-color-default ant-btn-variant-outlined"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <UploadOutlined />
          排产导入
        </Link>
      )}
      {canCreate && (
        <Link
          to="/scheduling/new"
          state={{ listSearch: query }}
          className="ant-btn ant-btn-primary ant-btn-color-primary ant-btn-variant-solid"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          data-testid="production-create-link"
        >
          <PlusOutlined />
          新增排产
        </Link>
      )}
    </Space>
  );

  const feedback =
    (error && !action) || deletedId ? (
      <Space orientation="vertical" size={8} style={{ width: '100%' }}>
        {error && !action && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={<Button onClick={() => setReload((v) => v + 1)}>重试</Button>}
          />
        )}
        {deletedId && <Alert type="success" showIcon title="排产记录已删除" />}
      </Space>
    ) : undefined;

  return (
    <LedgerPageShell
      compact
      title="排产管理"
      headerExtra={headerExtra}
      data-testid="production-page"
      kpis={<SchedulingNationalKpis />}
      filters={
        <ProductionFilterBar
          reference={reference}
          values={currentFilters}
          loading={loading}
          onSearch={(next) => setParams(writeFilterValues(next))}
          onReset={() => setParams({})}
        />
      }
      selectionAlert={
        admin && batch.selectedCount > 0
          ? {
              count: batch.selectedCount,
              onClear: batch.clearSelection,
              'data-testid': 'production-selection-alert',
            }
          : null
      }
      toolbar={
        <Space orientation="vertical" size={4} style={{ width: '100%' }}>
          <LedgerViewTools
            accountId={accountId}
            route="/scheduling"
            query={rawQuery}
            rules={filterRules}
            labels={{
              month: '排产月份',
              provinceId: '省份',
              cityId: '地市',
              category: '三化分类',
              search: '搜索',
              ...Object.fromEntries(
                [...(reference?.provinces ?? []), ...(reference?.cities ?? [])].map((p) => [
                  p.id,
                  p.name,
                ]),
              ),
              ...Object.fromEntries(categories.map((c) => [c.code, c.label])),
            }}
            onChange={setParams}
            onRefresh={() => setReload((value) => value + 1)}
            loading={loading}
          />
        </Space>
      }
      feedback={feedback}
      pagination={
        <ListPagination
          label="排产计划"
          disabled={loading}
          page={result?.page ?? 0}
          totalPages={result?.totalPages ?? 0}
          totalElements={result?.totalElements ?? 0}
          onPageChange={(page) => setParams(filterPage(params, page))}
        />
      }
      overlays={
        <AppModal
          open={Boolean(action)}
          title="删除排产"
          width={440}
          okText="确认删除"
          cancelText="取消"
          okDanger
          submitting={busy}
          onOk={() => void remove()}
          onCancel={() => setAction(null)}
          data-testid="production-delete-modal"
        >
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
          {action && (
            <Typography.Paragraph style={{ margin: 0 }}>
              确认删除「{action.projectName}」在 {action.planMonth} 的排产记录？
            </Typography.Paragraph>
          )}
        </AppModal>
      }
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <PersonalizedTable
          sticky
          summary={
            result?.items.length ? (
              <span>
                本页合计（当前筛选，本页 {result.items.length} 条） ·{' '}
                {categories.map((c) => (
                  <span key={c.code}>
                    {c.label}（万元）：{pageAmount(result.items.map((plan) => plan[c.amount]))}{' '}
                  </span>
                ))}
              </span>
            ) : undefined
          }
          heading={
            <Typography.Title level={5} style={{ margin: 0, fontSize: 15 }}>
              排产明细{' '}
              <Typography.Text type="secondary" className="tabular-nums" style={{ fontSize: 13 }}>
                共 {result?.totalElements ?? 0} 条 · 万元
              </Typography.Text>
            </Typography.Title>
          }
          list="PRODUCTION"
          accountId={accountId}
          label="排产计划清单"
          className="production-table"
          scrollRef={listScroll.table}
          scrollLabel="排产明细横向滚动区域"
          rows={result?.items ?? []}
          loading={loading}
          emptyText="暂无排产记录，调整筛选条件或新增排产。"
          selection={admin ? batch : undefined}
          columns={columns}
          actions={(plan) => (
            <TableActionCell
              data-testid={`production-actions-${plan.id}`}
              items={[
                {
                  key: 'detail',
                  label: canEdit && plan.writable ? '编辑' : '详情',
                  'data-testid': `production-detail-${plan.id}`,
                  onClick: () => {
                    listScroll.remember();
                    void navigate(
                      {
                        pathname: `/scheduling/${plan.id}`,
                        search: new URLSearchParams({
                          ...(query ? { from: query } : {}),
                          ...(canEdit && plan.writable ? { mode: 'edit' } : {}),
                        }).toString(),
                      },
                      { state: listScroll.state },
                    );
                  },
                },
                {
                  key: 'delete',
                  label: '删除',
                  danger: true,
                  hidden: !admin,
                  'data-testid': `production-delete-${plan.id}`,
                  onClick: () => {
                    setError('');
                    setAction(plan);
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
