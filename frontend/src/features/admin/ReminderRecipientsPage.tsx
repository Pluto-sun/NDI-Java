import { ReminderFailuresPanel } from './ReminderFailuresPanel';
import { useCallback, useEffect, useState } from 'react';
import { requestAt, jsonBody } from '../../shared/api/http';
import { Modal } from '../../shared/ui/Modal';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { adminApi } from './api';
type Candidate = {
  id: string;
  loginName: string;
  name: string;
  provinceName: string | null;
  roles: string[];
  valid: boolean;
};
type Configuration = { key: string; version: number; recipients: Candidate[] };
const root = '/api/v1/admin/reminder-recipients';
export default function ReminderRecipientsPage() {
  const [rows, setRows] = useState<(Configuration & { title: string })[] | null>(null);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Configuration | null>(null);
  const [selected, setSelected] = useState<Candidate[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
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
      setNotice('督办接收人已保存');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }
  function row(item: Configuration & { title: string }) {
    return (
      <tr key={item.key}>
        <th scope="row">{item.title}</th>
        <td>
          {item.recipients.length
            ? item.recipients.map((user) => (
                <div key={user.id}>
                  {user.name}（{user.loginName}）{!user.valid && <strong> · 已失效</strong>}
                </div>
              ))
            : '未配置'}
        </td>
        <td>
          <button
            type="button"
            className="secondary-button compact-button"
            onClick={() => {
              setEditing(item);
              setSelected(item.recipients);
              setTerm('');
              setPage(0);
              setError('');
            }}
          >
            配置
          </button>
        </td>
      </tr>
    );
  }
  return (
    <section className="reminder-config-page">
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {!rows ? (
        <Loading />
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
            <table aria-label="集团督办配置">
              <tbody>{rows.filter(({ key }) => key === 'GROUP').map(row)}</tbody>
            </table>
          </section>
          <form
            className="filter-bar"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(search.trim());
            }}
          >
            <label className="filter-w-md">
              省份查询
              <input value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <div className="filter-actions">
              <button className="primary-button">查询</button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => {
                  setSearch('');
                  setQuery('');
                }}
              >
                重置
              </button>
            </div>
          </form>
          <section className="panel reminder-province-list">
            <div className="admin-inner-scroll">
              <table aria-label="省分督办配置">
                <thead>
                  <tr>
                    <th>省分</th>
                    <th>已配置接收人及状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .filter(({ key, title }) => key !== 'GROUP' && title.includes(query))
                    .map(row)}
                </tbody>
              </table>
            </div>
          </section>
          <ReminderFailuresPanel />
        </>
      )}
      {editing && (
        <Modal
          title="配置督办接收人"
          className="reminder-recipient-modal"
          busy={busy}
          onClose={() => setEditing(null)}
        >
          {error && <Feedback tone="error">{error}</Feedback>}
          <p>已选 {selected.length} 个账号。配置不授予项目权限。</p>
          <div className="reminder-selected">
            {selected.map((user) => (
              <button
                key={user.id}
                type="button"
                className="secondary-button compact-button"
                onClick={() => setSelected(selected.filter(({ id }) => id !== user.id))}
              >
                {user.name} · 移除
              </button>
            ))}
          </div>
          <label>
            搜索账号或姓名
            <input
              value={term}
              onChange={(event) => {
                setTerm(event.target.value);
                setPage(0);
              }}
            />
          </label>
          <div className="inline-actions">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setTerm('');
                setPage(0);
              }}
            >
              清空搜索
            </button>
            <button type="button" className="text-button" onClick={() => setSelected([])}>
              清空已选
            </button>
          </div>
          <fieldset className="reminder-candidates" disabled={loading || busy}>
            <legend>可选账号</legend>
            {candidates.map((user) => (
              <label key={user.id}>
                <input
                  type="checkbox"
                  checked={selected.some(({ id }) => id === user.id)}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? [...selected, user]
                        : selected.filter(({ id }) => id !== user.id),
                    )
                  }
                />
                <span>
                  {user.name} · {user.loginName}
                  <small>
                    {user.provinceName ?? '未设置省份'} ·{' '}
                    {user.roles.map((role) => roleLabels[role] ?? role).join('、')}
                  </small>
                </span>
              </label>
            ))}
          </fieldset>
          {loading && <Loading />}
          <div className="dialog-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={page === 0 || loading}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={candidates.length < 20 || loading}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy || loading}
              onClick={() => void save()}
            >
              保存接收人
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
