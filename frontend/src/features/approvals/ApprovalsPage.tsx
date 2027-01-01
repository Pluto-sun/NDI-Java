import { useLedgerRevision } from '../../shared/ui/ledgerRefresh';
import { mayWithdraw } from './approvalLabels';
import { WithdrawApprovalDialog } from './WithdrawApprovalDialog';
import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Empty,
  Form,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ApprovalDecisionDialog } from '../../shared/approval/ApprovalDecisionDialog';
import { projectStageLabel } from '../../shared/projects/stageMeta';
import type { ReferenceData } from '../../shared/types';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { StatusTag } from '../../shared/ui/OverlayShell';
import { StatusTabs } from '../../shared/ui/StatusTabs';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { dateTime } from '../../shared/ui/format';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { FormalMergeApprovalPreview } from './FormalMergeApprovalPreview';
import {
  APPROVAL_SOURCE_META,
  UNIFIED_STATUS_META,
  decideUnifiedApproval,
  listUnifiedApprovals,
  type ApprovalSourceType,
  type UnifiedApprovalItem,
  type UnifiedApprovalStatus,
  type UnifiedApprovalView,
} from './unifiedApprovalsApi';

interface ApprovalFilterValues extends Record<string, unknown> {
  sourceType?: ApprovalSourceType | '';
  status?: UnifiedApprovalStatus | '';
  keyword?: string;
}

export function ApprovalsPage({
  accountId,
  reference,
  reviewAccess = false,
}: {
  accountId: string;
  reference: ReferenceData;
  reviewAccess?: boolean;
}) {
  const { search } = useLocation();
  const { message } = App.useApp();
  const [form] = Form.useForm<ApprovalFilterValues>();
  const ledger = useManagementLedger(accountId, {
    keyword: 'text',
    view: ['inbox', 'submitted', 'processed'],
    sourceType: [
      'PROJECT_STAGE',
      'PROJECT_CITY_CHANGE',
      'PROJECT_PROVINCE_CHANGE',
      'REVENUE_RECOGNITION',
      'FORMAL_PROJECT',
      ...(reviewAccess ? ['AGENT_REVIEW'] : []),
    ],
    status: ['APPROVED', 'REJECTED', 'WITHDRAWN', 'CONFLICT'],
  });

  const view = (ledger.get('view', 'inbox') || 'inbox') as UnifiedApprovalView;
  const sourceType = (ledger.get('sourceType', '') || '') as ApprovalSourceType | '';
  const status = (ledger.get('status', '') || '') as UnifiedApprovalStatus | '';
  const keyword = ledger.get('keyword', '');
  const page = Number(ledger.get('page', '0'));
  const setPage = (value: number) => ledger.set('page', value);

  const [items, setItems] = useState<UnifiedApprovalItem[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const ledgerRevision = useLedgerRevision();
  const [revision, setRevision] = useState(0);

  const [detailItem, setDetailItem] = useState<UnifiedApprovalItem | null>(null);
  const [withdrawItem, setWithdrawItem] = useState<UnifiedApprovalItem | null>(null);
  const [decisionModal, setDecisionModal] = useState<{
    item: UnifiedApprovalItem;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [opinion, setOpinion] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  useEffect(() => {
    form.setFieldsValue({
      sourceType: sourceType || undefined,
      status: view === 'processed' ? status || undefined : undefined,
      keyword: keyword || undefined,
    });
  }, [form, sourceType, status, keyword, view]);

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    listUnifiedApprovals(
      {
        view,
        sourceType,
        status: view === 'processed' ? status : '',
        keyword,
        page,
        size: ledger.pageSize,
      },
      abort.signal,
    )
      .then((result) => {
        if (abort.signal.aborted) return;
        setItems(result.items);
        setDetailItem(
          (current) =>
            current &&
            (result.items.find(
              (row) => row.id === current.id && row.sourceType === current.sourceType,
            ) ??
              null),
        );
        setTotalElements(result.totalElements);
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted) {
          setItems([]);
          setTotalElements(0);
          setDetailItem(null);
          setError(cause instanceof Error ? cause.message : '审批列表加载失败，请重试');
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [view, sourceType, status, keyword, page, ledger.pageSize, revision, ledgerRevision]);

  function handleViewChange(nextView: string) {
    const next = new URLSearchParams(ledger.params);
    next.set('view', nextView);
    if (nextView !== 'processed') next.delete('status');
    next.delete('page');
    ledger.change(next);
  }

  function applyFilters(values: ApprovalFilterValues) {
    const next = new URLSearchParams(ledger.params);
    if (values.sourceType) next.set('sourceType', values.sourceType);
    else next.delete('sourceType');
    if (view === 'processed' && values.status) next.set('status', values.status);
    else next.delete('status');
    const kw = typeof values.keyword === 'string' ? values.keyword.trim() : '';
    if (kw) next.set('keyword', kw);
    else next.delete('keyword');
    next.delete('page');
    ledger.change(next);
  }

  function resetFilters() {
    const next = new URLSearchParams(ledger.params);
    next.delete('sourceType');
    next.delete('status');
    next.delete('keyword');
    next.delete('page');
    ledger.change(next);
  }

  function openDecision(item: UnifiedApprovalItem, decision: 'APPROVED' | 'REJECTED') {
    setOpinion('');
    setDecisionError('');
    setDecisionModal({ item, decision });
  }

  async function handleConfirmDecision() {
    if (!decisionModal || deciding) return;
    if (decisionModal.decision === 'REJECTED' && !opinion.trim()) {
      setDecisionError('请填写审核意见');
      return;
    }
    setDeciding(true);
    setDecisionError('');
    try {
      await decideUnifiedApproval(decisionModal.item, decisionModal.decision, opinion.trim());
      message.success(
        decisionModal.decision === 'APPROVED'
          ? `已审批通过：${decisionModal.item.title}`
          : `已驳回申请：${decisionModal.item.title}`,
      );
      setDecisionModal(null);
      setDetailItem(null);
      setOpinion('');
      if (items.length === 1 && page > 0) setPage(page - 1);
      setRevision((v) => v + 1);
    } catch (cause: unknown) {
      setDecisionError(cause instanceof Error ? cause.message : '审批操作失败，请重试');
    } finally {
      setDeciding(false);
    }
  }

  const filterItems = useMemo<FilterFieldItem[]>(() => {
    const list: FilterFieldItem[] = [
      {
        name: 'sourceType',
        label: '来源标签',
        type: 'select',
        placeholder: '全部来源',
        'data-testid': 'approvals-filter-source',
        options: [
          { value: 'PROJECT_STAGE', label: '商机阶段推进（含转正式项目）' },
          { value: 'PROJECT_CITY_CHANGE', label: '商机地市级重大变更' },
          { value: 'PROJECT_PROVINCE_CHANGE', label: '商机省分级重大变更' },
          { value: 'REVENUE_RECOGNITION', label: '计收认定（含来源变更）' },
          ...(reviewAccess ? [{ value: 'AGENT_REVIEW', label: '智能体评审' }] : []),
          { value: 'FORMAL_PROJECT', label: '正式项目审批（单条/批次/合并）' },
        ],
      },
      {
        name: 'keyword',
        label: '关键词',
        type: 'input',
        placeholder: '搜索事项标题、发起人或省分',
        'data-testid': 'approvals-filter-keyword',
      },
    ];
    if (view === 'processed') {
      list.splice(1, 0, {
        name: 'status',
        label: '审批状态',
        type: 'select',
        placeholder: '全部状态',
        'data-testid': 'approvals-filter-status',
        options: [
          { value: 'APPROVED', label: '已通过' },
          { value: 'REJECTED', label: '已驳回' },
          { value: 'WITHDRAWN', label: '已撤销' },
          { value: 'CONFLICT', label: '数据冲突' },
        ],
      });
    }
    return list;
  }, [reviewAccess, view]);

  const columns: ColumnsType<UnifiedApprovalItem> = [
    {
      title: '来源标签',
      dataIndex: 'sourceType',
      width: 170,
      fixed: 'left',
      render: (type: ApprovalSourceType, row) => {
        const meta = APPROVAL_SOURCE_META[type] ?? {
          label: type,
          shortLabel: type,
          color: 'default',
        };
        return (
          <Space size={4} wrap>
            <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
              {meta.shortLabel}
            </Tag>
            {row.subTypeLabel && row.subTypeLabel !== meta.shortLabel && (
              <Tag style={{ marginInlineEnd: 0 }}>{row.subTypeLabel}</Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: '申请事项',
      dataIndex: 'title',
      minWidth: 300,
      render: (text: string, row) => (
        <div style={{ minWidth: 0 }}>
          <Button
            data-testid={`approval-title-${row.id}`}
            type="link"
            size="small"
            style={{
              padding: 0,
              height: 'auto',
              whiteSpace: 'normal',
              textAlign: 'left',
              fontWeight: 500,
            }}
            onClick={() => setDetailItem(row)}
          >
            {text}
          </Button>
          {row.summary && (
            <Typography.Paragraph
              type="secondary"
              ellipsis={{ rows: 1, tooltip: row.summary }}
              style={{ margin: '2px 0 0', fontSize: 12 }}
            >
              {row.summary}
            </Typography.Paragraph>
          )}
        </div>
      ),
    },
    {
      title: '归属省分',
      dataIndex: 'provinceName',
      width: 96,
      render: (val: string) => val || '—',
    },
    {
      title: '发起人',
      dataIndex: 'applicantName',
      width: 96,
    },
    {
      title: '审批人 / 规则',
      dataIndex: 'assigneeSummary',
      width: 175,
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 96,
      render: (st: UnifiedApprovalStatus) => {
        const meta = UNIFIED_STATUS_META[st] ?? { label: st, tone: 'default' as const };
        return <StatusTag tone={meta.tone}>{meta.label}</StatusTag>;
      },
    },
    {
      title: '提交时间',
      dataIndex: 'submittedAt',
      width: 162,
      render: (val: string) => (
        <time dateTime={val} className="tabular-nums">
          {dateTime(val)}
        </time>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 170,
      fixed: 'right',
      render: (_, row) => (
        <TableActionCell
          maxPrimary={2}
          items={[
            {
              key: 'detail',
              label: '查看详情',
              'data-testid': `approval-detail-${row.id}`,
              onClick: () => setDetailItem(row),
            },
            {
              key: 'withdraw',
              label: '撤回',
              danger: true,
              hidden: !mayWithdraw(view, row),
              'data-testid': `approval-withdraw-${row.id}`,
              onClick: () => setWithdrawItem(row),
            },
            {
              key: 'approve',
              label: '通过',
              hidden: !(row.canDecide && row.status === 'PENDING'),
              'data-testid': `approval-approve-${row.id}`,
              onClick: () => openDecision(row, 'APPROVED'),
            },
            {
              key: 'reject',
              label: '驳回',
              danger: true,
              hidden: !(row.canDecide && row.status === 'PENDING'),
              'data-testid': `approval-reject-${row.id}`,
              onClick: () => openDecision(row, 'REJECTED'),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <LedgerPageShell
      title="审批待办"
      subtitle="统一聚合全站 6 大类审批单据，按最新审批规则与组织范围时间倒序展示"
      compact
      testIdPrefix="approvals"
      data-testid="approvals-page"
      className="settings-ledger management-ledger message-center"
      headerExtra={
        <Space size={8}>
          <InfoTooltip
            content="「待我审批」仅展示当前命中审批资格的待办单；指定具体账号或签跨组织 Scope 生效，指定角色按组织 Scope 覆盖；在途单据延续提交时审批人。"
            label="审批中心说明"
            align="right"
          />
          {ledger.tools()}
        </Space>
      }
      filters={
        <FilterForm<ApprovalFilterValues>
          form={form}
          testIdPrefix="approvals"
          items={filterItems}
          loading={loading}
          onSearch={applyFilters}
          onReset={resetFilters}
          aria-label="审批筛选条件"
        />
      }
      feedback={
        error ? (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button
                data-testid="approvals-retry-btn"
                size="small"
                onClick={() => setRevision((v) => v + 1)}
              >
                重新加载
              </Button>
            }
            data-testid="approvals-error-alert"
          />
        ) : undefined
      }
      toolbar={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <StatusTabs
            label="审批视图"
            activeKey={view}
            items={[
              { key: 'inbox', label: '待我审批' },
              { key: 'submitted', label: '我发起的' },
              { key: 'processed', label: '已处理' },
            ]}
            onChange={handleViewChange}
          />
          <Typography.Text type="secondary" className="tabular-nums">
            共 {totalElements} 条
          </Typography.Text>
        </div>
      }
      pagination={
        <LedgerPagination
          label="审批单据"
          page={page}
          pageSize={ledger.pageSize}
          onSizeChange={ledger.setPageSize}
          totalElements={totalElements}
          onPageChange={setPage}
        />
      }
      overlays={
        <>
          <DetailDrawer
            open={Boolean(detailItem)}
            size={740}
            title={
              detailItem ? (
                <Space size={8} wrap>
                  <Tag
                    color={APPROVAL_SOURCE_META[detailItem.sourceType]?.color ?? 'default'}
                    style={{ marginInlineEnd: 0 }}
                  >
                    {APPROVAL_SOURCE_META[detailItem.sourceType]?.label ?? detailItem.sourceType}
                  </Tag>
                  <span>{detailItem.title}</span>
                </Space>
              ) : null
            }
            extra={
              detailItem?.detailRoute ? (
                <Link
                  data-testid="approval-full-detail-link"
                  to={
                    detailItem.sourceType.startsWith('PROJECT_')
                      ? detailItem.detailRoute + search
                      : detailItem.detailRoute
                  }
                >
                  打开完整单据页
                </Link>
              ) : null
            }
            onClose={() => setDetailItem(null)}
            data-testid="approval-detail-drawer"
            footer={
              detailItem && !loading && mayWithdraw(view, detailItem) ? (
                <Button
                  danger
                  data-testid="approval-drawer-withdraw-btn"
                  onClick={() => setWithdrawItem(detailItem)}
                >
                  撤回
                </Button>
              ) : detailItem && detailItem.canDecide && detailItem.status === 'PENDING' ? (
                <Space size={8}>
                  <Button
                    danger
                    data-testid="approval-drawer-reject-btn"
                    onClick={() => openDecision(detailItem, 'REJECTED')}
                  >
                    驳回
                  </Button>
                  <Button
                    type="primary"
                    data-testid="approval-drawer-approve-btn"
                    onClick={() => openDecision(detailItem, 'APPROVED')}
                  >
                    审批通过
                  </Button>
                </Space>
              ) : null
            }
          >
            {detailItem && (
              <Space orientation="vertical" size={16} style={{ width: '100%' }}>
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="来源分类">
                    {APPROVAL_SOURCE_META[detailItem.sourceType]?.label ?? detailItem.sourceType}
                  </Descriptions.Item>
                  <Descriptions.Item label="事项类型">{detailItem.subTypeLabel}</Descriptions.Item>
                  <Descriptions.Item label="发起人">{detailItem.applicantName}</Descriptions.Item>
                  <Descriptions.Item label="归属省分">
                    {detailItem.provinceName || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="当前状态">
                    <StatusTag tone={UNIFIED_STATUS_META[detailItem.status]?.tone ?? 'default'}>
                      {UNIFIED_STATUS_META[detailItem.status]?.label ?? detailItem.status}
                    </StatusTag>
                  </Descriptions.Item>
                  <Descriptions.Item label="提交时间">
                    {dateTime(detailItem.submittedAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="审批人 / 规则" span={2}>
                    {detailItem.assigneeSummary}
                  </Descriptions.Item>
                  <Descriptions.Item label="事项摘要" span={2}>
                    {detailItem.summary}
                  </Descriptions.Item>
                  {detailItem.decidedAt && (
                    <>
                      <Descriptions.Item label="处理人">
                        {detailItem.decidedByName || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="处理时间">
                        {dateTime(detailItem.decidedAt)}
                      </Descriptions.Item>
                      <Descriptions.Item label="审批意见" span={2}>
                        {detailItem.opinion || '无'}
                      </Descriptions.Item>
                    </>
                  )}
                </Descriptions>

                {detailItem.detailFields && detailItem.detailFields.length > 0 && (
                  <Descriptions title="业务关键字段" bordered size="small" column={2}>
                    {detailItem.detailFields.map((field) => (
                      <Descriptions.Item
                        key={JSON.stringify([field.label, field.value])}
                        label={field.label}
                      >
                        {detailItem.sourceType.startsWith('PROJECT_') &&
                        ['当前阶段', '目标阶段'].includes(field.label)
                          ? projectStageLabel(field.value, reference.stages)
                          : field.value || '—'}
                      </Descriptions.Item>
                    ))}
                  </Descriptions>
                )}

                {detailItem.mergePreview && (
                  <FormalMergeApprovalPreview preview={detailItem.mergePreview} />
                )}
              </Space>
            )}
          </DetailDrawer>

          {withdrawItem && (
            <WithdrawApprovalDialog
              item={withdrawItem}
              onClose={() => setWithdrawItem(null)}
              onRefresh={() => {
                setWithdrawItem(null);
                setLoading(true);
                setRevision((v) => v + 1);
              }}
            />
          )}
          {decisionModal && (
            <ApprovalDecisionDialog
              title={decisionModal.decision === 'APPROVED' ? '确认审批通过' : '确认驳回申请'}
              description={
                <>
                  即将
                  <strong>{decisionModal.decision === 'APPROVED' ? '通过' : '驳回'}</strong>「
                  {decisionModal.item.title}」。
                  {decisionModal.decision === 'REJECTED' && '驳回时必须填写审批意见。'}
                </>
              }
              busy={deciding}
              error={decisionError}
              confirmLabel={decisionModal.decision === 'APPROVED' ? '确认通过' : '确认驳回'}
              opinion={{
                value: opinion,
                onChange: setOpinion,
                required: decisionModal.decision === 'REJECTED',
              }}
              onClose={() => {
                if (!deciding) setDecisionModal(null);
              }}
              onConfirm={handleConfirmDecision}
            />
          )}
        </>
      }
    >
      {loading ? (
        <div style={{ padding: 16 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      ) : (
        <ManagementTable<UnifiedApprovalItem>
          scope="ApprovalsPage"
          size="small"
          rowKey={(row) => row.sourceType + ':' + row.id}
          columns={columns}
          dataSource={items}
          pagination={false}
          scroll={{ x: 1180 }}
          locale={{ emptyText: <Empty description="当前视图下暂无审批单据" /> }}
        />
      )}
    </LedgerPageShell>
  );
}
