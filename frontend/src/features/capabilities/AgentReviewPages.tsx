import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { CapabilityFormError } from './CapabilityFormError';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { requestAt, jsonBody } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { LedgerListPage } from '../../shared/ui/LedgerListPage';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { Modal } from '../../shared/ui/Modal';
import { Select } from '../../shared/ui/Select';
import { ListPagination } from '../../shared/ui/ListPagination';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { CapabilityAttachments, type CapabilityFile } from './CapabilityAttachments';
import { usePermissions } from '../../shared/auth/PermissionContext';
import './device-review.css';
export const canReadAgentReviews = (roles: string[]) =>
  roles.some((role) =>
    [
      'SYSTEM_ADMIN',
      'DS_INTELLIGENCE',
      'INTERFACE_REVIEWER',
      'PROVINCE_REPORTER',
      'PROVINCE_DIGITAL_LEADER',
      'PROVINCE_INTELLIGENT_LEADER',
    ].includes(role),
  );
const root = '/api/v1/capability/agent-reviews',
  base = '/capability/agent-reviews';
const appFields = [
  '接口人',
  '合同编号',
  '智能体应用项目名称',
  '最终客户名称',
  '项目状态',
  '申请认定金额（万元）',
];
const resultFields = ['是否通过评阅', '智能体状态', '评审说明', '认定金额（万元）'];
const states: Record<string, string> = {
  DRAFT: '草稿',
  PENDING_REVIEW: '待评审',
  RETURNED: '退回修改',
  REVIEWED: '已评审',
};
function checkAmount(value: string, label: string) {
  value = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(value)) throw new Error(label + '金额格式无效');
  const [integer, fraction = ''] = value.split('.');
  const amount = BigInt(integer) * 1000000n + BigInt((fraction + '000000').slice(0, 6));
  if (amount <= 0n || integer.replace(/^0+(?=\d)/, '').length > 16)
    throw new Error(label + '须大于0且最多16位整数，小数超过6位自动截断');
  return amount;
}
interface Entry {
  id: string;
  provinceId: string | null;
  fields: Record<string, string>;
  result: Record<string, string>;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  historicalImport: boolean;
  materialSubmitted: boolean;
  canDeleteDraft: boolean;
}
interface Reference {
  provinces: { id: string; name: string }[];
  canCreate: boolean;
  canImport: boolean;
  options: Record<string, string[]>;
}
interface View {
  entry: Entry;
  materialSubmitted: boolean;
  canEdit: boolean;
  canReview: boolean;
  materials: CapabilityFile[];
  history: { action: string; detail: unknown; created_at: string }[];
}
const api = <T,>(path: string, init?: RequestInit) => requestAt<T>(root, path, init);
const timestamp = (v: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(v));
const referenceLoad = (signal: AbortSignal) => api<Reference>('/reference-data', { signal });
const importReferenceLoad = (signal: AbortSignal) =>
  api<Reference>('/reference-data?purpose=import', { signal });
export function AgentReviewPages({
  mode,
  accountId,
}: {
  mode: 'list' | 'detail' | 'import';
  accountId: string;
}) {
  const reference = useLiveQuery(
    mode === 'import' ? importReferenceLoad : referenceLoad,
    '评审权限加载失败',
  );
  if (reference.error) return <Feedback tone="error">{reference.error}</Feedback>;
  if (!reference.data) return <Loading />;
  if (mode === 'detail') return <ReviewDetail reference={reference.data} />;
  if (mode === 'import' && !reference.data.canImport)
    return <Feedback tone="error">当前账号无评审导入权限。</Feedback>;
  if (mode === 'import')
    return (
      <ImportWizardPage
        config={{
          api: tabularImportApi(root),
          title: '智能体评审结果',
          province: { field: '省分', names: reference.data.provinces.map(({ name }) => name) },
          backTo: base,
          amountFields: ['申请认定金额（万元）', '认定金额（万元）'],
          amountUnit: '万元',
          multilineFields: ['评审说明'],
          rowFieldGroups: [
            { title: '申请信息', fields: ['省分', ...appFields] },
            { title: '评审结果', fields: resultFields },
          ],
          rowTitleFields: ['合同编号', '智能体应用项目名称'],
          rowLocationFields: ['省分'],
          uploadHint:
            '单次最多 2000 行、20 MB。材料状态由实际附件计算，无需映射。接口人导入申请草稿；管理员可导入完整历史结果。',
          previewHint: '导入不会自动提交评审。历史结果不会伪造数智审核记录。',
          noDuplicateMessage: '合同编号全局判重',
          fieldOptions: (f) =>
            f === '省分'
              ? ['', ...reference.data!.provinces.map((p) => p.name)]
              : reference.data!.options[f]
                ? ['', ...reference.data!.options[f]]
                : undefined,
        }}
      />
    );
  return <ReviewList reference={reference.data} accountId={accountId} />;
}
function ReviewList({ reference, accountId }: { reference: Reference; accountId: string }) {
  const [params, setParams] = useSearchParams();
  const query = params.toString(),
    view = params.get('view') ?? 'REVIEWED',
    page = Number(params.get('page') ?? 0);
  const [search, setSearch] = useState(params.get('search') ?? ''),
    [province, setProvince] = useState(params.get('provinceId') ?? ''),
    [creating, setCreating] = useState(false),
    [deleting, setDeleting] = useState<Entry | null>(null),
    [notice, setNotice] = useState('');
  const load = useCallback(
    (signal: AbortSignal) =>
      api<{ items: Entry[]; totalElements: number; totalPages: number }>('?' + query, { signal }),
    [query],
  );
  useEffect(() => {
    setSearch(params.get('search') ?? '');
    setProvince(params.get('provinceId') ?? '');
  }, [query]);
  const result = useLiveQuery(load, '评审记录加载失败');
  const scroll = useLedgerScroll(!!result.data);
  const navigate = useNavigate();
  const fieldValue = (e: Entry, k: string) =>
    k === '评审材料是否提交'
      ? e.materialSubmitted
        ? '是'
        : '否'
      : k === '省分'
        ? (reference.provinces.find((p) => p.id === e.provinceId)?.name ?? '—')
        : k === '更新时间'
          ? timestamp(e.updatedAt)
          : k === '状态'
            ? states[e.status]
            : e.fields[k] || e.result[k] || '—';
  const fields = [
    '接口人',
    '省分',
    '合同编号',
    '智能体应用项目名称',
    '最终客户名称',
    '项目状态',
    '申请认定金额（万元）',
    '评审材料是否提交',
    ...resultFields,
    '状态',
    '更新时间',
  ];
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('capability.agent_reviews:export');
  const canImport = hasPermission('capability.agent_reviews:import');
  const canCreate = hasPermission('capability.agent_reviews:create');
  const canDelete = hasPermission('capability.agent_reviews:delete') && view === 'DRAFT';
  const batch = useBatchDelete(
    canDelete,
    'AGENT_REVIEWS',
    query,
    result.data?.items ?? [],
    result.refresh,
  );
  return (
    <LedgerListPage className="agent-review-list">
      <div className="page-heading">
        <div className="page-heading-start">
          <div className="action-row" role="group" aria-label="评审记录视图">
            {[
              'REVIEWED',
              'DRAFT',
              ...(hasPermission('approvals:view') ? ['PENDING_REVIEW'] : []),
            ].map((v) => (
              <button
                key={v}
                className="secondary-button"
                aria-pressed={view === v}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set('view', v);
                  next.delete('page');
                  setParams(next);
                }}
              >
                {v === 'DRAFT' ? '草稿／退回' : v === 'REVIEWED' ? '正式评审结果' : '待评审'}
              </button>
            ))}
          </div>
        </div>
        <div className="inline-actions">
          {canExport && <CsvExportButton root={root} query={query} filename="智能体评审结果" />}
          {reference.canImport && canImport && (
            <Link
              className={reference.canCreate && canCreate ? 'secondary-button' : 'primary-button'}
              to={base + '/import'}
            >
              评审结果导入
            </Link>
          )}
          {reference.canCreate && canCreate && (
            <button className="primary-button" onClick={() => setCreating(true)}>
              新增申请
            </button>
          )}
        </div>
      </div>
      <form
        className="filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          const next = new URLSearchParams(params);
          next.delete('page');
          search ? next.set('search', search) : next.delete('search');
          province ? next.set('provinceId', province) : next.delete('provinceId');
          setParams(next);
        }}
      >
        <label className="filter-w-sm">
          省分
          <Select value={province} onChange={(e) => setProvince(e.target.value)}>
            <option value="">全部省分</option>
            {reference.provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="filter-w-lg">
          合同／项目名称
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="filter-actions">
          <button className="primary-button">查询</button>
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              setSearch('');
              setProvince('');
              setParams({ view });
            }}
          >
            重置
          </button>
        </div>
      </form>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <section className="panel table-panel">
        {result.busy && !result.data ? (
          <Loading />
        ) : (
          <PersonalizedTable
            heading={
              <h2>
                智能体评审记录 <span>共 {result.data?.totalElements ?? 0} 条</span>
              </h2>
            }
            list="AGENT_REVIEWS"
            accountId={accountId}
            label="智能体评审记录"
            className="agent-review-table"
            scrollLabel="可滚动的智能体评审记录"
            scrollRef={scroll.table}
            rows={result.data?.items ?? []}
            selection={canDelete ? batch : undefined}
            columns={fields.map((k) => ({
              id: k,
              label: k,
              className: k.includes('金额') ? 'review-money' : undefined,
              width: k.includes('项目名称') ? 240 : k === '评审说明' ? 260 : 160,
              cell: (e: Entry) => <TruncatedText twoLines text={fieldValue(e, k)} />,
            }))}
            actionWidth={180}
            actions={(e) => (
              <div className="inline-actions">
                <Link
                  className="secondary-button compact-button"
                  to={base + '/' + e.id + '?' + new URLSearchParams({ from: query })}
                  state={scroll.state}
                  onClick={scroll.remember}
                >
                  详情
                </Link>
                {canDelete && e.canDeleteDraft && (
                  <button
                    type="button"
                    className="text-button danger"
                    onClick={() => setDeleting(e)}
                  >
                    删除草稿
                  </button>
                )}
              </div>
            )}
          />
        )}
        <ListPagination
          label="评审结果"
          page={page}
          totalPages={result.data?.totalPages ?? 0}
          totalElements={result.data?.totalElements ?? 0}
          onPageChange={(p) => {
            const next = new URLSearchParams(params);
            next.set('page', String(p));
            setParams(next);
          }}
        />
      </section>
      {creating && (
        <Modal
          title="新增评审申请"
          className="ledger-form-modal"
          onClose={() => setCreating(false)}
        >
          <ApplicationForm
            reference={reference}
            onCancel={() => setCreating(false)}
            save={async (input) => {
              const v = await api<View>('', { method: 'POST', ...jsonBody(input) });
              void navigate(base + '/' + v.entry.id);
            }}
          />
        </Modal>
      )}
      {deleting && (
        <DraftDeleteDialog
          entry={deleting}
          close={() => setDeleting(null)}
          deleted={async () => {
            setDeleting(null);
            setNotice('草稿已删除');
            if (page > 0 && result.data?.items.length === 1) {
              const next = new URLSearchParams(params);
              next.set('page', String(page - 1));
              setParams(next);
            } else await result.refresh();
          }}
        />
      )}
    </LedgerListPage>
  );
}
function ApplicationForm({
  entry,
  reference,
  save,
  onCancel,
}: {
  entry?: Entry;
  reference: Reference;
  save: (input: { provinceId: string | null; fields: Record<string, string> }) => Promise<void>;
  onCancel: () => void;
}) {
  const [province, setProvince] = useState(entry?.provinceId ?? ''),
    [fields, setFields] = useState(entry?.fields ?? {}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          if (fields['申请认定金额（万元）']?.trim())
            checkAmount(fields['申请认定金额（万元）'].trim(), '申请认定金额');
          await save({ provinceId: province || null, fields });
        } catch (e) {
          setError(e instanceof Error ? e.message : '保存失败');
        } finally {
          setBusy(false);
        }
      }}
    >
      <CapabilityFormError message={error} />
      <p className="subtle">
        可先保存不完整草稿。提交时申请字段均必填；项目名称须由填报人核对与合同完全一致。
      </p>
      <div className="facts-form facts-form-wide-label">
        <label className="facts-form-item">
          <span className="facts-form-label">省分</span>
          <span className="facts-form-control">
            <Select value={province} onChange={(e) => setProvince(e.target.value)}>
              <option value="">暂不填写</option>
              {reference.provinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </span>
        </label>
        {appFields.map((k) => (
          <label
            key={k}
            className={
              k === '项目名称' || k === '智能体功能简述'
                ? 'facts-form-item facts-span-full'
                : 'facts-form-item'
            }
          >
            <span className="facts-form-label">{k}</span>
            <span className="facts-form-control">
              {reference.options[k] ? (
                <Select
                  value={fields[k] ?? ''}
                  onChange={(e) => setFields({ ...fields, [k]: e.target.value })}
                >
                  <option value="">请选择</option>
                  {reference.options[k].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Select>
              ) : (
                <input
                  autoComplete="off"
                  maxLength={k === '合同编号' ? 255 : 500}
                  inputMode={k.includes('金额') ? 'decimal' : 'text'}
                  value={fields[k] ?? ''}
                  onChange={(e) => setFields({ ...fields, [k]: e.target.value })}
                />
              )}
            </span>
          </label>
        ))}
      </div>
      <div className="dialog-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>
          取消
        </button>
        <button className="primary-button" disabled={busy}>
          {busy ? '保存中…' : '保存草稿'}
        </button>
      </div>
    </form>
  );
}
function ReviewDetail({ reference }: { reference: Reference }) {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.agent_reviews:edit');
  const canDelete = hasPermission('capability.agent_reviews:delete');
  const canInitiate = hasPermission('approval.agent_review:initiate');
  const canApprove = hasPermission('approval.agent_review:approve');
  const [deleting, setDeleting] = useState(false);
  const load = useCallback((signal: AbortSignal) => api<View>('/' + id, { signal }), [id]);
  const result = useLiveQuery(load, '评审记录加载失败');
  const [editing, setEditing] = useState(false),
    [action, setAction] = useState<'submit' | 'review' | 'return' | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const v = result.data,
    e = v?.entry;
  const back = new URLSearchParams(location.search).get('from') ?? location.state?.listSearch ?? '';
  return (
    <section className="ledger-detail-page agent-review-detail">
      <LedgerDetailActions>
        {canEdit && v?.canEdit && !editing && (
          <button className="secondary-button" onClick={() => setEditing(true)}>
            编辑申请
          </button>
        )}
        {canInitiate && e && ['DRAFT', 'RETURNED'].includes(e.status) && !editing && (
          <button className="primary-button" onClick={() => setAction('submit')}>
            提交评审
          </button>
        )}
        {canDelete && e?.canDeleteDraft && !editing && (
          <button
            type="button"
            className="secondary-button danger"
            onClick={() => setDeleting(true)}
          >
            删除草稿
          </button>
        )}
        {canApprove && v?.canReview && (
          <>
            <button className="secondary-button" onClick={() => setAction('return')}>
              退回修改
            </button>
            <button className="primary-button" onClick={() => setAction('review')}>
              完成评审
            </button>
          </>
        )}
      </LedgerDetailActions>
      <div className="ledger-detail-body">
        <div className="page-heading">
          <strong className="review-detail-title" title={e?.fields['智能体应用项目名称']}>
            {e?.fields['智能体应用项目名称'] || '评审申请'}
          </strong>
          {e && <span className="status-tag">{states[e.status]}</span>}
        </div>
        {(result.error || error) && <Feedback tone="error">{result.error || error}</Feedback>}
        {notice && <Feedback tone="success">{notice}</Feedback>}
        {!v && <Loading />}
        {v && (
          <>
            <section className="panel">
              <h2>申请信息</h2>
              {editing ? (
                <ApplicationForm
                  reference={reference}
                  entry={v.entry}
                  onCancel={() => setEditing(false)}
                  save={async (input) => {
                    await api('/' + id, {
                      method: 'PUT',
                      ...jsonBody({ version: v.entry.version, application: input }),
                    });
                    setEditing(false);
                    setNotice('申请草稿已保存');
                    await result.refresh();
                  }}
                />
              ) : (
                <dl className="facts">
                  <div>
                    <dt>省分</dt>
                    <dd>
                      {reference.provinces.find((p) => p.id === v.entry.provinceId)?.name ?? '—'}
                    </dd>
                  </div>
                  {appFields.map((k) => (
                    <div
                      key={k}
                      className={
                        k === '智能体应用项目名称' || k === '最终客户名称'
                          ? 'facts-span-full'
                          : undefined
                      }
                    >
                      <dt>{k}</dt>
                      <dd>{v.entry.fields[k] || '—'}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>评审材料是否提交</dt>
                    <dd>{v.materialSubmitted ? '是' : '否'}</dd>
                  </div>
                  <div>
                    <dt>创建时间</dt>
                    <dd>{timestamp(v.entry.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>更新时间</dt>
                    <dd>{timestamp(v.entry.updatedAt)}</dd>
                  </div>
                </dl>
              )}
            </section>
            {v.entry.status === 'REVIEWED' && (
              <section className="panel">
                <h2>正式评审结果</h2>
                {v.entry.historicalImport && (
                  <p className="subtle">历史导入结果，未虚构业务评审人。</p>
                )}
                <dl className="facts">
                  {resultFields.map((k) => (
                    <div key={k} className={k === '评审说明' ? 'facts-span-full' : undefined}>
                      <dt>{k}</dt>
                      <dd>{v.entry.result[k] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            <section className="panel">
              <CapabilityAttachments
                endpoint={root + '/' + id + '/materials'}
                files={v.materials}
                editable={canEdit && v.canEdit}
                refresh={result.refresh}
                label="评审材料"
              />
            </section>
            <section className="panel">
              <h2>操作历史</h2>
              <ol className="review-history">
                {v.history.map((h, i) => (
                  <li key={i}>
                    <strong>
                      {(
                        {
                          DRAFT_CREATED: '创建草稿',
                          APPLICATION_UPDATED: '更新申请',
                          SUBMITTED: '提交评审',
                          RETURNED: '退回修改',
                          REVIEWED: '完成评审',
                          HISTORICAL_IMPORTED: '历史导入',
                          MATERIAL_UPLOADED: '上传材料',
                          MATERIAL_REMOVED: '删除材料',
                        } as Record<string, string>
                      )[h.action] ?? h.action}
                    </strong>
                    <time>{String(h.created_at).replace('T', ' ')}</time>
                    {h.action === 'RETURNED' && (
                      <p>
                        {typeof h.detail === 'string'
                          ? JSON.parse(h.detail).reason
                          : (h.detail as { reason: string }).reason}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </div>
      {deleting && e && (
        <DraftDeleteDialog
          entry={e}
          close={() => setDeleting(false)}
          deleted={() => {
            refreshNotificationCounts();
            void navigate({ pathname: base, search: back || '?view=DRAFT' }, { replace: true });
          }}
        />
      )}
      {action &&
        v &&
        (action === 'submit' ? (
          <Modal title="确认提交评审" busy={busy} onClose={() => setAction(null)}>
            <p>提交后申请和材料将锁定，等待数智评审。无需材料也可提交。</p>
            <button
              className="primary-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  await api('/' + id + '/submit', {
                    method: 'POST',
                    ...jsonBody({ version: v.entry.version }),
                  });
                  setAction(null);
                  setNotice('已提交数智评审');
                  refreshNotificationCounts();
                  await result.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : '提交失败');
                  setAction(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              确认提交
            </button>
          </Modal>
        ) : (
          <DecisionForm
            action={action}
            requestedAmount={v.entry.fields['申请认定金额（万元）']}
            close={() => setAction(null)}
            save={async (data) => {
              await api('/' + id + '/' + action, {
                method: 'POST',
                ...jsonBody({ version: v.entry.version, ...data }),
              });
              setAction(null);
              setNotice(action === 'review' ? '评审已完成' : '已退回修改');
              refreshNotificationCounts();
              await result.refresh();
            }}
          />
        ))}
    </section>
  );
}
function DecisionForm({
  requestedAmount,
  action,
  close,
  save,
}: {
  requestedAmount: string;
  action: 'review' | 'return';
  close: () => void;
  save: (v: Record<string, unknown>) => Promise<void>;
}) {
  const [passed, setPassed] = useState(''),
    [agentStatus, setStatus] = useState(''),
    [explanation, setExplanation] = useState(''),
    [amount, setAmount] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal title={action === 'review' ? '完成评审' : '退回修改'} busy={busy} onClose={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            if (
              action === 'review' &&
              passed === '是' &&
              checkAmount(amount, '认定金额') > checkAmount(requestedAmount, '申请认定金额')
            )
              throw new Error('认定金额不能超过申请认定金额');
            await save(
              action === 'return'
                ? { reason: explanation }
                : {
                    conclusion: {
                      passed,
                      agentStatus,
                      explanation,
                      amount: amount.trim() || null,
                    },
                  },
            );
          } catch (e) {
            setError(e instanceof Error ? e.message : '办理失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <CapabilityFormError message={error} />
        {action === 'review' && (
          <>
            <label>
              是否通过评阅
              <Select
                required
                value={passed}
                onChange={(e) => {
                  setPassed(e.target.value);
                  if (e.target.value === '否') setAmount('');
                }}
              >
                <option value="">请选择</option>
                <option>是</option>
                <option>否</option>
              </Select>
            </label>
            <label>
              智能体状态
              <Select required value={agentStatus} onChange={(e) => setStatus(e.target.value)}>
                <option value="">请选择</option>
                {['待开发', '开发中', '已上线'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            </label>
          </>
        )}
        <label>
          {action === 'return' ? '退回意见' : '评审说明'}
          <textarea
            required={action === 'return'}
            maxLength={2000}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
          />
        </label>
        {action === 'review' && passed === '是' && (
          <label>
            认定金额（万元）
            <input
              autoComplete="off"
              required
              placeholder="最多6位小数，超出自动截断"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="primary-button" disabled={busy}>
            {busy ? '提交中…' : action === 'review' ? '确认完成评审' : '确认退回'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DraftDeleteDialog({
  entry,
  close,
  deleted,
}: {
  entry: Entry;
  close: () => void;
  deleted: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal title="确认删除草稿" busy={busy} onClose={close}>
      <p>
        确认删除“{entry.fields['智能体应用项目名称'] || '未命名申请'}
        ”？删除后将从草稿列表移除，合同编号可重新使用。
      </p>
      <CapabilityFormError message={error} />
      <div className="dialog-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={close}>
          取消
        </button>
        <button
          type="button"
          className="primary-button"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError('');
            try {
              await api('/' + entry.id + '?version=' + entry.version, { method: 'DELETE' });
              await deleted();
            } catch (e) {
              setError(e instanceof Error ? e.message : '删除失败，请重试');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? '删除中…' : '确认删除'}
        </button>
      </div>
    </Modal>
  );
}
