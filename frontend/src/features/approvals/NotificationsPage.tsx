import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { Alert, Badge, Empty, Form, Skeleton, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { dateTime } from '../../shared/ui/format';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import {
  NOTIFICATION_SOURCE_META,
  listUnifiedNotifications,
  markUnifiedNotificationRead,
  type NotificationReadFilter,
  type NotificationSourceType,
  type UnifiedNotificationItem,
} from './unifiedNotificationsApi';

interface NotificationFilterValues extends Record<string, unknown> {
  source?: NotificationSourceType | '';
  readStatus?: NotificationReadFilter;
}

export function NotificationsPage({
  accountId,
  reviewAccess = false,
}: {
  accountId: string;
  reviewAccess?: boolean;
}) {
  const navigate = useNavigate();
  const [form] = Form.useForm<NotificationFilterValues>();
  const ledger = useManagementLedger(accountId, {
    source: ['APPROVAL', 'INACTIVITY', 'REVENUE', ...(reviewAccess ? ['AGENT_REVIEW'] : [])],
    readStatus: ['UNREAD', 'READ'],
  });
  const source = (ledger.get('source', '') || '') as NotificationSourceType | '';
  const readStatus = (ledger.get('readStatus', '') || '') as NotificationReadFilter;
  const page = Number(ledger.get('page', '0'));
  const setPage = (value: number) => ledger.set('page', value);

  const [items, setItems] = useState<UnifiedNotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [readingId, setReadingId] = useState<string | null>(null);

  useEffect(() => {
    form.setFieldsValue({
      source: source || undefined,
      readStatus: readStatus || undefined,
    });
  }, [form, source, readStatus]);

  useEffect(() => {
    const abort = new AbortController();
    setBusy(true);
    listUnifiedNotifications({ source, readStatus, page, size: ledger.pageSize }, abort.signal)
      .then((result) => {
        if (abort.signal.aborted) return;
        setItems(result.items);
        setTotal(result.totalElements);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted) {
          setError(cause instanceof Error ? cause.message : '消息加载失败，请重试');
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setBusy(false);
      });
    return () => abort.abort();
  }, [source, readStatus, page, ledger.pageSize, revision]);

  async function handleRead(item: UnifiedNotificationItem, openDetail = false) {
    setError('');
    setReadingId(item.id);
    try {
      if (!item.readAt) {
        await markUnifiedNotificationRead(item);
      }
      if (openDetail) {
        void navigate(item.targetRoute);
        return;
      }
      if (readStatus === 'UNREAD' && items.length === 1 && page > 0) {
        setPage(page - 1);
      }
      setRevision((value) => value + 1);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '标记已读失败，请重试');
    } finally {
      setReadingId(null);
    }
  }

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'source',
        label: '来源标签',
        type: 'select',
        placeholder: '全部来源',
        'data-testid': 'notifications-filter-source',
        options: [
          { value: 'APPROVAL', label: '审批通知' },
          { value: 'INACTIVITY', label: '项目督办' },
          { value: 'REVENUE', label: '计收通知' },
          ...(reviewAccess ? [{ value: 'AGENT_REVIEW', label: '智能体评审' }] : []),
        ],
      },
      {
        name: 'readStatus',
        label: '已读状态',
        type: 'select',
        placeholder: '全部状态',
        'data-testid': 'notifications-filter-status',
        options: [
          { value: 'UNREAD', label: '仅看未读' },
          { value: 'READ', label: '仅看已读' },
        ],
      },
    ],
    [reviewAccess],
  );

  function applyFilters(values: NotificationFilterValues) {
    const next = new URLSearchParams(ledger.params);
    if (values.source) next.set('source', values.source);
    else next.delete('source');
    if (values.readStatus) next.set('readStatus', values.readStatus);
    else next.delete('readStatus');
    next.delete('page');
    ledger.change(next);
  }

  function resetFilters() {
    const next = new URLSearchParams(ledger.params);
    next.delete('source');
    next.delete('readStatus');
    next.delete('page');
    ledger.change(next);
  }

  const columns: ColumnsType<UnifiedNotificationItem> = [
    {
      title: '状态',
      dataIndex: 'readAt',
      width: 90,
      render: (readAt: string | null) =>
        readAt ? (
          <Badge status="default" text={<Typography.Text type="secondary">已读</Typography.Text>} />
        ) : (
          <Badge status="error" text={<Typography.Text strong>未读</Typography.Text>} />
        ),
    },
    {
      title: '来源标签',
      dataIndex: 'sourceType',
      width: 120,
      render: (type: NotificationSourceType) => {
        const meta = NOTIFICATION_SOURCE_META[type] ?? { label: type, color: 'default' };
        return (
          <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
            {meta.label}
          </Tag>
        );
      },
    },
    {
      title: '消息标题与摘要',
      dataIndex: 'title',
      minWidth: 360,
      render: (_: string, item: UnifiedNotificationItem) => (
        <div style={{ minWidth: 0 }}>
          <Link
            data-testid={`notification-title-${item.id}`}
            to={item.targetRoute}
            style={{ fontWeight: item.readAt ? 400 : 600 }}
            onClick={(event) => {
              if (
                item.readAt ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0
              ) {
                return;
              }
              event.preventDefault();
              if (!readingId) void handleRead(item, true);
            }}
          >
            {item.title}
          </Link>
          {item.summary && (
            <Typography.Paragraph
              type="secondary"
              ellipsis={{ rows: 1, tooltip: item.summary }}
              style={{ margin: '2px 0 0', fontSize: 12 }}
            >
              {item.summary}
            </Typography.Paragraph>
          )}
        </div>
      ),
    },
    {
      title: '通知时间',
      dataIndex: 'createdAt',
      width: 170,
      render: (value: string) => (
        <time dateTime={value} className="tabular-nums">
          {dateTime(value)}
        </time>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      fixed: 'right',
      render: (_, item) => (
        <TableActionCell
          items={[
            {
              key: 'open',
              disabled: readingId !== null,
              label: '查看详情',
              'data-testid': `notification-open-${item.id}`,
              onClick: () => void handleRead(item, true),
            },
            {
              key: 'read',
              label: readingId === item.id ? '标记中…' : '标记已读',
              hidden: Boolean(item.readAt),
              disabled: readingId !== null,
              'data-testid': `notification-read-${item.id}`,
              onClick: () => void handleRead(item, false),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <LedgerPageShell
      title="消息通知"
      subtitle="统一按时间倒序聚合审批通知、项目督办、计收通知与智能体评审动态"
      compact
      testIdPrefix="notifications"
      data-testid="notifications-page"
      className="settings-ledger management-ledger message-center"
      headerExtra={
        <Space size={8}>
          <InfoTooltip
            content="点击消息标题或「查看详情」将自动标记已读并跳转至对应业务单据；标记已读不代表审批已完成。"
            label="消息通知说明"
            align="right"
          />
          {ledger.tools()}
        </Space>
      }
      filters={
        <FilterForm<NotificationFilterValues>
          form={form}
          testIdPrefix="notifications"
          items={filterItems}
          loading={busy}
          onSearch={applyFilters}
          onReset={resetFilters}
          aria-label="消息筛选条件"
        />
      }
      feedback={
        error ? (
          <Alert type="error" showIcon title={error} data-testid="notifications-error-alert" />
        ) : undefined
      }
      toolbar={
        <>
          <Typography.Text strong>消息列表</Typography.Text>
          <Typography.Text type="secondary" className="tabular-nums">
            共 {total} 条
          </Typography.Text>
        </>
      }
      pagination={
        <LedgerPagination
          label="消息通知"
          page={page}
          pageSize={ledger.pageSize}
          onSizeChange={ledger.setPageSize}
          totalElements={total}
          onPageChange={setPage}
        />
      }
    >
      {busy ? (
        <div style={{ padding: 16 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      ) : (
        <ManagementTable<UnifiedNotificationItem>
          scope="NotificationsPage"
          size="small"
          rowKey="id"
          columns={columns}
          dataSource={items}
          pagination={false}
          scroll={{ x: 960 }}
          locale={{ emptyText: <Empty description="暂无匹配的消息通知" /> }}
        />
      )}
    </LedgerPageShell>
  );
}
