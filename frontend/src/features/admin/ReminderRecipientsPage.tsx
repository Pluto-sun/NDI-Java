import { localLedgerPage } from '../../shared/ui/LedgerPagination';
import { useFeedback } from '../../shared/ui/feedbackService';
import { ActionButton } from '../../shared/ui/ActionButton';
import { Skeleton } from 'antd';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button, Checkbox, Input } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { jsonBody, requestAt } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { FormSection, FormModalShell } from '../../shared/ui/OverlayShell';

import { adminApi } from './api';
import { RecipientsTable } from './RecipientsTable';
import { ReminderFailuresPanel } from './ReminderFailuresPanel';
type Candidate = {
  id: string;
  loginName: string;
  name: string;
  provinceName: string | null;
  roles: string[];
  valid: boolean;
};
export type Configuration = { key: string; version: number; recipients: Candidate[] };
const root = '/api/v1/admin/reminder-recipients';
export default function ReminderRecipientsPage({ accountId }: { accountId: string }) {
  const { success } = useFeedback();
  const ledger = useManagementLedger(accountId, { query: 'text' });
  const [rows, setRows] = useState<(Configuration & { title: string })[] | null>(null);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const query = ledger.get('query');
  const setQuery = (value: string) => ledger.set('query', value);
  const [search, setSearch] = useState(query);
  useEffect(() => setSearch(query), [query]);
  const [editing, setEditing] = useState<Configuration | null>(null);
  const [selected, setSelected] = useState<Candidate[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const configuration = await adminApi.configuration();
    setRoleLabels(Object.fromEntries(configuration.roles.map(({ code, label }) => [code, label])));
    const keys = [{ id: 'GROUP', name: '全国集团督办人' }, ...configuration.provinces];
    const loaded = await Promise.all(
      keys.map(async ({ id, name }) => ({
        ...(await requestAt<Configuration>(root, '/' + id)),
        title: name,
      })),
    );
    setRows(loaded);
    setError('');
  }, []);
  useEffect(() => {
    void load().catch((cause) => setError(cause.message));
  }, [load]);
  useEffect(() => {
    if (!editing) return;
    const controller = new AbortController();
    setLoading(true);
    requestAt<Candidate[]>(
      root,
      '/' +
        editing.key +
        '/candidates?' +
        new URLSearchParams({ search: term, page: String(page), size: '20' }),
      { signal: controller.signal },
    )
      .then((users) => {
        if (!controller.signal.aborted) setCandidates(users);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [editing, term, page]);
  async function save() {
    if (!editing || busy) return;
    setBusy(true);
    setError('');
    try {
      await requestAt<Configuration>(root, '/' + editing.key, {
        method: 'PUT',
        ...jsonBody({ version: editing.version, recipientIds: selected.map(({ id }) => id) }),
      });
      setEditing(null);
      success('督办接收人已保存');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }
  const provinces = localLedgerPage(
    '省分督办配置',
    (rows ?? []).filter(({ key, title }) => key !== 'GROUP' && title.includes(query)),
    ledger,
  );
  function edit(item: Configuration) {
    setEditing(item);
    setSelected(item.recipients);
    setTerm('');
    setPage(0);
    setError('');
  }
  return (
    <LedgerPageShell
      title="督办接收人配置"
      compact
      className="settings-ledger management-ledger reminder-config-page"
    >
      {ledger.tools(() => {
        void load().catch((c) => setError(c.message));
      }, !rows)}
      {error && <Feedback tone="error">{error}</Feedback>}
      {!rows ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <>
          <section className="panel">
            <h2 className="title-with-tip">
              集团督办人
              <InfoTooltip
                content="30 天通知省分配置，33 天通知责任接口人，36 天通知集团配置。"
                label="督办级联提醒规则"
                align="left"
              />
            </h2>
            <RecipientsTable
              data={rows.filter(({ key }) => key === 'GROUP')}
              label="集团督办配置"
              edit={edit}
            />
          </section>
          <form
            style={{ display: 'flex', gap: 12, alignItems: 'end', marginBottom: 12 }}
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(search.trim());
            }}
          >
            <label className="filter-w-md">
              省份查询
              <Input value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <div className="filter-actions">
              <ActionButton kind="query" htmlType="submit">
                查询
              </ActionButton>
              <ActionButton
                kind="secondary"
                htmlType="button"
                onClick={() => {
                  setSearch('');
                  setQuery('');
                }}
              >
                重置
              </ActionButton>
            </div>
          </form>
          <section className="panel reminder-province-list">
            <div className="admin-inner-scroll">
              <RecipientsTable data={provinces.rows} label="省分督办配置" edit={edit} />
            </div>
            {provinces.pagination}
          </section>
          <ReminderFailuresPanel />
        </>
      )}
      {editing && (
        <FormModalShell
          values={selected.map((item) => item.id).sort()}
          open
          okText="保存接收人"
          onOk={() => void save()}
          okDisabled={loading}
          title="配置督办接收人"
          className="reminder-recipient-modal"
          submitting={busy}
          onCancel={() => setEditing(null)}
        >
          {error && <Feedback tone="error">{error}</Feedback>}
          <p>已选 {selected.length} 个账号。配置不授予项目权限。</p>
          <div className="reminder-selected">
            {selected.map((user) => (
              <Button
                key={user.id}
                htmlType="button"
                data-dirty
                onClick={() => setSelected(selected.filter(({ id }) => id !== user.id))}
              >
                {user.name} · 移除
              </Button>
            ))}
          </div>
          <label>
            搜索账号或姓名
            <Input
              data-search
              value={term}
              onChange={(event) => {
                setTerm(event.target.value);
                setPage(0);
              }}
            />
          </label>
          <div className="inline-actions">
            <Button
              htmlType="button"
              type="link"
              onClick={() => {
                setTerm('');
                setPage(0);
              }}
            >
              清空搜索
            </Button>
            <Button htmlType="button" type="link" data-dirty onClick={() => setSelected([])}>
              清空已选
            </Button>
          </div>
          <FormSection title="可选账号">
            <fieldset
              aria-label="可选账号"
              className="reminder-candidates"
              style={{ border: 0, padding: 0, height: 160, overflowY: 'auto' }}
              disabled={loading || busy}
            >
              {candidates.map((user) => (
                <Checkbox
                  key={user.id}
                  checked={selected.some(({ id }) => id === user.id)}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? [...selected, user]
                        : selected.filter(({ id }) => id !== user.id),
                    )
                  }
                >
                  <span>
                    {user.name} · {user.loginName}
                    <small>
                      {user.provinceName ?? '未设置省份'} ·{' '}
                      {user.roles.map((role) => roleLabels[role] ?? role).join('、')}
                    </small>
                  </span>
                </Checkbox>
              ))}
            </fieldset>
          </FormSection>
          {loading && <Skeleton active paragraph={{ rows: 8 }} />}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
            <Button
              htmlType="button"
              disabled={page === 0 || loading}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </Button>
            <Button
              htmlType="button"
              disabled={candidates.length < 20 || loading}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </Button>
          </div>
        </FormModalShell>
      )}
    </LedgerPageShell>
  );
}
