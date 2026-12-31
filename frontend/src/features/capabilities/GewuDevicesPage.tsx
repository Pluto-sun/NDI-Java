import { hasLedgerFilters } from '../../shared/ui/ledgerFilters';
import { withLedgerSize } from '../../shared/ui/ledgerFilters';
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
import { requestAt, requestBlobAt } from '../../shared/api/http';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { downloadWorkbook } from '../../shared/imports/importWizard';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { filterPage } from '../../shared/ui/ledgerFilters';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination, ledgerSizeProps } from '../../shared/ui/LedgerPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { deviceColumns } from './deviceColumns';
import { DeviceFilters } from './DeviceFilters';
import { Listing, Reference, root } from './deviceListModel';
import { GewuArchiveUpload } from './GewuArchiveUpload';
export function GewuDevicesPage({ accountId }: { accountId: string }) {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('capability.gewu_devices:export');
  const canImport = hasPermission('capability.gewu_devices:import');
  const canDelete = hasPermission('capability.gewu_devices:delete');
  const canEdit = hasPermission('capability.gewu_devices:edit');
  const [params, setParams] = useCapabilityQuery('gewu-devices'),
    query = params.toString();
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([
        requestAt<Listing>(root, '?' + query, { signal }),
        requestAt<Reference>(root, '/reference-data', { signal }),
      ]),
    [query],
  );
  const result = useCapabilityList(load, '设备明细加载失败');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const scroll = useLedgerScroll(accountId, !result.busy && !!result.data);
  const data = result.data?.[0],
    reference = result.data?.[1];
  const batch = useBatchDelete(canDelete, 'GEWU_DEVICE', query, data?.items ?? [], result.refresh);
  const exportRows = async () => {
    setBusy(true);
    setError('');
    try {
      downloadWorkbook(await requestBlobAt(root, '/export?' + query), '已部署格物项目明细.xlsx');
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出失败');
    } finally {
      setBusy(false);
    }
  };
  const exportScopeHint = `导出范围：${params.get('from') || '不限起月'} 至 ${params.get('to') || '不限止月'}，包含两端月份及当前筛选，附件不导出。`;
  const viewTools = (
    <CapabilityViewTools
      kind={'gewu-devices'}
      accountId={accountId}
      loading={result.busy}
      onRefresh={result.refresh}
    />
  );
  return (
    <LedgerPageShell
      compact
      data-testid="capability-list"
      className="tabular-nums capability-ledger"
      title="已部署格物项目明细"
      headerExtra={
        <div className="inline-actions">
          {canEdit && <GewuArchiveUpload key={accountId} />}
          {canExport && <CsvExportButton root={root} query={query} filename="已部署格物项目明细" />}
          {canExport && (
            <span className="title-with-tip">
              <ActionButton
                data-testid="gewu-device-export-btn"
                kind="export"
                disabled={busy || !data}
                title={exportScopeHint}
                onClick={exportRows}
              >
                导出 Excel
              </ActionButton>
              <InfoTooltip content={exportScopeHint} label="导出范围说明" align="right" />
            </span>
          )}
          {canImport && (
            <ActionLink
              data-testid="gewu-device-import-link"
              kind="import"
              to="/capability/gewu-devices/import"
            >
              设备明细导入
            </ActionLink>
          )}
        </div>
      }
    >
      <div className="capability-content" ref={fitVisibleColumn}>
        <DeviceFilters reference={reference} loading={result.busy} />
        {result.busy && result.data && <Skeleton active paragraph={{ rows: 2 }} title={false} />}
        {!data && viewTools}
        {(error || result.error) && <Feedback tone="error">{error || result.error}</Feedback>}
        {data ? (
          <section style={{ minHeight: 280, minWidth: 0 }}>
            <PersonalizedTable
              fixedLayout
              summary={
                data.items.length > 0 && (
                  <CapabilitySummary
                    rows={data.items}
                    fields={{ 当月新增接入设备数量: '台', '日均数据采集量（条）': '条' }}
                  />
                )
              }
              resetEmpty={
                hasLedgerFilters(params) ? () => setParams(withLedgerSize(params)) : undefined
              }
              heading={
                <>
                  <h2>
                    设备明细 <span>共 {data.totalElements} 条</span>
                  </h2>
                  {viewTools}
                </>
              }
              className="two-line-register"
              scrollLabel="设备明细滚动区域"
              list="GEWU_DEVICE"
              accountId={accountId}
              rows={data.items}
              selection={canDelete ? batch : undefined}
              label="已部署格物项目明细"
              scrollRef={scroll.table}
              columns={deviceColumns}
              actions={(item) => (
                <TableActionCell
                  items={[
                    {
                      key: 'details',
                      label: '详情',
                      onClick: () => {
                        scroll.remember();
                        navigate(
                          {
                            pathname: '/capability/gewu-devices/' + item.id,
                            search: scroll.state.listSearch,
                          },
                          { state: scroll.state },
                        );
                      },
                    },
                  ]}
                />
              )}
            />
            <LedgerPagination
              label="设备明细"
              page={data.page}
              {...ledgerSizeProps(params, setParams)}
              totalElements={data.totalElements}
              onPageChange={(p) => setParams(filterPage(params, p))}
            />
          </section>
        ) : (
          !result.error && <Skeleton active paragraph={{ rows: 8 }} title={false} />
        )}
      </div>
    </LedgerPageShell>
  );
}
export { GewuDeviceDetailPage } from './GewuDeviceDetailPage';
export { ImportGewuDevicesPage } from './ImportGewuDevicesPage';
