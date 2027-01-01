import { useFeedback, confirmDanger } from './feedbackService';
import { ActionButton } from './ActionButton';
import { Checkbox } from 'antd';
import { useState } from 'react';
import { jsonBody, requestAt } from '../api/http';
import { AppModal } from './AppModal';
import { Feedback } from './Feedback';
import { useBlockingOperation } from './useBlockingOperation';

type RecordVersion = { id: string; version: number };
type Register =
  | 'PROJECTS'
  | 'REVENUE'
  | 'PRODUCTION'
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
  reload: (removed: number) => Promise<void> | void,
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
  const { success } = useFeedback();
  const selected = selection.query === query ? selection.records : [];
  const records = rows
    .filter((row) => selected.some(({ id }) => id === row.id))
    .map(({ id, version }) => ({ id, version }));
  const select = (next: RecordVersion[]) => setSelection({ query, records: next });

  async function remove() {
    if (!records.length) return;
    let removed = 0;
    await blocking.run('正在批量删除记录…', async (signal) => {
      setBusy(true);
      setError('');

      try {
        const deleted =
          register === 'PROJECTS'
            ? (
                await requestAt<{ affected: number }>('/api/v1/opportunities', '/batch-delete', {
                  method: 'POST',
                  signal,
                  ...jsonBody(records),
                })
              ).affected
            : await requestAt<number>('/api/v1/record-deletions', `/${register}`, {
                method: 'POST',
                signal,
                ...jsonBody({ records }),
              });
        select([]);
        setConfirm(false);
        success(`已删除 ${deleted} 条记录`);
        removed = deleted;
      } catch (cause) {
        if (signal.reason?.name !== 'AbortError')
          setError(cause instanceof Error ? cause.message : '批量删除失败，请重试');
      } finally {
        if (signal.reason?.name !== 'AbortError') setBusy(false);
      }
    });
    if (removed) {
      try {
        await reload(removed);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '删除完成，列表刷新失败');
      }
    }
  }

  const allChecked = rows.length > 0 && records.length === rows.length;
  const indeterminate = records.length > 0 && records.length < rows.length;

  const head = selectable ? (
    <Checkbox
      aria-label="选择本页全部记录"
      disabled={busy || !rows.length}
      checked={allChecked}
      indeterminate={indeterminate}
      onChange={(event) =>
        select(event.target.checked ? rows.map(({ id, version }) => ({ id, version })) : [])
      }
    />
  ) : null;

  const cell = (row: RecordVersion) =>
    selectable ? (
      <Checkbox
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
    ) : null;

  const action = selectable ? (
    <ActionButton
      kind="danger"
      size="small"
      disabled={busy || !records.length}
      onClick={() => {
        setError('');
        setConfirm(true);
      }}
    >
      批量删除{records.length ? `（${records.length}）` : ''}
    </ActionButton>
  ) : null;

  const hasFeedback = admin && (!!blocking.overlay || (!confirm && !!error) || confirm);
  const feedback = hasFeedback ? (
    <>
      {blocking.overlay}
      {!confirm && error && <Feedback tone="error">{error}</Feedback>}
      <AppModal
        open={confirm}
        {...confirmDanger('确认批量删除')}
        okDisabled={!records.length}
        submitting={busy}
        onOk={() => void remove()}
        onCancel={() => setConfirm(false)}
      >
        <p style={{ margin: '0 0 8px' }}>确认从列表删除选中的 {records.length} 条记录？</p>
        {error && <Feedback tone="error">{error}</Feedback>}
      </AppModal>
    </>
  ) : null;

  function deleteOne(row: RecordVersion) {
    if (!admin) return;
    select([{ id: row.id, version: row.version }]);
    setError('');
    setConfirm(true);
  }

  return {
    head,
    cell,
    action,
    feedback,
    toolbar: feedback,
    deleteOne,
    selectedIds: records.map((item) => item.id),
    selectedCount: records.length,
    clearSelection: () => select([]),
  };
}
