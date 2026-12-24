import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { useRef } from 'react';
import { Alert, App, Button, Descriptions, Input, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useState } from 'react';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { StatusTag } from '../../shared/ui/OverlayShell';
import { StatusTabs } from '../../shared/ui/StatusTabs';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import {
  formalApprovals,
  type Group6ApprovalItem,
  type Group6Status,
} from './formalProjectApprovalsApi';
import { FormalMergeApprovalPreview } from './FormalMergeApprovalPreview';

export function FormalProjectApprovalsPanel({ refreshRevision }: { refreshRevision: number }) {
  const { message } = App.useApp();
  const { hasPermission } = usePermissions();
  const review = hasPermission('approval.formal_project:approve');
  const submit = hasPermission('approval.formal_project:initiate');
  const generation = useRef(0);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [view, setView] = useState<'inbox' | 'submitted' | 'records'>(
    review ? 'inbox' : 'submitted',
  );
  const [rows, setRows] = useState<Group6ApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Group6ApprovalItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState('');

  const loadData = useCallback(async () => {
    const seq = ++generation.current;
    setLoading(true);
    try {
      const result = await formalApprovals.list(view, page);
      if (seq === generation.current) {
        setRows(result.items);
        setTotal(result.totalElements);
      }
    } catch (e) {
      if (seq === generation.current) {
        setRows([]);
        setTotal(0);
        message.error((e as Error).message);
      }
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [view, page, message]);

  useEffect(() => {
    void loadData();
    return () => {
      generation.current++;
    };
  }, [loadData, refreshRevision]);

  const handleDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!active?.canDecide || busy) return;
    setBusy(true);
    try {
      await formalApprovals.decide(active, decision, comment.trim());
    } catch (e) {
      message.error((e as Error).message);
      return;
    } finally {
      setBusy(false);
    }
    refreshNotificationCounts();
    message.success(
      decision === 'APPROVED' ? `审批通过：${active.title}` : `已驳回：${active.title}`,
    );
    setActive(null);
    setComment('');
    await loadData();
  };

  const columns: ColumnsType<Group6ApprovalItem> = [
    {
      title: '申请类型',
      dataIndex: 'type',
      width: 145,
      render: (t: string, r: Group6ApprovalItem) => (
        <Tag
          color={r.isBatch ? 'red' : t === '项目合并' ? 'purple' : 'blue'}
          style={{ marginInlineEnd: 0 }}
        >
          {t}
        </Tag>
      ),
    },
    {
      title: '申请标题',
      dataIndex: 'title',
      render: (title: string, r) =>
        r.type === '项目合并' ? (
          <span data-testid="formal-merge-approval-summary" title={r.summary}>
            {title} · {r.summary}
          </span>
        ) : (
          title
        ),
      width: 280,
      ellipsis: true,
    },
    { title: '编号 / 批次号', dataIndex: 'refLabel', width: 170 },
    { title: '归属省分', dataIndex: 'province', width: 85 },
    { title: '申请人', dataIndex: 'applicant', width: 135 },
    { title: '提交时间', dataIndex: 'submittedAt', width: 140 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 86,
      render: (s: Group6Status) => (
        <StatusTag tone={s === 'APPROVED' ? 'success' : s === 'REJECTED' ? 'error' : 'warning'}>
          {s === 'APPROVED' ? '已通过' : s === 'REJECTED' ? '已驳回' : '待审批'}
        </StatusTag>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: Group6ApprovalItem) => (
        <TableActionCell
          items={[
            {
              key: 'open',
              'data-testid': 'formal-approval-detail-btn',
              disabled: busy,
              label: r.status === 'PENDING' ? '审批详情' : '查看',
              onClick: () => {
                const seq = generation.current;
                setBusy(true);
                setComment('');
                void formalApprovals
                  .detail(r.id)
                  .then((item) => {
                    if (seq === generation.current) setActive(item);
                  })
                  .catch((e: Error) => message.error(e.message))
                  .finally(() => setBusy(false));
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <section className="message-section" aria-label="正式项目审批列表">
      <div className="message-section-heading">
        <h2 className="title-with-tip">
          正式项目审批（第 6 组）
          <InfoTooltip
            content="非免审角色的单条新增/编辑/项目合并逐条提交；批量导入与批量软删整批合并为 1 张批次单。同一正式项目同时仅允许 1 笔待审申请。"
            label="正式项目审批说明"
            align="left"
          />
        </h2>
      </div>

      <StatusTabs
        label="正式项目审批视图"
        activeKey={view}
        items={[
          { key: 'inbox', label: '待我审批' },
          { key: 'submitted', label: '我发起的申请' },
          { key: 'records', label: '可见审批记录' },
        ].filter((item) => (item.key === 'submitted' ? submit : review))}
        onChange={(v) => {
          setPage(0);
          setView(v as 'inbox' | 'submitted' | 'records');
        }}
      />

      <Table<Group6ApprovalItem>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        pagination={{
          current: page + 1,
          total,
          pageSize: 20,
          showSizeChanger: false,
          hideOnSinglePage: true,
          onChange: (n) => setPage(n - 1),
        }}
        scroll={{ x: 1080 }}
      />

      <DetailDrawer
        open={Boolean(active)}
        size={active?.mergePreview ? 880 : 720}
        title={active ? `第 6 组审批详情 · ${active.type}` : '审批详情'}
        onClose={() => !busy && setActive(null)}
        footer={
          <Space>
            <Button disabled={busy} onClick={() => setActive(null)}>
              关闭
            </Button>
            {active?.canDecide && (
              <>
                <Button
                  disabled={busy}
                  data-testid="formal-approval-reject-btn"
                  danger
                  onClick={() => void handleDecision('REJECTED')}
                >
                  驳回
                </Button>
                <Button
                  disabled={busy}
                  data-testid="formal-approval-approve-btn"
                  type="primary"
                  onClick={() => void handleDecision('APPROVED')}
                >
                  审批通过
                </Button>
              </>
            )}
          </Space>
        }
      >
        {active && (
          <Space orientation="vertical" size={14} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="审批单号">{active.id}</Descriptions.Item>
              <Descriptions.Item label="申请类型">
                <Tag color={active.isBatch ? 'red' : 'blue'}>{active.type}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="申请人">{active.applicant}</Descriptions.Item>
              <Descriptions.Item label="提交时间">{active.submittedAt}</Descriptions.Item>
            </Descriptions>
            <Alert type="info" showIcon title={active.summary} />

            {active.mergePreview ? (
              <FormalMergeApprovalPreview preview={active.mergePreview} />
            ) : active.isBatch && active.batchItems ? (
              <Table
                rowKey="ref"
                size="small"
                pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
                data-testid="formal-approval-batch-items"
                dataSource={active.batchItems}
                columns={[
                  { title: '编号', dataIndex: 'ref', width: 150 },
                  { title: '项目名称', dataIndex: 'name', ellipsis: true },
                  {
                    title: '批次动作',
                    dataIndex: 'action',
                    width: 120,
                    render: (v: string) => <Tag color="blue">{v}</Tag>,
                  },
                  {
                    title: '签约总额（万）',
                    dataIndex: 'amount',
                    width: 140,
                    align: 'right',
                    render: (amount: number) => amount.toFixed(2),
                  },
                ]}
              />
            ) : (
              <Table
                rowKey="field"
                size="small"
                pagination={false}
                dataSource={active.detailRows ?? []}
                columns={[
                  { title: '字段', dataIndex: 'field', width: 170 },
                  { title: '变更前', dataIndex: 'before' },
                  {
                    title: '变更后',
                    dataIndex: 'after',
                    render: (v: string) => <strong>{v}</strong>,
                  },
                ]}
              />
            )}

            {active.canDecide && (
              <div>
                <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                  审批意见
                </Typography.Text>
                <Input.TextArea
                  data-testid="formal-approval-opinion-input"
                  maxLength={2000}
                  disabled={busy}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="请输入审批通过或驳回说明（选填）"
                />
              </div>
            )}
          </Space>
        )}
      </DetailDrawer>
    </section>
  );
}
