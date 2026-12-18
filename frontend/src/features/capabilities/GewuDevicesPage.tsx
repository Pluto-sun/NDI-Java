import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { requestAt, requestBlobAt, jsonBody } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { LedgerListPage } from '../../shared/ui/LedgerListPage';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { ListPagination } from '../../shared/ui/ListPagination';
import { useLedgerFilterDraft, filterPage } from '../../shared/ui/ledgerFilters';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { downloadWorkbook } from '../../shared/imports/importWizard';
import { DeviceEditor, DeviceFiles, deviceFields } from './GewuDeviceDetails';
import { GewuArchiveUpload } from './GewuArchiveUpload';
import { usePermissions } from '../../shared/auth/PermissionContext';
const root = '/api/v1/capability/gewu-devices';
type Row = {
  id: string;
  version: number;
  deploymentId: string;
  month: string;
  provinceName: string;
  cityName: string;
  customerName: string;
  projectName: string;
  reviewerName: string;
  industry: string;
  fields: Record<string, string>;
};
type Device = {
  id: string;
  deploymentId: string;
  month: string;
  fields: Record<string, string>;
  version: number;
};
type Reference = {
  provinces: { id: string; name: string }[];
  cities: { id: string; provinceId: string; name: string }[];
  canMaintain: boolean;
};
type Listing = {
  items: Row[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  canMaintain: boolean;
};
export function GewuDevicesPage({ accountId }: { accountId: string }) {
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('capability.gewu_devices:export');
  const canImport = hasPermission('capability.gewu_devices:import');
  const canDelete = hasPermission('capability.gewu_devices:delete');
  const canEdit = hasPermission('capability.gewu_devices:edit');
  const [params, setParams] = useSearchParams(),
    query = params.toString(),
    draft = useLedgerFilterDraft(query);
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([
        requestAt<Listing>(root, '?' + query, { signal }),
        requestAt<Reference>(root, '/reference-data', { signal }),
      ]),
    [query],
  );
  const result = useLiveQuery(load, '设备明细加载失败');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const scroll = useLedgerScroll(!result.busy && !!result.data);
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
  const value = (row: Row, field: string) =>
    ({
      统计月份: row.month,
      接口人: row.reviewerName,
      所属行业: row.industry,
      所属省分: row.provinceName,
      所属地市: row.cityName,
      客户名称: row.customerName,
      项目名称: row.projectName,
    })[field] ??
    row.fields[field] ??
    '—';
  const exportScopeHint = `导出范围：${params.get('from') || '不限起月'} 至 ${params.get('to') || '不限止月'}，包含两端月份及当前筛选，附件不导出。`;
  return (
    <LedgerListPage>
      <div className="page-heading">
        <div className="inline-actions">
          {canEdit && <GewuArchiveUpload key={accountId} />}
          {canExport && <CsvExportButton root={root} query={query} filename="已部署格物项目明细" />}
          {canExport && (
            <span className="title-with-tip">
              <button
                className="secondary-button"
                disabled={busy || !data}
                title={exportScopeHint}
                onClick={exportRows}
              >
                导出 Excel
              </button>
              <InfoTooltip content={exportScopeHint} label="导出范围说明" align="right" />
            </span>
          )}
          {canImport && (
            <Link className="primary-button" to="/capability/gewu-devices/import">
              设备明细导入
            </Link>
          )}
        </div>
      </div>
      <form
        className="filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          setParams(draft.apply());
        }}
      >
        <label className="filter-w-date">
          起始统计月份
          <MonthPicker
            value={draft.text('from')}
            onChange={(v) => draft.change('from', v)}
            aria-label="起始统计月份"
          />
        </label>
        <label className="filter-w-date">
          结束统计月份
          <MonthPicker
            value={draft.text('to')}
            onChange={(v) => draft.change('to', v)}
            aria-label="结束统计月份"
          />
        </label>
        <label className="filter-w-sm">
          省份
          <Select
            value={draft.text('provinceId')}
            onChange={(e) => draft.change('provinceId', e.target.value)}
          >
            <option value="">全部省份</option>
            {reference?.provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="filter-w-lg">
          项目名称
          <input
            value={draft.text('project')}
            maxLength={300}
            onChange={(e) => draft.change('project', e.target.value)}
          />
        </label>
        <label className="filter-w-md">
          客户名称
          <input
            value={draft.text('customer')}
            maxLength={300}
            onChange={(e) => draft.change('customer', e.target.value)}
          />
        </label>
        <div className="filter-actions">
          <button className="primary-button">查询</button>
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              draft.reset();
              setParams({});
            }}
          >
            重置
          </button>
        </div>
      </form>
      {(error || result.error) && <Feedback tone="error">{error || result.error}</Feedback>}
      {data ? (
        <section className="panel">
          <PersonalizedTable
            heading={
              <h2>
                设备明细 <span>共 {data.totalElements} 条</span>
              </h2>
            }
            className="two-line-register"
            scrollLabel="设备明细滚动区域"
            list="GEWU_DEVICE"
            accountId={accountId}
            rows={data.items}
            selection={canDelete ? batch : undefined}
            label="已部署格物项目明细"
            scrollRef={scroll.table}
            columns={[
              '统计月份',
              '接口人',
              '所属省分',
              '所属地市',
              '客户名称',
              '项目名称',
              '所属行业',
              ...deviceFields,
            ].map((f) => ({
              id: f,
              label: f,
              width: ['项目名称', '客户名称', '物模型 TDL'].includes(f) ? 220 : 160,
              cell: (row: Row) => <TruncatedText twoLines text={value(row, f)} />,
            }))}
            actions={(row) => (
              <Link
                className="secondary-button compact-button"
                onClick={scroll.remember}
                to={`/capability/gewu-devices/${row.id}?fromList=${encodeURIComponent('/capability/gewu-devices' + (query ? '?' + query : ''))}`}
              >
                详情
              </Link>
            )}
          />
          {!data.items.length && (
            <p className="empty-state">暂无设备明细，可调整筛选或从已有部署项目导入。</p>
          )}
          <ListPagination
            label="设备明细"
            page={data.page}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            onPageChange={(p) => setParams(filterPage(params, p))}
          />
        </section>
      ) : (
        !result.error && <Loading />
      )}
    </LedgerListPage>
  );
}
export function GewuDeviceDetailPage() {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.gewu_devices:edit');
  const canDelete = hasPermission('capability.gewu_devices:delete');
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const from = params.get('fromList');
  const listPath = '/capability/gewu-devices';
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([
        requestAt<{
          device: Device;
          parentFields: Record<string, string>;
          canMaintain: boolean;
          canDelete: boolean;
        }>(root, '/' + id, { signal }),
        requestAt<Reference>(root, '/reference-data', { signal }),
      ]),
    [id],
  );
  const result = useLiveQuery(load, '设备详情加载失败'),
    [editing, setEditing] = useState(false);
  const item = result.data?.[0].device;
  const deletion = useBatchDelete(
    canDelete && !!result.data?.[0].canDelete,
    'GEWU_DEVICE',
    id ?? '',
    item ? [item] : [],
    () => navigate(from?.startsWith(listPath + '?') ? from : listPath, { replace: true }),
    true,
  );
  return (
    <section className="ledger-detail-page">
      <LedgerDetailActions>
        {canDelete && result.data?.[0].canDelete && item && (
          <button className="secondary-button danger" onClick={() => deletion.deleteOne(item)}>
            删除明细
          </button>
        )}
        {canEdit && result.data?.[0].canMaintain && item && (
          <button className="primary-button" onClick={() => setEditing(true)}>
            编辑明细
          </button>
        )}
      </LedgerDetailActions>
      {deletion.toolbar}
      <div className="ledger-detail-body">
        {result.error && <Feedback tone="error">{result.error}</Feedback>}
        {item && (
          <section className="panel">
            <h2>{item.fields['接入设备名称']}</h2>
            <dl className="facts">
              {['接口人', '所属省分', '所属地市', '客户名称', '项目名称', '所属行业'].map((k) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{result.data![0].parentFields[k] || '—'}</dd>
                </div>
              ))}
              <div>
                <dt>统计月份</dt>
                <dd>{item.month}</dd>
              </div>
              {deviceFields.map((f) => (
                <div
                  key={f}
                  className={f === '物模型 TDL' || f === '主要工艺' ? 'facts-span-full' : undefined}
                >
                  <dt>{f}</dt>
                  <dd>{item.fields[f] || '—'}</dd>
                </div>
              ))}
            </dl>
            <DeviceFiles
              endpoint={`/api/v1/capability/gewu-deployments/${item.deploymentId}/devices/${item.id}/files`}
              editable={canEdit && !!result.data?.[0].canMaintain}
            />
          </section>
        )}
        {editing && item && (
          <DeviceEditor
            item={item}
            onClose={() => setEditing(false)}
            save={async (input) => {
              await requestAt(
                `/api/v1/capability/gewu-deployments/${item.deploymentId}/devices`,
                '/' + item.id,
                { method: 'PUT', ...jsonBody({ version: item.version, device: input }) },
              );
              setEditing(false);
              await result.refresh();
            }}
          />
        )}
      </div>
    </section>
  );
}
export function ImportGewuDevicesPage() {
  const load = useCallback(
      (signal: AbortSignal) =>
        requestAt<Reference>(root, '/reference-data?purpose=import', { signal }),
      [],
    ),
    reference = useLiveQuery(load, '设备字典加载失败');
  if (reference.error) return <Feedback tone="error">{reference.error}</Feedback>;
  if (!reference.data) return <Loading />;
  return (
    <ImportWizardPage
      config={{
        api: tabularImportApi(root),
        title: '已部署格物项目明细',
        province: {
          field: '所属省分',
          names: reference.data.provinces.map(({ name }) => name),
          cityField: '所属地市',
        },
        backTo: '/capability/gewu-devices',
        amountFields: [],
        multilineFields: ['物模型 TDL', '主要工艺'],
        rowFieldGroups: [
          {
            title: '归属项目',
            fields: [
              '统计月份',
              '接口人',
              '所属省分',
              '所属地市',
              '客户名称',
              '项目名称',
              '所属行业',
            ],
          },
          {
            title: '设备接入信息',
            fields: [
              '接入设备名称',
              '当月新增接入设备数量',
              '设备厂商名称',
              '设备是否可直接连网',
              '设备连网方式',
              '接入协议（平台侧）',
              '接入协议（设备侧）',
              '协议插件',
              '日均数据采集量（条）',
            ],
          },
          {
            title: '物模型与工艺场景',
            fields: [
              '使用物模型名称',
              '所属工厂',
              '所属车间',
              '所属产线',
              '主要工艺',
              '物模型 TDL',
            ],
          },
        ],
        rowTitleFields: ['项目名称', '接入设备名称'],
        rowLocationFields: ['所属省分', '所属地市'],
        noDuplicateMessage: '设备明细不做业务判重，重复导入将新增明细。',
        uploadHint:
          '统计月份为 YYYY-MM；按省市、客户名称与项目名称精确匹配已有部署项目。只导入文字与设备字段，不读取图片、链接及附件。重复导入将新增明细。',
        previewHint: '确认后新增所选设备明细，其他行放弃。',
        fieldOptions: (f, v) =>
          f === '设备是否可直接连网'
            ? ['是', '否']
            : f === '所属省分'
              ? reference.data!.provinces.map((p) => p.name)
              : f === '所属地市'
                ? reference
                    .data!.cities.filter(
                      (c) =>
                        reference.data!.provinces.find((p) => p.name === v['所属省分'])?.id ===
                        c.provinceId,
                    )
                    .map((c) => c.name)
                : undefined,
      }}
    />
  );
}
