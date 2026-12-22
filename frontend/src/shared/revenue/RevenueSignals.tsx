import { StatusTabs } from '../ui/StatusTabs';
import { useManagementLedger } from '../ui/useManagementLedger';
import { Button, Empty } from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { refreshNotificationCounts } from '../events/notificationEvents';
import { Feedback, Loading } from '../ui/Feedback';
import { InfoTooltip } from '../ui/InfoTooltip';
import { LedgerPagination, localLedgerPage } from '../ui/LedgerPagination';
import { dateTime } from '../ui/format';
import { money, revenueApi, statusLabels, type Approval, type Notice } from './api';
const message = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请稍后重试');
export function RevenuePending({ refreshRevision = 0 }: { refreshRevision?: number }) {
  const ledger = useManagementLedger('', { revenueView: ['pending', 'mine', 'history'] });
  const view = ledger.get('revenueView', 'pending');
  const setView = (v: string) => ledger.set('revenueView', v);
  const page = Number(ledger.get('page', '0'));
  const setPage = (v: number) => ledger.set('page', v);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<Approval[]>([]),
    [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const pending =
      view === 'pending'
        ? revenueApi
            .pending()
            .then((items) => ({ items, totalPages: 1, totalElements: items.length }))
        : revenueApi.requestPage(view, page, ledger.pageSize);
    pending
      .then((result) => {
        if (active) {
          setItems(result.items);
          setTotal(result.totalElements);
        }
      })
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [view, ledger.pageSize, page, refreshRevision]);
  const pendingPage = localLedgerPage('计收待审核', items, ledger);
  return (
    <section className="message-section" aria-label="计收审核列表">
      <div className="message-section-heading">
        <h2 className="title-with-tip" aria-label="计收审核待办">
          计收审核待办
          <InfoTooltip
            content="查看认定金额、发起人与办理状态，进入计收详情处理申请。"
            label="计收审核待办说明"
            align="left"
          />
        </h2>
      </div>
      <StatusTabs
        label="计收审核视图"
        activeKey={view}
        items={[
          { key: 'pending', label: '计收待我审核' },
          { key: 'mine', label: '计收我发起的申请' },
          { key: 'history', label: '计收审核历史' },
        ]}
        onChange={(key) => {
          setPage(0);
          setView(key);
        }}
      />
      <div className="panel table-panel">
        <div className="panel-top">
          <strong>
            {view === 'pending' ? '待审核申请' : view === 'mine' ? '我发起的申请' : '审核历史'}
          </strong>
          {!loading && <span>共 {total} 条</span>}
        </div>
        {error && <Feedback tone="error">{error}</Feedback>}
        {loading ? (
          <Loading />
        ) : (
          !error && (
            <>
              <ul style={{ listStyle: 'none', padding: 0 }}>
                {(view === 'pending' ? pendingPage.rows : items).map((r) => (
                  <li
                    className="message-item"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 14,
                      borderBottom: '1px solid #EAECEF',
                    }}
                    key={r.id}
                  >
                    <div>
                      <strong className="message-item-title">
                        {r.requestType === 'SOURCE_CHANGE'
                          ? '来源修改：' +
                            (r.proposedSource?.['项目名称'] ||
                              r.proposedSource?.['合同编号'] ||
                              '计收条目')
                          : r.proposed.reportedProjectName}
                      </strong>
                      <div style={{ display: 'flex', gap: 12, color: '#5A606D' }}>
                        <span className={`message-state message-state-${r.status.toLowerCase()}`}>
                          {statusLabels[r.status]}
                        </span>
                        <span>发起人：{r.initiatorName}</span>
                        <time dateTime={r.createdAt}>{dateTime(r.createdAt)}</time>
                      </div>
                    </div>
                    <div className="message-item-actions">
                      <strong className="message-amount">
                        {r.requestType === 'SOURCE_CHANGE' ? (
                          '来源信息修改'
                        ) : (
                          <>
                            {money(r.proposed.amount)} <small>元</small>
                          </>
                        )}
                      </strong>
                      <Link
                        className="secondary-button compact-button"
                        to={`/revenue/${r.entryId}`}
                      >
                        {view === 'pending' ? '查看并处理' : '查看申请'}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              {!items.length && <Empty description="暂无计收审批记录" />}
              {view === 'pending' ? (
                pendingPage.pagination
              ) : (
                <LedgerPagination
                  label="计收申请"
                  page={page}
                  pageSize={ledger.pageSize}
                  onSizeChange={ledger.setPageSize}
                  totalElements={total}
                  onPageChange={setPage}
                />
              )}
            </>
          )
        )}
      </div>
    </section>
  );
}
export function RevenueNotices({ refreshRevision = 0 }: { refreshRevision?: number }) {
  const [items, setItems] = useState<Notice[]>([]),
    [error, setError] = useState('');
  const [loading, setLoading] = useState(true),
    [reading, setReading] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    revenueApi
      .notices()
      .then((items) => {
        if (active) setItems(items);
      })
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshRevision]);
  const ledger = useManagementLedger('', {});
  const notices = localLedgerPage('计收通知', items, ledger);
  async function read(id: string) {
    setReading(id);
    setError('');
    try {
      await revenueApi.read(id);
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
        ),
      );
      refreshNotificationCounts();
    } catch (e) {
      setError(message(e));
    } finally {
      setReading(null);
    }
  }
  return (
    <section className="panel table-panel message-section" aria-label="计收通知列表">
      <div className="panel-top message-section-heading">
        <h2 className="title-with-tip" aria-label="计收通知">
          计收通知
          <InfoTooltip
            content="计收认定、来源修改与审核结果，点击事项查看详情。"
            label="计收通知说明"
            align="left"
          />
        </h2>
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {loading ? (
        <Loading />
      ) : (
        <>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {notices.rows.map((n) => (
              <li
                className="message-item"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 14,
                  borderBottom: '1px solid #EAECEF',
                }}
                data-unread={!n.readAt}
                key={n.id}
              >
                <div>
                  <Link className="message-item-title" to={`/revenue/${n.entryId}`}>
                    {n.message}
                  </Link>
                  <div style={{ display: 'flex', gap: 12, color: '#5A606D' }}>
                    <span className={`message-state ${n.readAt ? '' : 'message-state-unread'}`}>
                      {n.readAt ? '已读' : '未读'}
                    </span>
                    <time dateTime={n.createdAt}>{dateTime(n.createdAt)}</time>
                    <span>计收管理</span>
                  </div>
                </div>
                <div className="message-item-actions">
                  {!n.readAt && (
                    <Button
                      htmlType="button"
                      disabled={reading !== null}
                      onClick={() => void read(n.id)}
                    >
                      {reading === n.id ? '正在标记…' : '标记已读'}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {notices.pagination}
          {!items.length && <Empty description="暂无计收通知" />}
        </>
      )}
    </section>
  );
}
