import { useManagementLedger } from '../ui/useManagementLedger';
import { Button, Empty } from 'antd';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { requestAt } from '../api/http';
import { useLiveQuery } from '../api/useLiveQuery';
import { refreshNotificationCounts } from '../events/notificationEvents';
import { Feedback, Loading } from '../ui/Feedback';
import { InfoTooltip } from '../ui/InfoTooltip';
import { LedgerPagination, localLedgerPage } from '../ui/LedgerPagination';
const root = '/api/v1/capability/agent-reviews';
const load = (signal: AbortSignal) =>
  requestAt<
    { id: string; reviewId: string; kind: string; read_at: string | null; created_at: string }[]
  >(root, '/notices', { signal });
export function AgentReviewNotices({ refreshRevision = 0 }: { refreshRevision?: number }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const result = useLiveQuery(
    useCallback(
      (signal: AbortSignal) => {
        void refreshRevision;
        return load(signal);
      },
      [refreshRevision],
    ),
    '评审通知加载失败',
  );
  const ledger = useManagementLedger('', {});
  const notices = localLedgerPage('智能体评审通知', result.data ?? [], ledger);
  return (
    <section className="panel">
      <h2>智能体评审通知</h2>
      {error && <Feedback tone="error">{error}</Feedback>}
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {!result.data && result.busy && <Loading />}
      <ul className="capability-file-list">
        {notices.rows.map((n) => (
          <li key={n.id}>
            <span>
              {
                (
                  {
                    SUBMITTED: '有新的智能体待评审',
                    RETURNED: '评审申请已退回',
                    REVIEWED: '评审结果已生效',
                  } as Record<string, string>
                )[n.kind]
              }
            </span>
            <div className="inline-actions">
              <Link
                className="secondary-button compact-button"
                to={'/capability/agent-reviews/' + n.reviewId}
              >
                查看记录
              </Link>
              {!n.read_at && (
                <Button
                  type="link"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError('');
                    try {
                      await requestAt(root, '/notices/' + n.id + '/read', { method: 'POST' });
                      refreshNotificationCounts();
                      await result.refresh();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : '标记失败，请重试');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  标记已读
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {result.data && notices.pagination}
      {result.data?.length === 0 && <Empty description="暂无评审通知。" />}
    </section>
  );
}
export function AgentReviewPending({ refreshRevision = 0 }: { refreshRevision?: number }) {
  const ledger = useManagementLedger('', {});
  const page = Number(ledger.get('page', '0'));
  const setPage = (v: number) => ledger.set('page', v);
  const load = useCallback(
    (signal: AbortSignal) =>
      requestAt<{
        items: { id: string; fields: Record<string, string> }[];
        totalElements: number;
        totalPages: number;
      }>(root, '?view=PENDING_REVIEW&page=' + page + '&size=' + ledger.pageSize, { signal }),
    [page, ledger.pageSize, refreshRevision],
  );
  const result = useLiveQuery(load, '待评审队列加载失败');
  return (
    <section className="panel message-section">
      <h2 className="title-with-tip">
        智能体评审待办
        <InfoTooltip
          content="数智办理全国队列；接口人查看负责省份内申请。提交人不能评审本人申请。"
          label="智能体评审待办说明"
          align="left"
        />
      </h2>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {!result.data && result.busy && <Loading />}
      <ul className="capability-file-list">
        {result.data?.items.map((e) => (
          <li key={e.id}>
            <span>
              {e.fields['智能体应用项目名称']}
              <br />
              <small>{e.fields['合同编号']}</small>
            </span>
            <Link
              className="secondary-button compact-button"
              to={'/capability/agent-reviews/' + e.id}
            >
              查看／办理
            </Link>
          </li>
        ))}
      </ul>
      {result.data?.totalElements === 0 && <Empty description="暂无待评审记录。" />}
      {result.data && (
        <LedgerPagination
          label="智能体待评审"
          page={page}
          pageSize={ledger.pageSize}
          onSizeChange={ledger.setPageSize}
          totalElements={result.data.totalElements}
          onPageChange={setPage}
        />
      )}
    </section>
  );
}
