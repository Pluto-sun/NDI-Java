import { hasLedgerFilters } from '../../shared/ui/ledgerFilters';
import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { drawerSearch } from '../../shared/ui/ledgerDrawer';
import { useFeedback, confirmDanger } from '../../shared/ui/feedbackService';
import { ActionLink, ActionButton } from '../../shared/ui/ActionButton';
import { fitVisibleColumn } from './visibleColumn';
import '../../shared/ui/managementLedger.css';
import './capabilityLedger.css';
import { CapabilitySummary } from './CapabilitySummary';
import { CapabilityViewTools } from './CapabilityViewTools';
import { useCapabilityQuery, useCapabilityList } from './useCapabilityQuery';
import { Skeleton } from 'antd';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { requestBlobAt, type Page } from '../../shared/api/http';
import { downloadWorkbook } from '../../shared/imports/importWizard';
import {
  PersonalizedTable,
  type BusinessColumn,
} from '../../shared/list-columns/PersonalizedTable';
import { AppModal } from '../../shared/ui/AppModal';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { Feedback } from '../../shared/ui/Feedback';
import { filterPage } from '../../shared/ui/ledgerFilters';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination, ledgerSizeProps } from '../../shared/ui/LedgerPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';

import { DeploymentFilters } from './DeploymentFilters';

import { usePermissions } from '../../shared/auth/PermissionContext';

import { DeploymentEditor } from './DeploymentEditor';
import { api, columns, counters, Deployment, Reference, root, title } from './deploymentModel';
export function GewuDeploymentsPage({ admin, accountId }: { admin: boolean; accountId: string }) {
  const [exporting, setExporting] = useState(false),
    [exportError, setExportError] = useState('');
  const [params, setParams] = useCapabilityQuery('gewu');
  const navigate = useNavigate();
  const query = params.toString();

  const [editor, setEditor] = useState<'new' | null>(null);
  const [deleting, setDeleting] = useState<Deployment | null>(null);
  const { success } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(
    (signal: AbortSignal) => api<Page<Deployment>>(`?${query}`, { signal }),
    [query],
  );
  const loadReference = useCallback(
    (signal: AbortSignal) => api<Reference>('/reference-data', { signal }),
    [],
  );
  const listing = useCapabilityList(load, '部署清单加载失败');
  const reference = useCapabilityList(loadReference, '组织目录加载失败');
  const data = listing.data;
  const ref = reference.data;
  const listScroll = useLedgerScroll(accountId, !!data);
  const batch = useBatchDelete(admin, 'GEWU', query, data?.items ?? [], async () => {
    if (data?.page) setParams(filterPage(params, 0));
    else await listing.refresh();
  });
  const { hasPermission } = usePermissions();

  const canExport = hasPermission('capability.gewu:export');
  const canImport = hasPermission('capability.gewu:import');
  const canCreate = hasPermission('capability.gewu:create');

  const viewTools = (
    <CapabilityViewTools
      kind={'gewu'}
      accountId={accountId}
      loading={listing.busy}
      onRefresh={listing.refresh}
    />
  );
  return (
    <LedgerPageShell
      compact
      data-testid="capability-list"
      className="tabular-nums capability-ledger"
      title="已部署格物项目清单"
      headerExtra={
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {canExport && (
            <>
              <CsvExportButton root={root} query={query} filename="已部署格物项目清单" />
              <ActionButton
                kind="export"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true);
                  setExportError('');
                  try {
                    downloadWorkbook(
                      await requestBlobAt(root, '/export?' + params.toString()),
                      '已部署格物项目清单.xlsx',
                    );
                  } catch (e) {
                    setExportError(e instanceof Error ? e.message : '导出失败');
                  } finally {
                    setExporting(false);
                  }
                }}
              >
                导出 Excel
              </ActionButton>
            </>
          )}
          {canImport && (
            <ActionLink kind="import" to="/capability/gewu/import">
              Excel 导入
            </ActionLink>
          )}
          {canCreate && (
            <ActionButton kind="create" disabled={!ref} onClick={() => setEditor('new')}>
              新增部署
            </ActionButton>
          )}
        </div>
      }
    >
      <div className="capability-content" ref={fitVisibleColumn}>
        {exportError && <Feedback tone="error">{exportError}</Feedback>}
        {reference.error && <Feedback tone="error">{reference.error}</Feedback>}
        {listing.error && <Feedback tone="error">{listing.error}</Feedback>}
        {ref && <DeploymentFilters reference={ref} loading={listing.busy} />}
        {listing.busy && listing.data && <Skeleton active paragraph={{ rows: 2 }} title={false} />}
        {!data && viewTools}
        {!data && listing.busy && <Skeleton active paragraph={{ rows: 8 }} title={false} />}
        {data && (
          <section
            style={{ minHeight: 280, minWidth: 0 }}
            aria-busy={listing.busy}
            aria-label="格物部署记录"
          >
            <PersonalizedTable
              fixedLayout
              summary={
                data.items.length > 0 && (
                  <CapabilitySummary
                    rows={data.items}
                    fields={{
                      物模型总数: '个',
                      接入设备总数量: '台',
                      协议数量: '个',
                      日均上报数据量: '条',
                    }}
                  />
                )
              }
              resetEmpty={
                hasLedgerFilters(params) ? () => setParams(withLedgerSize(params)) : undefined
              }
              heading={
                <>
                  <h2>
                    部署记录 <span>共 {data.totalElements} 条</span>
                  </h2>
                  {viewTools}
                </>
              }
              list="GEWU"
              accountId={accountId}
              label={title}
              className="two-line-register"
              scrollRef={listScroll.table}
              scrollClassName="gewu-scroll"
              scrollLabel="格物部署明细横向滚动区域"
              rows={data.items}
              selection={admin ? batch : undefined}
              columns={[
                ...columns.map<BusinessColumn<Deployment>>((field) => ({
                  id: field,
                  label: field,
                  width:
                    field === '项目名称'
                      ? 220
                      : field === '客户名称' || field === '备注'
                        ? 190
                        : field === '省份' || field === '地市' || field === '接口人'
                          ? 100
                          : 150,
                  className: counters.includes(field) ? 'tabular-nums' : undefined,
                  cell: (item) => <TruncatedText twoLines text={item.fields[field] || '—'} />,
                })),
                {
                  id: 'updated-at',
                  label: '更新时间',
                  width: 170,
                  className: 'tabular-nums',
                  cell: (item) => <TruncatedText twoLines text={item.fields['更新时间'] || '—'} />,
                },
              ]}
              actionWidth={
                data.items.some((item) => item.canMaintainDevices)
                  ? admin
                    ? 148
                    : 116
                  : admin
                    ? 116
                    : 72
              }
              actions={(item) => (
                <TableActionCell
                  items={[
                    {
                      key: 'details',
                      label: '详情',
                      onClick: () => {
                        listScroll.remember();
                        navigate(
                          {
                            pathname: '/capability/gewu/' + item.id,
                            search: listScroll.state.listSearch,
                          },
                          { state: listScroll.state },
                        );
                      },
                    },
                    {
                      key: 'add',
                      label: '新增明细',
                      hidden: !item.canMaintainDevices,
                      onClick: () => {
                        listScroll.remember();
                        navigate(
                          {
                            pathname: '/capability/gewu/' + item.id,
                            search: drawerSearch(listScroll.state.listSearch, 'device=new'),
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
                      onClick: () => {
                        setError('');
                        setDeleting(item);
                      },
                    },
                  ]}
                />
              )}
            />
            <LedgerPagination
              label={title}
              page={data.page}
              totalElements={data.totalElements}
              {...ledgerSizeProps(params, setParams)}
              disabled={listing.busy}
              onPageChange={(page) => {
                const next = new URLSearchParams(params);
                next.set('page', String(page));
                setParams(next);
              }}
            />
          </section>
        )}
        {editor && ref && (
          <DeploymentEditor
            reference={ref}
            item={null}
            onClose={() => setEditor(null)}
            onSaved={() => {
              setEditor(null);
              void listing.refresh();
            }}
          />
        )}
        {admin && deleting && (
          <AppModal
            open
            {...confirmDanger('删除部署记录', '删除部署')}
            onOk={async () => {
              setBusy(true);
              setError('');
              try {
                await api(`/${deleting.id}?version=${deleting.version}`, { method: 'DELETE' });
                setDeleting(null);
                success('部署记录已删除');
                if (data?.items.length === 1 && data.page > 0) {
                  const next = new URLSearchParams(params);
                  next.set('page', String(data.page - 1));
                  setParams(next);
                } else void listing.refresh();
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : '删除失败');
              } finally {
                setBusy(false);
              }
            }}
            submitting={busy}
            onCancel={() => setDeleting(null)}
          >
            <p>删除「{deleting.fields['项目名称']}」的这套部署记录？</p>
            {error && <Feedback tone="error">{error}</Feedback>}
          </AppModal>
        )}
      </div>
    </LedgerPageShell>
  );
}

export { GewuDeploymentDetailPage } from './GewuDeploymentDetailPage';
export { ImportGewuDeploymentsPage } from './ImportGewuDeploymentsPage';
