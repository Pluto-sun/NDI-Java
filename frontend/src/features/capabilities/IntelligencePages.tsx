import { PromoteLiveButton, PromoteLiveModal, PromotionFeedback } from './PromoteLiveModal';
import { useLocation, useNavigate } from 'react-router-dom';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { LedgerListPage } from '../../shared/ui/LedgerListPage';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { MultiSelect } from '../../shared/ui/MultiSelect';
import { filterPage, useLedgerFilterDraft } from '../../shared/ui/ledgerFilters';
import {
  PersonalizedTable,
  type BusinessColumn,
} from '../../shared/list-columns/PersonalizedTable';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { downloadAttachment } from '../../shared/util/downloadAttachment';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { jsonBody, requestAt, type Page } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { ListPagination } from '../../shared/ui/ListPagination';
import { Modal } from '../../shared/ui/Modal';
import { Select } from '../../shared/ui/Select';
import { LiveAgentImportTabs } from './LiveAgentImportTabs';
import { MonthlyTokenImportDialog } from './MonthlyTokenImportDialog';
import { sha256Hex } from '../../shared/util/crypto';
import { usePermissions } from '../../shared/auth/PermissionContext';
import './gewu-deployments.css';

export const intelligenceTitles = {
  wangwu: '万悟部署情况',
  'agents-live': '已上线智能体指标追踪',
  'agents-development': '开发中智能体指标追踪',
};
type Kind = keyof typeof intelligenceTitles;
type Fields = Record<string, string>;
interface Entry {
  id: string;
  provinceId: string;
  fields: Fields;
  version: number;
  promotionAllowed?: boolean;
  updatedAt: string;
}
interface Reference {
  provinces: { id: string; name: string }[];
  fields: string[];
  required: string[];
  options: Record<string, string[]>;
  months: string[];
}
interface Token {
  id: string;
  month: string;
  amount: string;
  screenshotId: string | null;
}

const base = (kind: Kind) => '/capability/' + kind;
const root = (kind: Kind) => '/api/v1' + base(kind);
const errorText = (error: unknown) => (error instanceof Error ? error.message : '操作失败，请重试');
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const timestamp = (value: string) => dateFormat.format(new Date(value));

export function IntelligencePages(
  props: { kind: Kind } & (
    { mode: 'list'; accountId: string; admin: boolean } | { mode: 'detail' | 'import' }
  ),
) {
  const { kind, mode } = props;
  const [params, setParams] = useSearchParams();
  const showMonthlyImport = kind === 'agents-live' && params.get('type') === 'monthly-token';
  const switchImport = (monthly: boolean) =>
    setParams(monthly ? { type: 'monthly-token' } : {}, { replace: true });
  const referencePath = mode === 'import' ? '/reference-data?purpose=import' : '/reference-data';
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Reference>(root(kind), referencePath, { signal }),
    [kind, referencePath],
  );
  const reference = useLiveQuery(load, '组织字典加载失败');
  if (reference.error) return <Feedback tone="error">{reference.error}</Feedback>;
  const ref = reference.data;
  if (!ref) return <Loading />;
  if (mode === 'import' && showMonthlyImport)
    return <MonthlyTokenImportDialog onSwitch={switchImport} />;
  if (mode === 'import')
    return (
      <ImportWizardPage
        renderHeading={
          kind === 'agents-live'
            ? (busy) => (
                <LiveAgentImportTabs monthly={false} disabled={busy} onChange={switchImport} />
              )
            : undefined
        }
        config={{
          api: tabularImportApi(root(kind)),
          title: intelligenceTitles[kind],
          province: { field: '省分', names: ref.provinces.map(({ name }) => name) },
          backTo: base(kind),
          amountFields: [],
          multilineFields:
            kind === 'wangwu' ? ['部署地点'] : ['智能体功能简述', '智能体包含组件情况'],
          rowFieldGroups:
            kind === 'wangwu'
              ? [
                  {
                    title: '基础与部署信息',
                    fields: [
                      '接口人',
                      '省分',
                      '部署地点',
                      '具体名称',
                      '部署进度',
                      '部署版本',
                      '版本更新日期',
                    ],
                  },
                ]
              : kind === 'agents-live'
                ? [
                    {
                      title: '基础与归属',
                      fields: [
                        '接口人',
                        '省分',
                        '省分智能化接口人',
                        '环节',
                        '智能体名称',
                        '应用项目名称',
                        '最终客户名称',
                      ],
                    },
                    {
                      title: '计收与上线',
                      fields: [
                        '是否为三方生态迁移',
                        '是否计收',
                        '是否在计收表中出现',
                        '上线月份',
                        '计收月份',
                      ],
                    },
                    {
                      title: '功能与组件',
                      fields: ['智能体功能简述', '智能体包含组件情况'],
                    },
                  ]
                : [
                    {
                      title: '基础与归属',
                      fields: [
                        '接口人',
                        '省分',
                        '省分智能化接口人',
                        '环节',
                        '智能体名称',
                        '应用项目名称',
                        '最终客户名称',
                      ],
                    },
                    {
                      title: '进度与计收',
                      fields: [
                        '状态',
                        '是否为三方生态迁移',
                        '开发进度',
                        '智能体开发开始时间',
                        '是否计收',
                        '计收月份',
                      ],
                    },
                    {
                      title: '功能与组件',
                      fields: ['智能体功能简述', '智能体包含组件情况'],
                    },
                  ],
          rowLocationFields: ['省分'],
          rowTitleFields: ['具体名称', '智能体名称', '接口人'],
          uploadHint: '选择 Excel 工作表并核对映射。月份请填写 YYYY-MM。',
          noDuplicateMessage: '字段校验通过',
          previewHint: '确认后导入选中的通过行。',
          fieldOptions: (field) =>
            field === '省分'
              ? ['', ...ref.provinces.map((item) => item.name)]
              : ref.options[field]
                ? ['', ...ref.options[field]]
                : undefined,
        }}
      />
    );
  if (mode === 'detail') return <RecordDetail kind={kind} reference={ref} />;
  if (props.mode === 'list')
    return (
      <RecordList kind={kind} reference={ref} admin={props.admin} accountId={props.accountId} />
    );
  return null;
}

function RecordList({
  kind,
  reference,
  admin,
  accountId,
}: {
  kind: Kind;
  reference: Reference;
  admin: boolean;
  accountId: string;
}) {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const draft = useLedgerFilterDraft(query);
  const [promotion, setPromotion] = useState<Entry | null>(null);
  const [promotedId, setPromotedId] = useState('');
  const location = useLocation();
  const successId = promotedId;
  const [editor, setEditor] = useState<'new' | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Page<Entry>>(root(kind), '?' + query, { signal }),
    [kind, query],
  );
  const listing = useLiveQuery(load, '清单加载失败');
  const incomingPromotion = (location.state as { promotedId?: string } | null)?.promotedId;
  useEffect(() => {
    if (incomingPromotion) {
      setPromotedId(incomingPromotion);
      void listing.refresh();
    }
  }, [incomingPromotion, listing.refresh]);
  const data = listing.data;
  const listScroll = useLedgerScroll(!!data);
  const register = {
    wangwu: 'WANGWU',
    'agents-live': 'AGENTS_LIVE',
    'agents-development': 'AGENTS_DEVELOPMENT',
  } as const;
  const batch = useBatchDelete(admin, register[kind], query, data?.items ?? [], async () => {
    if (data?.page) setParams(filterPage(params, 0));
    else await listing.refresh();
  });
  const listFields = reference.fields.filter((field) => field !== '智能体功能简述');
  const { hasPermission } = usePermissions();
  const permPrefix =
    kind === 'wangwu'
      ? 'capability.wangwu'
      : kind === 'agents-live'
        ? 'capability.agents_live'
        : 'capability.agents_development';
  const canExport = hasPermission(`${permPrefix}:export`);
  const canImport = hasPermission(`${permPrefix}:import`);
  const canCreate = hasPermission(`${permPrefix}:create`);
  return (
    <LedgerListPage>
      {successId && <PromotionFeedback id={successId} />}
      {promotion && (
        <PromoteLiveModal
          entry={promotion}
          onClose={() => setPromotion(null)}
          onSaved={(id) => {
            setPromotion(null);
            setPromotedId(id);
            void listing.refresh();
          }}
        />
      )}
      <div className="page-heading gewu-page-heading">
        <div className="gewu-actions">
          {canExport && (
            <CsvExportButton root={root(kind)} query={query} filename={intelligenceTitles[kind]} />
          )}
          {canImport && (
            <Link className="secondary-button" to={base(kind) + '/import'}>
              Excel 导入
            </Link>
          )}
          {canCreate && (
            <button className="primary-button" onClick={() => setEditor('new')}>
              新增记录
            </button>
          )}
        </div>
      </div>
      <form
        className="filter-bar gewu-filters"
        aria-label={`${intelligenceTitles[kind]}筛选`}
        onSubmit={(event) => {
          event.preventDefault();
          setParams(draft.apply());
        }}
      >
        <label className="filter-w-md">
          接口人
          <input
            name="reviewer"
            maxLength={300}
            value={draft.text('reviewer')}
            onChange={(event) => draft.change('reviewer', event.target.value)}
          />
        </label>
        {kind === 'wangwu' ? (
          <>
            <label className="filter-w-md">
              部署地点
              <input
                name="place"
                maxLength={4000}
                value={draft.text('place')}
                onChange={(event) => draft.change('place', event.target.value)}
              />
            </label>
            <MultiSelect
              className="filter-w-sm"
              label="部署进度"
              values={draft.values('progress')}
              options={reference.options['部署进度'].map((label) => ({ value: label, label }))}
              onChange={(values) => draft.change('progress', values)}
            />
          </>
        ) : (
          <MultiSelect
            className="filter-w-sm"
            label="省分"
            values={draft.values('provinceId')}
            options={reference.provinces.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(values) => draft.change('provinceId', values)}
          />
        )}
        <div className="gewu-actions filter-actions">
          <button className="primary-button">查询</button>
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
      {listing.error && <Feedback tone="error">{listing.error}</Feedback>}
      {!data && listing.busy && <Loading />}
      {data && (
        <section className="panel gewu-register" aria-busy={listing.busy}>
          <PersonalizedTable
            heading={
              <h2>
                {kind === 'wangwu' ? '部署记录' : '智能体记录'}{' '}
                <span>共 {data.totalElements} 条</span>
              </h2>
            }
            list={register[kind]}
            accountId={accountId}
            label={intelligenceTitles[kind]}
            className="two-line-register"
            scrollRef={listScroll.table}
            scrollClassName="gewu-scroll"
            scrollLabel="能力指标明细"
            rows={data.items}
            actionWidth={kind === 'agents-development' ? 168 : 72}
            selection={admin ? batch : undefined}
            columns={[
              ...listFields.map<BusinessColumn<Entry>>((field) => ({
                id: field,
                label: field,
                width: ['具体名称', '智能体名称', '应用项目名称', '最终客户名称'].includes(field)
                  ? 220
                  : field.length > 8
                    ? 180
                    : 128,
                cell: (item) => (
                  <TruncatedText twoLines text={display(field, item.fields[field])} />
                ),
              })),
              {
                id: 'updated-at',
                label: '更新时间',
                width: 180,
                cell: (item) => <TruncatedText twoLines text={timestamp(item.updatedAt)} />,
              },
            ]}
            actions={(item) => (
              <div className="gewu-actions">
                {kind === 'agents-development' && (
                  <PromoteLiveButton entry={item} onClick={() => setPromotion(item)} />
                )}
                <Link
                  className="secondary-button compact-button"
                  to={{
                    pathname: base(kind) + '/' + item.id,
                    search: query ? new URLSearchParams({ from: query }).toString() : undefined,
                  }}
                  state={listScroll.state}
                  onClick={listScroll.remember}
                >
                  详情
                </Link>
              </div>
            )}
          />
          {!data.items.length && <p className="empty-state">暂无符合条件的记录</p>}
          <ListPagination
            label={intelligenceTitles[kind]}
            page={data.page}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            disabled={listing.busy}
            onPageChange={(page) => setParams(filterPage(params, page))}
          />
        </section>
      )}
      {editor && (
        <RecordEditor
          kind={kind}
          reference={reference}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            void listing.refresh();
          }}
        />
      )}
    </LedgerListPage>
  );
}

function display(field: string, value?: string) {
  return value ? value + (field === '开发进度' ? '%' : '') : '—';
}

function RecordDetail({ kind, reference }: { kind: Kind; reference: Reference }) {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission(`capability.${kind.replaceAll('-', '_')}:edit`);
  const { id } = useParams();
  const navigate = useNavigate();
  const [detailParams] = useSearchParams();
  const [promotion, setPromotion] = useState(false);
  const [edit, setEdit] = useState<Entry | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Entry>(root(kind), '/' + id, { signal }),
    [kind, id],
  );
  const result = useLiveQuery(load, '详情读取失败');
  const entry = result.data;
  return (
    <section className="ledger-detail-page">
      {promotion && entry && (
        <PromoteLiveModal
          entry={entry}
          onClose={() => setPromotion(false)}
          onSaved={(promotedId) => {
            void navigate(
              { pathname: base(kind), search: detailParams.get('from') ?? '' },
              { replace: true, state: { promotedId } },
            );
          }}
        />
      )}
      <LedgerDetailActions>
        {kind === 'agents-development' && entry && !edit && (
          <PromoteLiveButton entry={entry} onClick={() => setPromotion(true)} />
        )}
        {canEdit && entry && !edit && (
          <button className="secondary-button" onClick={() => setEdit(entry)}>
            编辑
          </button>
        )}
      </LedgerDetailActions>
      <div className="ledger-detail-body">
        {result.error && <Feedback tone="error">{result.error}</Feedback>}
        {!entry && result.busy && <Loading />}
        {entry && (
          <>
            <section className="panel ledger-detail">
              <div className="page-heading">
                <h2>{edit ? '编辑记录' : '基本信息'}</h2>
              </div>
              {edit ? (
                <RecordEditor
                  kind={kind}
                  reference={reference}
                  entry={edit}
                  inline
                  onClose={() => setEdit(null)}
                  onSaved={() => {
                    setEdit(null);
                    void result.refresh();
                  }}
                />
              ) : (
                <dl className="facts">
                  {reference.fields.map((field) => (
                    <div
                      key={field}
                      className={
                        ['智能体功能简述', '智能体包含组件情况', '部署地点'].includes(field)
                          ? 'facts-span-full'
                          : undefined
                      }
                    >
                      <dt>{field}</dt>
                      <dd>{display(field, entry.fields[field])}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>更新时间（北京时间）</dt>
                    <dd>{timestamp(entry.updatedAt)}</dd>
                  </div>
                </dl>
              )}
            </section>
            {kind === 'agents-live' && !edit && (
              <TokenPanel agent={entry.id} onUpdated={result.refresh} />
            )}
          </>
        )}
      </div>
    </section>
  );
}

function RecordEditor({
  kind,
  reference,
  entry,
  inline = false,
  onClose,
  onSaved,
}: {
  kind: Kind;
  reference: Reference;
  entry?: Entry;
  inline?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]),
    );
    const input = { provinceId: fields['省分'], fields };
    setBusy(true);
    setError('');
    try {
      await requestAt(root(kind), entry ? '/' + entry.id : '', {
        method: entry ? 'PUT' : 'POST',
        ...jsonBody(entry ? { version: entry.version, entry: input } : input),
      });
      onSaved();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  const form = (
    <form onSubmit={save} aria-busy={busy}>
      <section className="facts-form-section">
        <h3>{kind === 'wangwu' ? '部署信息' : '智能体信息'}</h3>
        <div className="facts-form facts-form-wide-label">
          {reference.fields.map((field) => {
            const required = reference.required.includes(field);
            const value = entry?.fields[field] ?? '';
            const full = ['智能体功能简述', '智能体包含组件情况', '部署地点'].includes(field);
            return (
              <label
                key={field}
                className={full ? 'facts-form-item facts-span-full' : 'facts-form-item'}
              >
                <span className="facts-form-label">
                  {field}
                  {required ? ' *' : ''}
                </span>
                <span className="facts-form-control">
                  {field === '省分' ? (
                    <Select name={field} required defaultValue={entry?.provinceId ?? ''}>
                      <option value="">请选择</option>
                      {reference.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  ) : reference.options[field] ? (
                    <Select name={field} required={required} defaultValue={value}>
                      <option value="">请选择</option>
                      {reference.options[field].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </Select>
                  ) : field.includes('简述') || field.includes('组件') ? (
                    <textarea
                      name={field}
                      rows={3}
                      required={required}
                      defaultValue={value}
                      maxLength={4000}
                    />
                  ) : (
                    <input
                      name={field}
                      required={required}
                      defaultValue={value}
                      maxLength={4000}
                      type={
                        reference.months.includes(field)
                          ? 'month'
                          : field === '版本更新日期'
                            ? 'date'
                            : field === '开发进度'
                              ? 'number'
                              : 'text'
                      }
                      min={field === '开发进度' ? 0 : undefined}
                      max={field === '开发进度' ? 100 : undefined}
                      step={field === '开发进度' ? '0.0001' : undefined}
                    />
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </section>
      {error && <Feedback tone="error">{error}</Feedback>}
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button className="primary-button" disabled={busy}>
          保存记录
        </button>
      </div>
    </form>
  );
  return inline ? (
    form
  ) : (
    <Modal title="新增记录" className="ledger-form-modal" busy={busy} onClose={onClose}>
      {form}
    </Modal>
  );
}

function TokenPanel({ agent, onUpdated }: { agent: string; onUpdated: () => Promise<void> }) {
  const endpoint = '/' + agent + '/tokens';
  const [editor, setEditor] = useState<Token | 'new' | null>(null);
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.agents_live:edit');
  const [uploadTarget, setUploadTarget] = useState<Token | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Token[]>(root('agents-live'), endpoint, { signal }),
    [endpoint],
  );
  const result = useLiveQuery(load, '月度 Token 读取失败');
  const request = <T,>(path: string, init?: RequestInit) =>
    requestAt<T>(root('agents-live'), endpoint + path, init);
  function refresh() {
    void result.refresh();
    void onUpdated();
  }
  function close() {
    setError('');
    setEditor(null);
    setUploadTarget(null);
  }
  const token = editor === 'new' ? null : editor;
  const screenshot = (id: string) => '/' + id + '/screenshot';
  async function uploadScreenshot(file: File, target: string) {
    const bytes = await file.arrayBuffer();
    const intent = await request<{
      documentId: string;
      uploadUrl: string;
      method: string;
      requiredHeaders: Record<string, string>;
    }>(screenshot(target), {
      method: 'POST',
      ...jsonBody({
        originalName: file.name,
        mediaType: file.type,
        byteSize: file.size,
        sha256Hex: sha256Hex(bytes),
      }),
    });
    const uploaded = await fetch(intent.uploadUrl, {
      method: intent.method,
      headers: intent.requiredHeaders,
      body: bytes,
    });
    if (!uploaded.ok) throw new Error('截图上传失败，可重新上传');
    await request(screenshot(target) + '/' + intent.documentId, { method: 'POST' });
  }

  return (
    <section className="panel" style={{ marginTop: 16 }}>
      <div className="page-heading">
        <h2>月度 Token 记录</h2>
        {canEdit && (
          <button
            className="secondary-button"
            onClick={() => {
              setError('');
              setEditor('new');
            }}
          >
            新增月度记录
          </button>
        )}
      </div>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {error && !editor && !uploadTarget && <Feedback tone="error">{error}</Feedback>}
      <div className="table-scroll">
        <table aria-label="月度 Token 记录" style={{ minWidth: 520 }}>
          <thead>
            <tr>
              <th>统计月份</th>
              <th>Token 量（万）</th>
              <th>截图</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {result.data?.map((item) => (
              <tr key={item.id}>
                <td>{item.month}</td>
                <td>{item.amount}</td>
                <td>
                  <div className="gewu-actions">
                    {item.screenshotId &&
                      ['查看', '下载'].map((action) => (
                        <button
                          key={action}
                          className="text-button"
                          onClick={async () => {
                            setError('');
                            try {
                              const { downloadUrl, attachmentUrl } = await request<{
                                downloadUrl: string;
                                attachmentUrl: string;
                              }>(screenshot(item.id));
                              if (action === '查看') setPreview(downloadUrl);
                              else downloadAttachment(attachmentUrl);
                            } catch (cause) {
                              setError(errorText(cause));
                            }
                          }}
                        >
                          {action}截图
                        </button>
                      ))}
                    {canEdit && (
                      <button
                        className="text-button"
                        onClick={() => {
                          setError('');
                          setUploadTarget(item);
                        }}
                      >
                        {item.screenshotId ? '替换截图' : '上传截图'}
                      </button>
                    )}
                  </div>
                </td>
                <td>
                  {canEdit && (
                    <button
                      className="text-button"
                      onClick={() => {
                        setError('');
                        setEditor(item);
                      }}
                    >
                      编辑
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.data?.length === 0 && <p className="empty-state">暂无月度记录</p>}
      {editor && (
        <Modal title={token ? '编辑月度记录' : '新增月度记录'} busy={busy} onClose={close}>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              setBusy(true);
              setError('');
              try {
                const saved = await request<string>('', {
                  method: 'POST',
                  ...jsonBody({
                    id: token?.id,
                    month: values.get('month'),
                    amount: values.get('amount'),
                  }),
                });
                setEditor({
                  id: saved,
                  month: String(values.get('month')),
                  amount: String(values.get('amount')),
                  screenshotId: token?.screenshotId ?? null,
                });
                const file = values.get('screenshot');
                if (file instanceof File && file.size) await uploadScreenshot(file, saved);

                close();
                refresh();
              } catch (cause) {
                setError(errorText(cause));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="form-grid">
              <label>
                统计月份
                <input type="month" name="month" required defaultValue={token?.month} />
              </label>
              <label>
                Token 量（万）
                <input
                  type="number"
                  min="0"
                  step="0.0001"
                  name="amount"
                  required
                  defaultValue={token?.amount}
                />
              </label>
            </div>
            <label>
              截图（选填）
              <input type="file" name="screenshot" accept="image/png,image/jpeg" />
            </label>
            {error && <Feedback tone="error">{error}</Feedback>}
            <div className="dialog-actions">
              <button className="primary-button" disabled={busy}>
                保存月度记录
              </button>
            </div>
          </form>
        </Modal>
      )}
      {uploadTarget && (
        <Modal title="上传月度截图" busy={busy} onClose={close}>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const file = new FormData(event.currentTarget).get('file');
              if (!(file instanceof File) || !file.size) return;
              setBusy(true);
              setError('');
              try {
                await uploadScreenshot(file, uploadTarget.id);
                close();
                refresh();
              } catch (cause) {
                setError(errorText(cause));
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              截图
              <input type="file" name="file" accept="image/png,image/jpeg" required />
            </label>
            {error && <Feedback tone="error">{error}</Feedback>}
            <div className="dialog-actions">
              <button className="primary-button" disabled={busy}>
                保存截图
              </button>
            </div>
          </form>
        </Modal>
      )}
      {preview && (
        <Modal title="月度截图" onClose={() => setPreview(null)}>
          <img src={preview} alt="月度 Token 截图" style={{ maxWidth: '100%' }} />
        </Modal>
      )}
    </section>
  );
}
