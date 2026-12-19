import { usePermissions } from '../../shared/auth/PermissionContext';
import { RevenueSourceForm, SourceChange, type SourcePermissions } from './RevenueSourceForm';
import { integratedAreaName, revenueProjectStatuses } from './sourceOptions';
import { revenueText } from './format';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { Select } from '../../shared/ui/Select';
import { Modal } from '../../shared/ui/Modal';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { ApprovalDecisionDialog } from '../../shared/approval/ApprovalDecisionDialog';
import { dateTime } from '../../shared/ui/format';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import type { ProjectUser } from '../../shared/types';
import {
  revenueApi,
  stateLabels,
  statusLabels,
  money,
  type Entry,
  type Reference,
  type Approval,
  type History,
  type Recognition,
} from './api';
import './revenue.css';
const message = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请稍后重试');
export function RecognitionForm({
  entry,
  reference,
  onSaved,
  onClose,
}: {
  entry: Entry;
  reference: Reference;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState({
      amount: String(entry.recognition?.amount ?? ''),
      reportedProjectName: entry.recognition?.reportedProjectName ?? '',
      projectStatus: entry.recognition?.projectStatus ?? '',
      integratedTarget:
        entry.recognition?.integratedOrganization ?? entry.recognition?.integratedProvinceId ?? '',
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [approvers, setApprovers] = useState<{ id: string; displayName: string }[] | null>(null);
  const [approverId, setApproverId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    let active = true;
    revenueApi
      .approvers(entry.id, entry.version)
      .then((users) => {
        if (active) setApprovers(users);
      })
      .catch((failure) => {
        if (active) setError(message(failure));
      });
    return () => {
      active = false;
    };
  }, [entry.id, entry.version]);
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = Number(value.amount.replaceAll(',', ''));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('认定金额须大于零');
      return;
    }
    setError('');
    if (!confirming) {
      setConfirming(true);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const { integratedTarget, ...recognition } = value;
      const isOrganization = reference.integratedOrganizations.includes(integratedTarget);
      await revenueApi.recognize(
        entry,
        {
          ...recognition,
          integratedProvinceId: isOrganization ? null : integratedTarget || null,
          integratedOrganization: isOrganization ? integratedTarget : null,
        },
        approverId,
      );
      refreshNotificationCounts();
      onSaved();
    } catch (e) {
      setError(message(e));
      setConfirming(false);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title={entry.recognition ? '修改认定' : '首次认定'}
      className="ledger-form-modal"
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={save}>
        {error && <Feedback tone="error">{error}</Feedback>}
        <p className="subtle">
          条款金额 {money(entry.clauseAmount)} 元；来源本月计收 {money(entry.sourceAmount)} 元。
          指定审核人，审核通过前保留当前认定结果。
        </p>
        {approvers?.length === 0 && <Feedback tone="error">当前没有可选的审核人。</Feedback>}
        <fieldset className="recognition-fields" disabled={confirming}>
          <div className="facts-form facts-form-wide-label">
            <label className="facts-form-item">
              <span className="facts-form-label">审核人</span>
              <span className="facts-form-control">
                <Select
                  required
                  disabled={!approvers?.length}
                  value={approverId}
                  onChange={(event) => setApproverId(event.target.value)}
                >
                  <option value="">请选择审核人</option>
                  {approvers?.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.displayName}
                    </option>
                  ))}
                </Select>
              </span>
            </label>
            <label className="facts-form-item">
              <span className="facts-form-label">认定金额（元）</span>
              <span className="facts-form-control">
                <input
                  required
                  inputMode="decimal"
                  value={value.amount}
                  onChange={(e) => setValue({ ...value, amount: e.target.value })}
                />
              </span>
            </label>
            <label className="facts-form-item facts-span-full">
              <span className="facts-form-label">通报项目名称</span>
              <span className="facts-form-control">
                <input
                  required
                  maxLength={300}
                  value={value.reportedProjectName}
                  placeholder="--"
                  onChange={(e) => setValue({ ...value, reportedProjectName: e.target.value })}
                />
              </span>
            </label>
            <label className="facts-form-item">
              <span className="facts-form-label">项目状态</span>
              <span className="facts-form-control">
                <Select
                  value={value.projectStatus}
                  onChange={(e) => setValue({ ...value, projectStatus: e.target.value })}
                >
                  <option value="">--</option>
                  {revenueProjectStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </Select>
              </span>
            </label>
            <label className="facts-form-item">
              <span className="facts-form-label">对应省分（集成）</span>
              <span className="facts-form-control">
                <Select
                  value={value.integratedTarget}
                  onChange={(e) => setValue({ ...value, integratedTarget: e.target.value })}
                >
                  <option value="">--</option>
                  {reference.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {reference.integratedOrganizations.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Select>
              </span>
            </label>
          </div>
        </fieldset>
        {confirming && (
          <p className="recognition-confirmation" role="status">
            确认将 {money(value.amount)} 元的认定申请提交给
            {approvers?.find(({ id }) => id === approverId)?.displayName}审核？
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={confirming ? () => setConfirming(false) : onClose}
          >
            {confirming ? '返回修改' : '取消'}
          </button>
          <button className="primary-button" disabled={busy || !approverId}>
            {busy ? '提交中…' : confirming ? '确认提交' : '提交认定申请'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
const detailText = (value: string | number | null | undefined) => {
  const text = revenueText(value);
  return text === '--' ? '—' : text;
};
const detailMoney = (value: string | number | null | undefined) => {
  const text = money(value);
  return text === '--' ? '—' : text;
};
const longRevenueFields = new Set(['项目名称', '合同名称', '产品名称', '客户名称', '自然客户名称']);

function RecognitionValue({
  value,
  reference,
}: {
  value: Recognition | null;
  reference: Reference;
}) {
  return value ? (
    <dl className="revenue-detail">
      <div>
        <dt>认定金额（元）</dt>
        <dd>{detailMoney(value.amount)}</dd>
      </div>
      <div>
        <dt>通报项目名称</dt>
        <dd>{detailText(value.reportedProjectName)}</dd>
      </div>
      <div>
        <dt>项目状态</dt>
        <dd>{detailText(value.projectStatus)}</dd>
      </div>
      <div>
        <dt>对应省分（集成）</dt>
        <dd>{detailText(integratedAreaName(value, reference))}</dd>
      </div>
    </dl>
  ) : (
    <p className="subtle">尚无生效认定</p>
  );
}
export function RevenueDetailPage({ me }: { me: ProjectUser }) {
  const { hasPermission } = usePermissions();
  const canApprove = hasPermission('approval.revenue_recognition:approve');
  const canInitiate = hasPermission('approval.revenue_recognition:initiate');
  const canEdit = hasPermission('revenue:edit');
  const { id = '' } = useParams();
  const [entry, setEntry] = useState<Entry | null>(null),
    [reference, setReference] = useState<Reference | null>(null),
    [requests, setRequests] = useState<Approval[]>([]),
    [history, setHistory] = useState<History[]>([]),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [editing, setEditing] = useState(false),
    [decision, setDecision] = useState<{ request: Approval; kind: string } | null>(null),
    [opinion, setOpinion] = useState(''),
    [busy, setBusy] = useState(false);
  const [sourcePermissions, setSourcePermissions] = useState<SourcePermissions | null>(null);
  const [sourceEditing, setSourceEditing] = useState(false);
  const loadRevision = useRef(0);
  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    const [e, r, a, h, sourceRights] = await Promise.all([
      revenueApi.detail(id),
      revenueApi.reference(),
      revenueApi.requests(id),
      revenueApi.history(id),
      revenueApi.sourcePermissions(id),
    ]);
    if (loadRevision.current !== revision) return;
    setEntry(e);
    setReference(r);
    setRequests(a);
    setHistory(h);
    setSourcePermissions(sourceRights);
  }, [id]);
  useEffect(() => {
    setEntry(null);
    void load().catch((e) => setError(message(e)));
    return () => {
      loadRevision.current += 1;
    };
  }, [load]);
  async function decide() {
    if (!entry || !decision) return;
    setBusy(true);
    try {
      await revenueApi.decide(entry, decision.request, decision.kind, opinion);
      setDecision(null);
      setNotice('审批操作已完成');
      refreshNotificationCounts();
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const openDecision = (request: Approval, kind: string) => {
    setError('');
    setOpinion('');
    setDecision({ request, kind });
  };
  const decisionSubject =
    decision?.request.requestType === 'SOURCE_CHANGE' ? '计收来源修改申请' : '计收认定申请';
  return (
    <section className="ledger-detail-page">
      <LedgerDetailActions>
        {canEdit && sourcePermissions?.canEdit && !sourceEditing && (
          <button
            className="secondary-button"
            onClick={() => {
              setNotice('');
              setSourceEditing(true);
            }}
          >
            修改来源信息
          </button>
        )}
        {canInitiate && entry?.canRecognize && !sourceEditing && (
          <button className="primary-button" onClick={() => setEditing(true)}>
            {entry.recognition ? '修改认定' : '首次认定'}
          </button>
        )}
      </LedgerDetailActions>
      <div className="ledger-detail-body">
        {error && !decision && <Feedback tone="error">{error}</Feedback>}
        {notice && <Feedback tone="success">{notice}</Feedback>}
        {entry && reference ? (
          <>
            <section className="panel form-panel">
              <h2>{sourceEditing ? '修改来源信息' : '来源信息'}</h2>
              <p className="subtle">
                月账期 {entry.month} · {stateLabels[entry.state]} · 金额单位：元
              </p>
              {sourceEditing && sourcePermissions ? (
                <RevenueSourceForm
                  inline
                  entry={entry}
                  reference={reference}
                  permissions={sourcePermissions}
                  onClose={() => setSourceEditing(false)}
                  onSaved={(saved) => {
                    setSourceEditing(false);
                    setNotice(
                      sourcePermissions.approvalRequired
                        ? saved.pendingRequestId
                          ? '来源修改申请已提交'
                          : '来源信息未发生变化'
                        : '来源信息已保存',
                    );
                    void load().catch((cause) => setError(message(cause)));
                  }}
                />
              ) : (
                <dl className="revenue-detail">
                  {reference.fields.map((f) => {
                    const text = detailText(entry.source[f]);
                    const full = longRevenueFields.has(f) || text.length > 28;
                    return (
                      <div key={f} className={full ? 'facts-span-full' : undefined}>
                        <dt>{f}</dt>
                        <dd>{text}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </section>
            <section className="panel form-panel">
              <h2>当前生效认定</h2>
              <RecognitionValue value={entry.recognition} reference={reference} />
              {entry.recognizedAt && (
                <p className="subtle">生效时间：{dateTime(entry.recognizedAt)}</p>
              )}
            </section>
            <section className="panel form-panel">
              <h2>审核申请</h2>
              {requests.length === 0 && <p>暂无审核申请</p>}
              {requests.map((r) => (
                <article className="revenue-request" key={r.id}>
                  <h3>
                    {r.requestType === 'SOURCE_CHANGE' ? '来源修改' : '认定'} ·{' '}
                    {statusLabels[r.status]} · {r.initiatorName} → {r.approverName}
                  </h3>
                  <p className="subtle">提交时间 {dateTime(r.createdAt)}</p>
                  {r.requestType === 'SOURCE_CHANGE' ? (
                    <SourceChange before={r.beforeSource ?? {}} after={r.proposedSource ?? {}} />
                  ) : (
                    <RecognitionValue value={r.proposed} reference={reference} />
                  )}
                  {r.opinion && <p>审核意见：{r.opinion}</p>}
                  {r.status === 'PENDING' && (
                    <div className="inline-actions">
                      {r.initiatorId === me.id && (
                        <button
                          className="secondary-button"
                          onClick={() => openDecision(r, 'WITHDRAWN')}
                        >
                          撤销申请
                        </button>
                      )}
                      {r.approverId === me.id && canApprove && (
                        <>
                          <button
                            className="primary-button"
                            onClick={() => openDecision(r, 'APPROVED')}
                          >
                            通过
                          </button>
                          <button
                            className="secondary-button"
                            onClick={() => openDecision(r, 'REJECTED')}
                          >
                            驳回
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </section>
            <section className="panel form-panel">
              <h2>认定修改历史</h2>
              {history.length === 0 && <p>暂无生效历史</p>}
              {history.map((h) => (
                <article className="revenue-request" key={h.id}>
                  <h3>
                    {h.actorName} · {dateTime(h.occurredAt)}
                  </h3>
                  <p>修改前</p>
                  <RecognitionValue value={h.beforeValue} reference={reference} />
                  <p>生效后</p>
                  <RecognitionValue value={h.afterValue} reference={reference} />
                </article>
              ))}
            </section>
            {editing && (
              <RecognitionForm
                entry={entry}
                reference={reference}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  setNotice('认定申请已提交');
                  void load().catch((e) => setError(message(e)));
                }}
              />
            )}
            {decision && (
              <ApprovalDecisionDialog
                title={
                  decision.kind === 'WITHDRAWN'
                    ? `撤销${decisionSubject}`
                    : decision.kind === 'APPROVED'
                      ? `通过${decisionSubject}`
                      : `驳回${decisionSubject}`
                }
                description={
                  decision?.request.requestType === 'SOURCE_CHANGE'
                    ? '审核通过后替换来源信息，生效认定信息保持原值。'
                    : '待审值只有审核通过后才会替换当前认定结果。'
                }
                busy={busy}
                error={error}
                onClose={() => setDecision(null)}
                onConfirm={decide}
                opinion={{
                  value: opinion,
                  onChange: setOpinion,
                  required: decision.kind === 'REJECTED',
                }}
              />
            )}
          </>
        ) : (
          !error && <Loading />
        )}
      </div>
    </section>
  );
}
