import { App, Button, Table, type TableColumnsType } from 'antd';
import { useMemo, useState } from 'react';
import type { Dayjs } from 'dayjs';
import { ApiError } from '../../shared/api/http';
import { usePagedList } from '../../shared/api/usePagedList';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { FilterForm } from '../../shared/ui/FilterForm';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { TableToolbar } from '../../shared/ui/TableToolbar';
import { InlineAsyncSelect } from '../../shared/ui/InlineAsyncSelect';
import { AppModal } from '../../shared/ui/AppModal';
import { confirmDanger } from '../../shared/ui/feedbackService';
import * as api from './api';
import type { AdminFeedback } from './types';
import { categories, errorText, statuses, time } from './rules';
import { Gallery } from './Gallery';
import { FeedbackDetail } from './FeedbackDetail';

export function FeedbackPage() {
  const { message } = App.useApp();
  const { rows, loading, refresh, search, pagination } = usePagedList(api.list);
  const [current, setCurrent] = useState<AdminFeedback>();
  const [target, setTarget] = useState<AdminFeedback>();
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [opening, setOpening] = useState('');
  async function open(row: AdminFeedback) {
    setOpening(row.id);
    try {
      setCurrent(await api.detail(row.id));
    } catch (e) {
      message.error(errorText(e));
      refresh();
    } finally {
      setOpening('');
    }
  }
  async function remove() {
    if (!target || deleting) return;
    setDeleting(true);
    try {
      await api.destroy(target);
      message.success('意见已删除');
    } catch (e) {
      message.error(errorText(e));
    } finally {
      setDeleting(false);
      setTarget(undefined);
      refresh();
    }
  }
  const columns = useMemo<TableColumnsType<AdminFeedback>>(
    () => [
      { title: '提交时间', dataIndex: 'submittedAt', width: 170, render: time },
      {
        title: '提交人',
        key: 'user',
        width: 225,
        render: (_, r) => (
          <>
            {r.displayName}（{r.loginName}）<br />
            {r.roleLabels.join('、')} · {r.organizationScopeLabel}
          </>
        ),
      },
      { title: '类型', key: 'category', width: 100, render: (_, r) => categories[r.category] },
      { title: '来源页面', dataIndex: 'pagePath', width: 160, ellipsis: true },
      { title: '意见摘要', dataIndex: 'content', ellipsis: true, width: 220 },
      {
        title: '图片数',
        key: 'images',
        width: 80,
        render: (_, r) => <Gallery management countOnly row={r} />,
      },
      {
        title: '处理状态',
        key: 'status',
        width: 145,
        render: (_, row) => (
          <InlineAsyncSelect
            data-testid="feedback-inline-status"
            aria-label="处理状态"
            options={statuses}
            disabled={saving.has(row.id)}
            value={row.status}
            onSave={async (next) => {
              setSaving((prev) => new Set(prev).add(row.id));
              try {
                await api.handle(row, next);
                refresh();
              } catch (e) {
                if (e instanceof ApiError && [409, 404].includes(e.status)) refresh();
                throw e;
              } finally {
                setSaving((prev) => {
                  const next = new Set(prev);
                  next.delete(row.id);
                  return next;
                });
              }
            }}
          />
        ),
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 116,
        render: (_, row) => (
          <TableActionCell
            items={[
              {
                key: 'detail',
                label: '详情',
                'data-testid': 'feedback-detail-open',
                loading: opening === row.id,
                disabled: !!opening || saving.has(row.id),
                onClick: () => void open(row),
              },
              {
                key: 'delete',
                label: '删除',
                'data-testid': 'feedback-delete-open',
                danger: true,
                disabled: !!opening || saving.has(row.id),
                onClick: () => setTarget(row),
              },
            ]}
          />
        ),
      },
    ],
    [opening, refresh, saving],
  );
  return (
    <LedgerPageShell
      testIdPrefix="feedback-admin"
      title="意见收集"
      filters={
        <FilterForm<{
          keyword?: string;
          status?: string;
          category?: string;
          dates?: [Dayjs, Dayjs];
        }>
          defaultVisibleCount={4}
          testIdPrefix="feedback"
          loading={loading}
          items={[
            { name: 'keyword', type: 'input', label: '关键词', placeholder: '描述、姓名或登录名' },
            {
              name: 'status',
              type: 'select',
              label: '处理状态',
              placeholder: '全部',
              options: [{ value: 'PENDING', label: '待处理' }, ...statuses],
            },
            {
              name: 'category',
              type: 'select',
              label: '意见类型',
              placeholder: '全部',
              options: Object.entries(categories).map(([value, label]) => ({ value, label })),
            },
            { name: 'dates', type: 'dateRange', label: '提交时间' },
          ]}
          onSearch={({ dates, ...fields }) =>
            search({
              ...fields,
              from: dates?.[0].format('YYYY-MM-DD'),
              to: dates?.[1].format('YYYY-MM-DD'),
            })
          }
          onReset={() => search({})}
        />
      }
      toolbar={
        <TableToolbar>
          <Button data-testid="feedback-admin-refresh" onClick={refresh} disabled={loading}>
            刷新列表
          </Button>
        </TableToolbar>
      }
      pagination={<LedgerPagination label="意见收集" {...pagination} />}
      overlays={
        <>
          {current && (
            <FeedbackDetail
              initial={current}
              close={() => setCurrent(undefined)}
              refresh={refresh}
            />
          )}
          <AppModal
            {...confirmDanger('确认删除这条意见及截图？')}
            actionTestIds={{ submit: 'feedback-delete-confirm', cancel: 'feedback-delete-cancel' }}
            open={!!target}
            submitting={deleting}
            onOk={remove}
            onCancel={() => {
              if (!deleting) setTarget(undefined);
            }}
          >
            删除后提交人将无法查看这条意见。
          </AppModal>
        </>
      }
    >
      <Table
        data-testid="feedback-admin-table"
        size="small"
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={false}
        scroll={{ x: 'max-content' }}
        tableLayout="fixed"
      />
    </LedgerPageShell>
  );
}
