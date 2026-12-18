import { useBlockingOperation } from './useBlockingOperation';
import { useState } from 'react';
import { jsonBody, requestAt } from '../api/http';
import { Feedback } from './Feedback';
import { Modal } from './Modal';

type RecordVersion = { id: string; version: number };
type Register =
  | 'PROJECTS'
  | 'REVENUE'
  | 'PRODUCTION'
  | 'GEWU'
  | 'GEWU_DEVICE'
  | 'WANGWU'
  | 'AGENTS_LIVE'
  | 'AGENTS_DEVELOPMENT'
  | 'AGENT_REVIEWS';

export function useBatchDelete(
  admin: boolean,
  register: Register,
  query: string,
  rows: readonly RecordVersion[],
  reload: () => Promise<void> | void,
  single = false,
) {
  const blocking = useBlockingOperation();
  const selectable = admin && !single;
  const [selection, setSelection] = useState<{ query: string; records: RecordVersion[] }>({
    query,
    records: [],
  });
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = selection.query === query ? selection.records : [];
  const records = selected.filter(({ id }) => rows.some((row) => row.id === id));
  const select = (next: RecordVersion[]) => setSelection({ query, records: next });

  async function remove() {
    if (!records.length) return;
    let removed = false;
    await blocking.run('正在批量删除记录…', async (signal) => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        // TODO(API): 后端需同步下线 /filtered 接口并移除 /api/v1/admin/record-deletions/PROJECTS 拦截，确保按勾选软删一致
        const result = await requestAt<number | { deleted: number; skippedPending: number }>(
          '/api/v1/record-deletions',
          `/${register}`,
          {
            method: 'POST',
            signal,
            ...jsonBody({ records }),
          },
        );
        select([]);
        setConfirm(false);
        const deleted = typeof result === 'number' ? result : result.deleted;
        setNotice(`已删除 ${deleted} 条记录`);
        removed = true;
      } catch (cause) {
        if (signal.reason?.name !== 'AbortError')
          setError(cause instanceof Error ? cause.message : '批量删除失败，请重试');
      } finally {
        if (signal.reason?.name !== 'AbortError') setBusy(false);
      }
    });
    if (removed) {
      try {
        await reload();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '删除完成，列表刷新失败');
      }
    }
  }

  const head = selectable && (
    <th scope="col" className="batch-select-cell">
      <input
        type="checkbox"
        aria-label="选择本页全部记录"
        disabled={busy || !rows.length}
        checked={!!rows.length && records.length === rows.length}
        onChange={(event) =>
          select(event.target.checked ? rows.map(({ id, version }) => ({ id, version })) : [])
        }
      />
    </th>
  );
  const cell = (row: RecordVersion) =>
    selectable && (
      <td className="batch-select-cell">
        <input
          type="checkbox"
          aria-label={`选择记录 ${rows.findIndex(({ id }) => id === row.id) + 1}`}
          disabled={busy}
          checked={records.some(({ id }) => id === row.id)}
          onChange={(event) =>
            select(
              event.target.checked
                ? [...records, { id: row.id, version: row.version }]
                : records.filter(({ id }) => id !== row.id),
            )
          }
        />
      </td>
    );
  const action = selectable ? (
    <button
      type="button"
      className={
        records.length
          ? 'secondary-button compact-button danger'
          : 'secondary-button compact-button'
      }
      disabled={busy || !records.length}
      onClick={() => {
        setError('');
        setConfirm(true);
      }}
    >
      批量删除{records.length ? `（${records.length}）` : ''}
    </button>
  ) : null;
  const hasFeedback = admin && (!!blocking.overlay || !!notice || (!confirm && !!error) || confirm);
  const feedback = hasFeedback ? (
    <>
      {blocking.overlay}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {!confirm && error && <Feedback tone="error">{error}</Feedback>}
      {confirm && (
        <Modal title="确认批量删除" busy={busy} onClose={() => setConfirm(false)}>
          <p>确认从列表删除选中的 {records.length} 条记录？</p>
          {error && <Feedback tone="error">{error}</Feedback>}
          <div className="dialog-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy || !records.length}
              onClick={() => void remove()}
            >
              确认删除
            </button>
          </div>
        </Modal>
      )}
    </>
  ) : null;

  function deleteOne(row: RecordVersion) {
    if (!admin) return;
    select([row]);
    setError('');
    setConfirm(true);
  }
  return { head, cell, action, feedback, toolbar: feedback, deleteOne };
}
