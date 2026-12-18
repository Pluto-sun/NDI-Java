import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { downloadWorkbook } from '../../shared/imports/importWizard';
import { GewuDeviceDetails } from './GewuDeviceDetails';
import { LedgerListPage } from '../../shared/ui/LedgerListPage';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { MultiSelect } from '../../shared/ui/MultiSelect';
import { filterPage, useLedgerFilterDraft, locationOptions } from '../../shared/ui/ledgerFilters';
import {
  PersonalizedTable,
  type BusinessColumn,
} from '../../shared/list-columns/PersonalizedTable';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { jsonBody, requestAt, requestBlobAt, type Page } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { ListPagination } from '../../shared/ui/ListPagination';
import { Modal } from '../../shared/ui/Modal';
import { Select } from '../../shared/ui/Select';
import { usePermissions } from '../../shared/auth/PermissionContext';
import './gewu-deployments.css';

const root = '/api/v1/capability/gewu-deployments';
const api = <T,>(path: string, init?: RequestInit) => requestAt<T>(root, path, init);
const title = '已部署格物项目清单';
const primary = [
  '接口人',
  '省份',
  '地市',
  '客户名称',
  '项目名称',
  '制造类型',
  '国民经济行业分类',
  '所属行业',
  '部署版本',
  '上一周期是否已接设备',
];
const counters = ['物模型总数', '接入设备总数量', '协议数量', '日均上报数据量'];
const optional = [...counters, '设备接入日期', '是否最新工具包', '是否可升级工具包', '备注'];
const columns = [
  '项目名称',
  '客户名称',
  '省份',
  '地市',
  '接口人',
  ...primary.slice(5),
  ...optional,
];

interface Input {
  provinceId: string;
  cityId: string;
  fields: Record<string, string>;
}
interface Deployment extends Input {
  canMaintainDevices?: boolean;
  id: string;
  version: number;
}
interface Reference {
  provinces: { id: string; name: string }[];
  cities: { id: string; provinceId: string; name: string }[];
  options: Record<string, string[]>;
}

function LocationFields({
  value,
  reference,
  onChange,
  required,
}: {
  value: Pick<Input, 'provinceId' | 'cityId'>;
  reference: Reference;
  onChange: (location: Pick<Input, 'provinceId' | 'cityId'>) => void;
  required?: boolean;
}) {
  return (
    <>
      <label className="facts-form-item">
        <span className="facts-form-label">省份{required ? ' *' : ''}</span>
        <span className="facts-form-control">
          <Select
            required={required}
            value={value.provinceId}
            onChange={(event) => onChange({ provinceId: event.target.value, cityId: '' })}
          >
            <option value="">{required ? '请选择省份' : '全部省份'}</option>
            {reference.provinces.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </span>
      </label>
      <label className="facts-form-item">
        <span className="facts-form-label">地市{required ? ' *' : ''}</span>
        <span className="facts-form-control">
          <Select
            required={required}
            value={value.cityId}
            disabled={required && !value.provinceId}
            onChange={(event) =>
              onChange({ provinceId: value.provinceId, cityId: event.target.value })
            }
          >
            <option value="">{required ? '请选择地市' : '全部地市'}</option>
            {reference.cities
              .filter((item) => !value.provinceId || item.provinceId === value.provinceId)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </Select>
        </span>
      </label>
    </>
  );
}

export function GewuDeploymentsPage({ admin, accountId }: { admin: boolean; accountId: string }) {
  const [exporting, setExporting] = useState(false),
    [exportError, setExportError] = useState('');
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const draft = useLedgerFilterDraft(query);
  const [editor, setEditor] = useState<'new' | null>(null);
  const [deleting, setDeleting] = useState<Deployment | null>(null);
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
  const listing = useLiveQuery(load, '部署清单加载失败');
  const reference = useLiveQuery(loadReference, '组织目录加载失败');
  const data = listing.data;
  const ref = reference.data;
  const cities = ref?.cities ?? [];
  const cityFilter = locationOptions(draft.values('provinceId'), cities, draft.values('cityId'));
  const listScroll = useLedgerScroll(!!data);
  const batch = useBatchDelete(admin, 'GEWU', query, data?.items ?? [], async () => {
    if (data?.page) setParams(filterPage(params, 0));
    else await listing.refresh();
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setParams(draft.apply());
  }
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.gewu:edit');
  const canExport = hasPermission('capability.gewu:export');
  const canImport = hasPermission('capability.gewu:import');
  const canCreate = hasPermission('capability.gewu:create');

  return (
    <LedgerListPage>
      <div className="page-heading gewu-page-heading">
        <div className="gewu-actions">
          {canExport && (
            <>
              <CsvExportButton root={root} query={query} filename="已部署格物项目清单" />
              <button
                className="secondary-button"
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
              </button>
            </>
          )}
          {canImport && (
            <Link className="secondary-button" to="/capability/gewu/import">
              Excel 导入
            </Link>
          )}
          {canCreate && (
            <button className="primary-button" disabled={!ref} onClick={() => setEditor('new')}>
              新增部署
            </button>
          )}
        </div>
      </div>
      {exportError && <Feedback tone="error">{exportError}</Feedback>}
      {reference.error && <Feedback tone="error">{reference.error}</Feedback>}
      {listing.error && <Feedback tone="error">{listing.error}</Feedback>}
      {ref && (
        <form className="filter-bar gewu-filters" aria-label="格物部署筛选" onSubmit={submit}>
          <MultiSelect
            className="filter-w-sm"
            label="省分"
            values={draft.values('provinceId')}
            options={ref.provinces.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(values) => draft.provinces(values, cities)}
          />
          <MultiSelect
            className="filter-w-sm"
            label="地市"
            {...cityFilter}
            onChange={(values) => draft.change('cityId', values)}
          />
          <label className="filter-w-md">
            部署版本
            <input
              value={draft.text('deploymentVersion')}
              maxLength={100}
              onChange={(event) => draft.change('deploymentVersion', event.target.value)}
            />
          </label>
          <MultiSelect
            className="filter-w-sm"
            label="上一周期设备接入"
            values={draft.values('connected')}
            options={['是', '否'].map((label) => ({ value: label, label }))}
            onChange={(values) => draft.change('connected', values)}
          />
          <label className="filter-w-lg">
            关键词
            <input
              placeholder="项目、客户或接口人"
              maxLength={300}
              value={draft.text('search')}
              onChange={(event) => draft.change('search', event.target.value)}
            />
          </label>
          <div className="gewu-actions filter-actions">
            <button className="primary-button" disabled={listing.busy}>
              查询
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                draft.reset();
                setParams({});
              }}
            >
              重置
            </button>
          </div>
        </form>
      )}
      {!data && listing.busy && <Loading />}
      {data && (
        <section className="panel gewu-register" aria-busy={listing.busy} aria-label="格物部署记录">
          <PersonalizedTable
            heading={
              <h2>
                部署记录 <span>共 {data.totalElements} 条</span>
              </h2>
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
            columns={columns.map<BusinessColumn<Deployment>>((field) => ({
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
              className: counters.includes(field) ? 'gewu-numeric' : undefined,
              cell: (item) => <TruncatedText twoLines text={item.fields[field] || '—'} />,
            }))}
            actionWidth={admin ? 240 : 180}
            actions={(item) => (
              <div className="gewu-actions">
                <Link
                  className="secondary-button compact-button"
                  to={{
                    pathname: `/capability/gewu/${item.id}`,
                    search: query ? new URLSearchParams({ from: query }).toString() : undefined,
                  }}
                  state={listScroll.state}
                  onClick={listScroll.remember}
                >
                  详情
                </Link>
                {item.canMaintainDevices && (
                  <Link
                    className="secondary-button compact-button"
                    to={`/capability/gewu/${item.id}?${new URLSearchParams({ device: 'new', from: query })}`}
                    state={listScroll.state}
                    onClick={listScroll.remember}
                  >
                    新增明细
                  </Link>
                )}
                {admin && (
                  <button
                    type="button"
                    className="secondary-button compact-button danger"
                    onClick={() => {
                      setError('');
                      setDeleting(item);
                    }}
                  >
                    删除
                  </button>
                )}
              </div>
            )}
          />
          {!data.items.length && <p className="empty-state">暂无符合筛选条件的部署记录</p>}
          <ListPagination
            label={title}
            page={data.page}
            totalElements={data.totalElements}
            totalPages={data.totalPages}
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
        <Modal title="删除部署记录" busy={busy} onClose={() => setDeleting(null)}>
          <p>删除「{deleting.fields['项目名称']}」的这套部署记录？</p>
          {error && <Feedback tone="error">{error}</Feedback>}
          <div className="dialog-actions">
            <button className="secondary-button" disabled={busy} onClick={() => setDeleting(null)}>
              取消
            </button>
            <button
              className="primary-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  await api(`/${deleting.id}?version=${deleting.version}`, { method: 'DELETE' });
                  setDeleting(null);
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
            >
              删除部署
            </button>
          </div>
        </Modal>
      )}
    </LedgerListPage>
  );
}

export function GewuDeploymentDetailPage() {
  const { hasPermission } = usePermissions();
  const { id = '' } = useParams();
  const [editing, setEditing] = useState<Deployment | null>(null);
  const load = useCallback((signal: AbortSignal) => api<Deployment>(`/${id}`, { signal }), [id]);
  const loadReference = useCallback(
    (signal: AbortSignal) => api<Reference>('/reference-data', { signal }),
    [],
  );
  const result = useLiveQuery(load, '部署详情加载失败');
  const reference = useLiveQuery(loadReference, '组织目录加载失败');
  const item = result.data;
  return (
    <section className="ledger-detail-page">
      <LedgerDetailActions>
        {item && reference.data && !editing && hasPermission('capability.gewu:edit') && (
          <button className="secondary-button" onClick={() => setEditing(item)}>
            编辑
          </button>
        )}
      </LedgerDetailActions>
      <div className="ledger-detail-body">
        {(result.error || reference.error) && (
          <Feedback tone="error">{result.error || reference.error}</Feedback>
        )}
        {!item && result.busy && <Loading />}
        {item && (
          <section className="panel ledger-detail">
            <div className="page-heading">
              <h2>{editing ? '编辑格物部署' : '部署信息'}</h2>
            </div>
            {editing && reference.data ? (
              <DeploymentEditor
                reference={reference.data}
                item={editing}
                inline
                onClose={() => setEditing(null)}
                onSaved={() => {
                  setEditing(null);
                  void result.refresh();
                }}
              />
            ) : (
              <dl className="facts">
                {[...primary, ...optional].map((field) => (
                  <div key={field} className={field === '备注' ? 'facts-span-full' : undefined}>
                    <dt>{field}</dt>
                    <dd>{item.fields[field] || '—'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}
        {item && hasPermission('capability.gewu_devices:view') && (
          <GewuDeviceDetails parent={item.id} />
        )}
      </div>
    </section>
  );
}

function DeploymentEditor({
  reference,
  item,
  inline = false,
  onClose,
  onSaved,
}: {
  reference: Reference;
  item: Deployment | null;
  inline?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [input, setInput] = useState<Input>(item ?? { provinceId: '', cityId: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function fieldInput(field: string) {
    const required = primary.includes(field);
    const value = input.fields[field] ?? '';
    const options = reference.options[field];
    const change = (value: string) =>
      setInput((current) => ({ ...current, fields: { ...current.fields, [field]: value } }));
    return (
      <label
        key={field}
        className={field === '备注' ? 'facts-form-item facts-span-full' : 'facts-form-item'}
      >
        <span className="facts-form-label">
          {field}
          {required ? ' *' : '（选填）'}
        </span>
        <span className="facts-form-control">
          {field === '备注' ? (
            <textarea
              rows={2}
              maxLength={2000}
              value={value}
              onChange={(event) => change(event.target.value)}
            />
          ) : options ? (
            <Select
              required={required}
              value={value}
              onChange={(event) => change(event.target.value)}
            >
              <option value="">请选择</option>
              {options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </Select>
          ) : (
            <input
              required={required}
              value={value}
              onChange={(event) => change(event.target.value)}
              type={field === '设备接入日期' ? 'date' : 'text'}
              inputMode={counters.includes(field) ? 'numeric' : undefined}
              pattern={counters.includes(field) ? '[0-9]+' : undefined}
              maxLength={300}
            />
          )}
        </span>
      </label>
    );
  }
  const form = (
    <form
      aria-busy={busy}
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
          await api(item ? `/${item.id}` : '', {
            method: item ? 'PUT' : 'POST',
            ...jsonBody(item ? { version: item.version, deployment: input } : input),
          });
          onSaved();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : '保存失败');
        } finally {
          setBusy(false);
        }
      }}
    >
      <section className="facts-form-section">
        <h3>部署信息</h3>
        <div className="facts-form facts-form-wide-label">
          <LocationFields
            value={input}
            reference={reference}
            required
            onChange={(location) => setInput({ ...input, ...location })}
          />
          {primary.filter((field) => field !== '省份' && field !== '地市').map(fieldInput)}
        </div>
      </section>
      <section className="facts-form-section">
        <h3>设备接入和工具包</h3>
        <div className="facts-form facts-form-wide-label">{optional.map(fieldInput)}</div>
      </section>
      {error && <Feedback tone="error">{error}</Feedback>}
      <div className="dialog-actions">
        <button className="secondary-button" type="button" disabled={busy} onClick={onClose}>
          取消
        </button>
        <button className="primary-button" disabled={busy}>
          {busy ? '保存中…' : '保存部署'}
        </button>
      </div>
    </form>
  );
  return inline ? (
    form
  ) : (
    <Modal title="新增格物部署" className="ledger-form-modal" onClose={onClose} busy={busy}>
      {form}
    </Modal>
  );
}

const importApi = tabularImportApi(root);
const loadImportReference = (signal: AbortSignal) =>
  api<Reference>('/reference-data?purpose=import', { signal });
export function ImportGewuDeploymentsPage() {
  const { data: reference, error } = useLiveQuery(loadImportReference, '组织目录加载失败');
  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!reference) return <Loading />;
  return (
    <ImportWizardPage
      config={{
        api: importApi,
        title: '格物部署',
        province: {
          field: '省份',
          names: reference.provinces.map(({ name }) => name),
          cityField: '地市',
        },
        backTo: '/capability/gewu',
        amountUnit: '',
        amountFields: [],
        multilineFields: ['备注'],
        rowFieldGroups: [
          { title: '基础与归属', fields: primary },
          { title: '设备接入与工具包', fields: optional },
        ],
        rowTitleFields: ['项目名称', '客户名称', '部署版本'],
        rowLocationFields: ['省份', '地市'],
        noDuplicateMessage: '同一项目的多套部署可分别登记。',
        uploadHint: '上传 Excel 后确认字段映射，再预检省市归属及必填信息。',
        previewHint: '确认后仅导入选中的通过行。',
        fieldOptions: (field, values) => {
          if (field === '省份') return ['', ...reference.provinces.map(({ name }) => name)];
          if (field === '地市') {
            const province = reference.provinces.find(({ name }) => name === values['省份']);
            return [
              '',
              ...reference.cities
                .filter(({ provinceId }) => provinceId === province?.id)
                .map(({ name }) => name),
            ];
          }
          const options = reference.options[field];
          return options ? ['', ...options] : undefined;
        },
      }}
    />
  );
}
