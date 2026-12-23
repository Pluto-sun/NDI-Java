import { ActionButton } from '../../shared/ui/ActionButton';
import { Skeleton } from 'antd';
import { useMemo } from 'react';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button, Input } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Page } from '../../shared/api/http';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { projectsApi } from '../../shared/projects/api';
import { inactivityApi, type InactivityTriggerResult } from '../../shared/projects/inactivityApi';
import { ProjectInactivityAuditPanel } from '../../shared/projects/ProjectInactivityAuditPanel';
import type { ProjectSummary } from '../../shared/types';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { Select } from '../../shared/ui/Select';
import { ReminderFailuresPanel } from './ReminderFailuresPanel';

const levels = [
  { days: 30, label: '30 天：通知省分负责人' },
  { days: 33, label: '33 天：通知接口人' },
  { days: 36, label: '36 天：通知集团' },
];

export function InactivityAdministrationPage({ accountId }: { accountId: string }) {
  const ledger = useManagementLedger(accountId, { projectName: 'text', projectCode: 'text' });
  const key = ledger.params.toString();
  const query = useMemo(
    () => ({
      projectName: new URLSearchParams(key).get('projectName') ?? '',
      projectCode: new URLSearchParams(key).get('projectCode') ?? '',
      page: Number(new URLSearchParams(key).get('page') ?? 0),
    }),
    [key],
  );
  const setQuery = (next: typeof query) =>
    ledger.change(
      new URLSearchParams({ ...next, size: String(ledger.pageSize), page: String(next.page) }),
    );
  const [name, setName] = useState(query.projectName);
  const [code, setCode] = useState(query.projectCode);
  useEffect(() => {
    setName(query.projectName);
    setCode(query.projectCode);
    clearSelection();
  }, [key]);
  const [projects, setProjects] = useState<Page<ProjectSummary> | null>(null);
  const [selected, setSelected] = useState<ProjectSummary | null>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<InactivityTriggerResult | null>(null);
  const [revision, setRevision] = useState(0);
  const summary = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (error) summary.current?.focus();
  }, [error]);
  useEffect(() => {
    if (confirming) confirmation.current?.focus();
    else if (wasConfirming.current) submitButton.current?.focus();
    // 确认面板关闭后恢复发起按钮焦点，不因项目选择或轮询抢走焦点。
    wasConfirming.current = confirming;
  }, [confirming]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setProjects(null);
    setError('');
    projectsApi
      .list({ ...query, includeTerminated: false }, ledger.pageSize)
      .then((data) => {
        if (active) setProjects(data);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '项目查询失败，请重新查询');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, revision, ledger.pageSize]);
  function clearSelection() {
    setSelected(null);
    setResult(null);
    setConfirming(false);
  }
  async function trigger() {
    if (!selected || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await inactivityApi.trigger(selected.id, days));
      setConfirming(false);
      setRevision((value) => value + 1);
      refreshNotificationCounts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '督办触发失败，请核对项目状态后重试');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <LedgerPageShell
      title="督办管理"
      compact
      className="settings-ledger management-ledger inactivity-admin"
    >
      {ledger.tools(() => setRevision((v) => v + 1), loading)}
      {error && (
        <div ref={summary} tabIndex={-1}>
          <Feedback tone="error">{error}</Feedback>
        </div>
      )}
      <form
        style={{ display: 'flex', gap: 12, alignItems: 'end', marginBottom: 12 }}
        aria-label="查询督办项目"
        onSubmit={(event) => {
          event.preventDefault();
          clearSelection();
          setQuery({ projectName: name, projectCode: code, page: 0 });
        }}
      >
        <label className="filter-w-lg">
          项目名称
          <Input
            value={name}
            maxLength={200}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="filter-w-md">
          项目编号
          <Input
            value={code}
            maxLength={80}
            disabled={busy}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <div className="filter-actions">
          <ActionButton kind="query" htmlType="submit" disabled={busy || loading}>
            查询督办项目
          </ActionButton>
        </div>
      </form>
      {loading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <section className="panel drill-controls">
          <h2 className="title-with-tip">
            选择演练对象
            <InfoTooltip
              content="管理员手动演练超时提醒。该操作会发送真实站内通知，但不修改项目实际最近变动时间。"
              label="演练规则说明"
              align="left"
            />
          </h2>
          <label>
            测试项目
            <Select
              aria-label="测试项目"
              disabled={busy}
              value={selected?.id ?? ''}
              onChange={(event) => {
                setSelected(projects?.items.find((item) => item.id === event.target.value) ?? null);
                setResult(null);
                setConfirming(false);
                setError('');
              }}
            >
              <option value="">请选择本页项目</option>
              {projects?.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.projectCode} · {item.projectName}
                </option>
              ))}
            </Select>
          </label>

          <div className="drill-results">
            {!projects?.items.length && (
              <span role="status">暂无符合条件的未终止项目，请调整查询条件。</span>
            )}
            {projects && (
              <LedgerPagination
                label="督办项目"
                page={query.page}
                pageSize={ledger.pageSize}
                onSizeChange={ledger.setPageSize}
                totalElements={projects.totalElements}
                onPageChange={(next) => {
                  clearSelection();
                  setQuery({ ...query, page: next });
                }}
              />
            )}
          </div>
          <label>
            模拟未变动天数
            <Select
              aria-label="模拟未变动天数"
              disabled={busy}
              value={days}
              onChange={(event) => {
                setDays(Number(event.target.value));
                setConfirming(false);
                setResult(null);
              }}
            >
              {levels.map((level) => (
                <option key={level.days} value={level.days}>
                  {level.label}
                </option>
              ))}
            </Select>
          </label>
          <p className="subtle">
            仅触发选定层级，不补发其他层级；同一项目周期已处理或已发送的层级不会重复发送。已终止项目只读。
          </p>
          <ActionButton
            kind="create"
            ref={submitButton}
            htmlType="button"

            disabled={!selected || busy || confirming}
            onClick={() => {
              setConfirming(true);
              setResult(null);
              setError('');
            }}
          >
            手动发起督办
          </ActionButton>
        </section>
      )}
      {confirming && selected && (
        <section className="panel" aria-labelledby="trigger-confirmation">
          <h2 id="trigger-confirmation" ref={confirmation} tabIndex={-1}>
            确认发送督办
          </h2>
          <p>
            {selected.projectCode} · {selected.projectName}
          </p>
          <p>
            {levels.find((level) => level.days === days)?.label}
            。确认后将立即尝试发送真实站内通知，不能撤回。
          </p>
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              marginBlock: 12,
            }}
          >
            <Button
              htmlType="button"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
              }}
            >
              取消发送
            </Button>
            <Button htmlType="button" type="primary" disabled={busy} onClick={() => void trigger()}>
              {busy ? '正在发送…' : '确认发送'}
            </Button>
          </div>
        </section>
      )}
      {result && (
        <Feedback
          tone={result.delivered && result.status !== 'PARTIAL_FAILURE' ? 'success' : 'muted'}
        >
          {result.status === 'PARTIAL_FAILURE'
            ? '部分督办已发送，失效账号及失败原因请查看下方记录。'
            : result.delivered
              ? `督办已发送，接收人数：${result.recipients}。`
              : result.status === 'NO_RECIPIENTS'
                ? '本次未发送：未找到符合条件的接收人。请检查督办接收人配置和接口人范围。'
                : '本次未发送：同一周期的该层级提醒已发送，或督办已处理。'}
        </Feedback>
      )}
      {selected && (
        <>
          <p>
            <Link className="secondary-button" to={`/opportunities/${selected.id}`}>
              查看项目详情
            </Link>
          </p>
          <ProjectInactivityAuditPanel
            key={selected.id}
            projectId={selected.id}
            revision={revision}
          />
        </>
      )}
      <ReminderFailuresPanel />
    </LedgerPageShell>
  );
}
