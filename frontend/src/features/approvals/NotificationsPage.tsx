import { Skeleton } from 'antd';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button, Checkbox, Empty } from 'antd';
import { AgentReviewNotices } from '../../shared/capabilities/AgentReviewSignals';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { ProjectInactivityNotices } from '../../shared/projects/ProjectInactivityNotices';
import { projectsApi } from '../../shared/projects/api';
import { RevenueNotices } from '../../shared/revenue/RevenueSignals';
import type { ApprovalNotification } from '../../shared/types';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { MessageCenterTabs } from '../../shared/ui/MessageCenterTabs';
import { dateTime } from '../../shared/ui/format';

const labels: Record<string, string> = {
  SUBMITTED: '有新的审批申请',
  APPROVED: '申请已通过',
  REJECTED: '申请被驳回',
  REASSIGNED: '审批待办已交接给您',
  WITHDRAWN: '申请已撤销',
  OVERDUE: '审批已逾期',
  CONFLICT: '申请发生冲突',
};

export function NotificationsPage({
  accountId,
  reviewAccess = false,
}: {
  accountId: string;
  reviewAccess?: boolean;
}) {
  const navigate = useNavigate();
  const ledger = useManagementLedger(accountId, {
    category: ['approval', 'inactivity', 'revenue', ...(reviewAccess ? ['agent-review'] : [])],
    unreadOnly: ['true', 'false'],
    history: ['true', 'false'],
  });
  const params = ledger.params;
  const setParams = ledger.change;
  const category = ['inactivity', 'revenue', ...(reviewAccess ? ['agent-review'] : [])].includes(
    params.get('category') ?? '',
  )
    ? params.get('category')!
    : 'approval';
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<ApprovalNotification[]>([]);
  const page = Number(ledger.get('page', '0'));
  const setPage = (value: number) => ledger.set('page', value);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const unreadOnly = ledger.get('unreadOnly', 'true') === 'true';
  const setUnreadOnly = (value: boolean) => ledger.set('unreadOnly', value);
  const [revision, setRevision] = useState(0);
  const [reading, setReading] = useState<string | null>(null);
  useEffect(() => {
    if (category !== 'approval') return;
    let active = true;
    setBusy(true);
    projectsApi
      .notifications(page, unreadOnly, ledger.pageSize)
      .then((result) => {
        if (active) {
          setItems(result.items);
          setTotal(result.totalElements);
          setError('');
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '通知加载失败');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [page, ledger.pageSize, unreadOnly, revision, category]);
  async function read(item: ApprovalNotification, open = false) {
    setError('');
    setReading(item.id);
    try {
      await projectsApi.markNotificationRead(item.id);
      refreshNotificationCounts();
      if (open) {
        void navigate(`/approvals/${item.requestId}`);
        return;
      }
      if (unreadOnly && items.length === 1 && page > 0) setPage(page - 1);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '标记已读失败');
    } finally {
      setReading(null);
    }
  }
  return (
    <LedgerPageShell
      title="消息通知"
      compact
      className="settings-ledger management-ledger message-center"
    >
      {ledger.tools(() => setRevision((v) => v + 1), busy && category === 'approval')}
      <MessageCenterTabs
        label="消息分类"
        value={category}
        onChange={(value) => {
          const next = new URLSearchParams(params);
          next.set('category', value);
          next.delete('page');
          setParams(next);
        }}
        options={[
          ...(reviewAccess
            ? [{ value: 'agent-review', label: '智能体评审', description: '评审申请与结果动态' }]
            : []),
          { value: 'approval', label: '审批通知', description: '申请结果与逾期提醒' },
          { value: 'inactivity', label: '项目督办', description: '超时跟进与处理记录' },
          { value: 'revenue', label: '计收通知', description: '计收认定审核动态' },
        ]}
      />
      {category === 'agent-review' ? (
        <AgentReviewNotices refreshRevision={revision} />
      ) : category === 'revenue' ? (
        <RevenueNotices refreshRevision={revision} />
      ) : category === 'inactivity' ? (
        <ProjectInactivityNotices refreshRevision={revision} />
      ) : (
        <section className="panel table-panel message-section" aria-label="审批通知列表">
          <div className="panel-top message-section-heading">
            <h2 className="title-with-tip">
              审批通知
              <InfoTooltip
                content="标记已读不代表审批已完成，请进入申请处理。"
                label="审批通知说明"
                align="left"
              />
            </h2>
            <Checkbox
              className="checkbox-label"
              checked={unreadOnly}
              disabled={reading !== null}
              onChange={(event) => {
                setUnreadOnly(event.target.checked);
                setPage(0);
              }}
            >
              仅看未读审批通知
            </Checkbox>
          </div>
          {error && <Feedback tone="error">{error}</Feedback>}
          {busy ? (
            <Skeleton active paragraph={{ rows: 8 }} />
          ) : (
            <>
              <ul style={{ listStyle: 'none', padding: 0 }}>
                {items.map((item) => (
                  <li
                    className="message-item"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 14,
                      borderBottom: '1px solid #EAECEF',
                    }}
                    key={item.id}
                    data-unread={!item.readAt}
                  >
                    <div>
                      <Link
                        className="message-item-title"
                        to={`/approvals/${item.requestId}`}
                        onClick={(event) => {
                          if (
                            item.readAt ||
                            event.metaKey ||
                            event.ctrlKey ||
                            event.shiftKey ||
                            event.altKey ||
                            event.button !== 0
                          )
                            return;
                          event.preventDefault();
                          if (!reading) void read(item, true);
                        }}
                      >
                        {labels[item.kind] ?? item.kind}
                      </Link>
                      <div style={{ display: 'flex', gap: 12, color: '#5A606D' }}>
                        <span
                          className={`message-state ${item.readAt ? '' : 'message-state-unread'}`}
                        >
                          {item.readAt ? '已读' : '未读'}
                        </span>
                        <time dateTime={item.createdAt}>{dateTime(item.createdAt)}</time>
                        <span>项目审批</span>
                      </div>
                    </div>
                    <div className="message-item-actions">
                      {!item.readAt && (
                        <Button
                          htmlType="button"
                          disabled={reading !== null}
                          onClick={() => void read(item)}
                        >
                          {reading === item.id ? '正在标记…' : '标记已读'}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {!items.length && <Empty description="暂无通知" />}
              <LedgerPagination
                label="审批通知"
                page={page}
                pageSize={ledger.pageSize}
                onSizeChange={ledger.setPageSize}
                totalElements={total}
                onPageChange={setPage}
              />
            </>
          )}
        </section>
      )}
    </LedgerPageShell>
  );
}
