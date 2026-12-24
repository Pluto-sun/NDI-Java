import {
  ExclamationCircleOutlined,
  HistoryOutlined,
  NodeIndexOutlined,
  RollbackOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Input,
  Modal,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ActionButton } from '../../shared/ui/ActionButton';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { FormSection } from '../../shared/ui/FormSection';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { DetailDrawerShell, EmptyState, StatusTag } from '../../shared/ui/OverlayShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { confirmDanger } from '../../shared/ui/feedbackService';

import { decimal, signedAmount as amount } from './amounts';
import { RevenueTag } from './FormalRevenue';
import {
  mergeApi,
  type FormalProjectMergeRecord,
  type MergeListFilter,
  type MergeStatus,
} from './mergeApi';
import { useFormalReference } from './useFormalReference';

export function FormalProjectMergesPage({
  userId,
  isBypass,
}: {
  userId: string;
  isBypass: boolean;
}) {
  void userId;
  const reference = useFormalReference();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(0, Number.parseInt(searchParams.get('page') ?? '0', 10) || 0);
  const size = [20, 50, 100].includes(Number(searchParams.get('size')))
    ? Number(searchParams.get('size'))
    : 20;

  const filter = useMemo<MergeListFilter>(
    () => ({
      keyword: searchParams.get('keyword') ?? '',
      status: (['MERGED', 'ROLLED_BACK'] as const).find((s) => s === searchParams.get('status')),
      province: searchParams.get('province') ?? '',
      rollbackable: (['true', 'false'] as const).find(
        (v) => v === searchParams.get('rollbackable'),
      ),
    }),
    [searchParams],
  );

  const [rows, setRows] = useState<FormalProjectMergeRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeSnapshot, setActiveSnapshot] = useState<FormalProjectMergeRecord | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<FormalProjectMergeRecord | null>(null);
  const [rollbackReason, setRollbackReason] = useState('');
  const [rollbackError, setRollbackError] = useState('');
  const [rollingBack, setRollingBack] = useState(false);

  const generation = useRef(0);
  const loadData = useCallback(async () => {
    const seq = ++generation.current;
    setLoading(true);
    try {
      const res = await mergeApi.listMerges(filter, page, size);
      if (seq !== generation.current) return;
      setRows(res.items);
      setTotal(res.totalElements);
    } catch (e) {
      if (seq !== generation.current) return;
      setRows([]);
      setTotal(0);
      message.error((e as Error).message);
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [filter, page, size, message]);

  useEffect(() => {
    void loadData();
    return () => {
      generation.current++;
    };
  }, [loadData]);

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        'data-testid': 'formal-merges-keyword-filter',
        label: '关键词',
        type: 'input',
        placeholder: '合并单号 / 主或被合并项目名称 / 编号',
      },
      {
        name: 'status',
        label: '合并状态',
        type: 'select',
        placeholder: '全部状态',
        'data-testid': 'formal-merges-status-filter',
        options: [
          { value: 'MERGED', label: '已合并' },
          { value: 'ROLLED_BACK', label: '已撤销' },
        ],
      },
      {
        name: 'province',
        'data-testid': 'formal-merges-province-filter',
        label: '归属省分',
        type: 'select',
        placeholder: '全部省分',
        options: reference.provinces.map((p) => ({ value: p.id, label: p.name })),
      },
      {
        name: 'rollbackable',
        'data-testid': 'formal-merges-rollbackable-filter',
        label: '撤销边界',
        type: 'select',
        placeholder: '全部',
        options: [
          { value: 'true', label: '满足撤销条件' },
          { value: 'false', label: '触发硬拦截 / 已撤销' },
        ],
      },
    ],
    [reference],
  );

  const handleSearch = (values: Record<string, unknown>) => {
    const next = new URLSearchParams();
    Object.entries(values).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) next.set(k, v.trim());
    });
    setSearchParams(next);
  };

  const handleReset = () => setSearchParams(new URLSearchParams());

  const checking = useRef(false);
  const openRollbackModal = async (item: FormalProjectMergeRecord) => {
    if (checking.current || rollingBack || !isBypass) return;
    checking.current = true;
    const seq = generation.current;
    try {
      const record = await mergeApi.currentMerge(item.id, item.mergeNo);
      if (seq !== generation.current) return;
      setRows((previous) => previous.map((r) => (r.id === record.id ? record : r)));
      if (activeSnapshot) setActiveSnapshot((prev) => (prev?.id === record.id ? record : prev));

      setRollbackTarget(record);
      setRollbackReason('');
      setRollbackError(record.rollbackBlockReason ?? '');
    } catch (e) {
      message.error((e as Error).message);
      void loadData();
    } finally {
      checking.current = false;
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget || rollingBack || !isBypass) return;
    if (rollbackTarget.rollbackBlockReason) {
      setRollbackError(rollbackTarget.rollbackBlockReason);
      return;
    }
    if (!rollbackReason.trim()) {
      setRollbackError('请填写撤销原因（必填）');
      return;
    }
    setRollingBack(true);
    setRollbackError('');
    try {
      await mergeApi.rollbackMerge(rollbackTarget.id, rollbackReason.trim());
      message.success(`已撤销合并单 ${rollbackTarget.mergeNo}，原被合并项目与双方计收已单事务恢复`);
      setRollbackTarget(null);
      setRollbackReason('');
      if (activeSnapshot?.id === rollbackTarget.id) setActiveSnapshot(null);
      await loadData();
    } catch (e) {
      setRollbackError((e as Error).message);
    } finally {
      setRollingBack(false);
    }
  };

  const columns: ColumnsType<FormalProjectMergeRecord> = [
    {
      title: '合并单号',
      dataIndex: 'mergeNo',
      width: 148,
      render: (v: string) => <Typography.Text strong>{v}</Typography.Text>,
    },
    {
      title: '主保留项目（Target）',
      key: 'target',
      width: 205,
      render: (_: unknown, r: FormalProjectMergeRecord) => (
        <Space orientation="vertical" size={0} style={{ maxWidth: 190 }}>
          <Typography.Text ellipsis={{ tooltip: true }} strong>
            {r.targetProjectName}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.targetRefType === 'CONTRACT' ? '合同' : '业务'} {r.targetRefNo}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '被合并项目（Source）',
      key: 'source',
      width: 190,
      render: (_: unknown, r: FormalProjectMergeRecord) => (
        <Space orientation="vertical" size={0} style={{ maxWidth: 175 }}>
          <Typography.Text ellipsis={{ tooltip: true }}>{r.sourceProjectName}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            旧{r.sourceRefType === 'CONTRACT' ? '合同' : '业务'} {r.sourceRefNo}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '别号路由',
      key: 'alias',
      width: 132,
      render: (_: unknown, r: FormalProjectMergeRecord) =>
        r.aliasActive ? (
          <Space size={4}>
            <StatusTag tone="success">生效中</StatusTag>
            {r.aliasRoutedEntryCount > 0 && (
              <Tooltip title={`合并后通过该旧编号新归并 ${r.aliasRoutedEntryCount} 笔计收`}>
                <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                  +{r.aliasRoutedEntryCount}笔
                </Tag>
              </Tooltip>
            )}
          </Space>
        ) : (
          <StatusTag tone="default">已失效</StatusTag>
        ),
    },
    {
      title: '合并原因',
      dataIndex: 'mergeReason',
      width: 170,
      ellipsis: true,
    },
    {
      title: '操作人 / 审批人',
      key: 'actors',
      width: 135,
      render: (_: unknown, r: FormalProjectMergeRecord) => (
        <Space orientation="vertical" size={0}>
          <span>{r.operatorName}</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            审批：{r.approverName}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '生效时间',
      dataIndex: 'effectiveAt',
      width: 138,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 82,
      render: (s: MergeStatus) => (
        <StatusTag tone={s === 'MERGED' ? 'success' : 'default'}>
          {s === 'MERGED' ? '已合并' : '已撤销'}
        </StatusTag>
      ),
    },
    {
      title: '撤销保护',
      key: 'rollbackCheck',
      width: 112,
      render: (_: unknown, r: FormalProjectMergeRecord) => {
        if (r.status === 'ROLLED_BACK') {
          return (
            <Typography.Text type="secondary">
              已于 {r.rolledBackAt?.slice(0, 10)} 撤销
            </Typography.Text>
          );
        }
        if (r.rollbackBlockReason) {
          return (
            <Tooltip title={r.rollbackBlockReason}>
              <Tag
                color="error"
                icon={<ExclamationCircleOutlined />}
                style={{ marginInlineEnd: 0, cursor: 'help' }}
              >
                冲突拦截
              </Tag>
            </Tooltip>
          );
        }
        if (r.aliasRoutedEntryCount > 0) {
          return (
            <Tooltip
              title={`合并后经旧编号新路由进 ${r.aliasRoutedEntryCount} 笔有效计收，撤销时将二次提示并随重算归回源项目`}
            >
              <Tag color="blue" style={{ marginInlineEnd: 0, cursor: 'help' }}>
                可撤(含+{r.aliasRoutedEntryCount}笔)
              </Tag>
            </Tooltip>
          );
        }
        return (
          <Tag color="green" icon={<SafetyCertificateOutlined />} style={{ marginInlineEnd: 0 }}>
            可一键撤销
          </Tag>
        );
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: FormalProjectMergeRecord) => (
        <TableActionCell
          items={[
            {
              key: 'snapshot',
              label: '查看快照',
              'data-testid': 'formal-merge-snapshot-btn',
              onClick: () => setActiveSnapshot(r),
            },
            ...(isBypass
              ? [
                  {
                    key: 'rollback',
                    label: '撤销合并',
                    'data-testid': 'formal-merge-rollback-btn',
                    danger: true,
                    disabled: r.status !== 'MERGED',
                    onClick: () => openRollbackModal(r),
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  const dangerProps = confirmDanger('确认一键撤销正式项目合并？', '确认撤销合并');

  return (
    <LedgerPageShell
      data-testid="formal-merges-page"
      title="合并记录"
      subtitle="正式项目合并快照台账 · 生效别号锁定与路由追踪 · 仅 2 类硬拦截与一键撤销"
      headerExtra={
        <Space size={8} wrap>
          <ActionButton
            kind="secondary"
            onClick={() => navigate('/projects')}
            data-testid="formal-merges-back-projects-btn"
          >
            返回项目列表
          </ActionButton>
          <ActionButton
            kind="secondary"
            onClick={() => navigate('/projects/governance')}
            data-testid="formal-merges-to-governance-btn"
          >
            异常计收治理
          </ActionButton>
        </Space>
      }
      filters={
        <FilterForm
          testIdPrefix="formal-merges"
          items={filterItems}
          initialValues={filter as Record<string, unknown>}
          onSearch={handleSearch}
          onReset={handleReset}
          loading={loading}
          defaultVisibleCount={4}
        />
      }
      toolbar={
        <>
          <Space size={10} wrap>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              共 <strong className="tabular-nums">{total}</strong> 条合并记录
              {!isBypass && '（注：仅 GROUP_REVIEWER 与 SYSTEM_ADMIN 可执行一键撤销）'}
            </Typography.Text>
          </Space>
          <Button size="small" icon={<HistoryOutlined />} onClick={() => void loadData()}>
            刷新记录
          </Button>
        </>
      }
      pagination={
        <LedgerPagination
          label="合并记录列表"
          page={page}
          pageSize={size}
          totalElements={total}
          onPageChange={(v) => {
            const next = new URLSearchParams(searchParams);
            next.set('page', String(v));
            setSearchParams(next);
          }}
          onSizeChange={(v) => {
            const next = new URLSearchParams(searchParams);
            next.delete('page');
            next.set('size', String(v));
            setSearchParams(next);
          }}
        />
      }
    >
      <Table<FormalProjectMergeRecord>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        pagination={false}
        data-testid="formal-merges-table"
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: <EmptyState onReset={handleReset} /> }}
      />

      <DetailDrawerShell
        testIdPrefix="formal-merge-snapshot"
        data-testid="formal-merge-snapshot-drawer"
        open={Boolean(activeSnapshot)}
        size={880}
        title={activeSnapshot ? `合并不可变快照 · ${activeSnapshot.mergeNo}` : '合并快照'}
        onClose={() => setActiveSnapshot(null)}
        extra={
          activeSnapshot && isBypass && activeSnapshot.status === 'MERGED' ? (
            <Button
              danger
              size="small"
              icon={<RollbackOutlined />}
              data-testid="formal-merge-snapshot-rollback-btn"
              onClick={() => openRollbackModal(activeSnapshot)}
            >
              一键撤销合并
            </Button>
          ) : null
        }
      >
        {activeSnapshot && (
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            {activeSnapshot.status === 'MERGED' && activeSnapshot.rollbackBlockReason && (
              <Alert
                type="warning"
                showIcon
                data-testid="formal-merge-rollback-block-alert"
                title="当前合并单触发撤销硬拦截（二次合并 / 主项目人工编辑）"
                description={activeSnapshot.rollbackBlockReason}
              />
            )}
            {activeSnapshot.status === 'MERGED' &&
              !activeSnapshot.rollbackBlockReason &&
              activeSnapshot.aliasRoutedEntryCount > 0 && (
                <Alert
                  type="info"
                  showIcon
                  data-testid="formal-merge-routed-info-alert"
                  title={`合并后通过旧编号 ${activeSnapshot.sourceRefNo} 新路由进了 ${activeSnapshot.aliasRoutedEntryCount} 笔有效计收`}
                  description="该情形不拦截撤销；确认撤销后别号锁定失效，新路由计收将随无损重算从主项目剥离并自然归回源项目。"
                />
              )}
            {activeSnapshot.status === 'ROLLED_BACK' && (
              <Alert
                type="info"
                showIcon
                title={`已于 ${activeSnapshot.rolledBackAt} 由 ${activeSnapshot.rolledBackBy} 撤销合并`}
                description={`撤销原因：${activeSnapshot.rollbackReason}；旧编号别号路由已失效。`}
              />
            )}

            <FormSection
              title="合并元数据与别号路由状态"
              extra={
                <StatusTag tone={activeSnapshot.aliasActive ? 'success' : 'default'}>
                  {activeSnapshot.aliasActive ? '旧编号别号路由生效中' : '旧编号别号路由已失效'}
                </StatusTag>
              }
            >
              <Descriptions bordered size="small" column={2}>
                <Descriptions.Item label="合并单号">{activeSnapshot.mergeNo}</Descriptions.Item>
                <Descriptions.Item label="生效时间">{activeSnapshot.effectiveAt}</Descriptions.Item>
                <Descriptions.Item label="操作人">{activeSnapshot.operatorName}</Descriptions.Item>
                <Descriptions.Item label="审批方式 / 审批人">
                  {activeSnapshot.bypassedApproval ? '免审直通' : activeSnapshot.approverName}
                </Descriptions.Item>
                <Descriptions.Item label="别号映射规则" span={2}>
                  <Space size={6}>
                    <NodeIndexOutlined />
                    <span>
                      ({activeSnapshot.sourceRefType === 'CONTRACT' ? '合同编号' : '业务编号'}{' '}
                      {activeSnapshot.sourceRefNo}) → 主项目 {activeSnapshot.targetRefNo}
                      （合并后新路由进 {activeSnapshot.aliasRoutedEntryCount} 笔计收）
                    </span>
                  </Space>
                </Descriptions.Item>
                <Descriptions.Item label="合并原因" span={2}>
                  {activeSnapshot.mergeReason}
                </Descriptions.Item>
              </Descriptions>
            </FormSection>

            <FormSection title="合并前双方字段与合并后结果快照">
              <Table
                size="small"
                rowKey="field"
                pagination={false}
                dataSource={[
                  {
                    field: '统一项目名称',
                    targetBefore: activeSnapshot.snapshot.targetBefore.unifiedName,
                    sourceBefore: activeSnapshot.snapshot.sourceBefore.unifiedName,
                    merged: activeSnapshot.snapshot.mergedResult.unifiedName,
                  },
                  {
                    field: '唯一编号',
                    targetBefore: activeSnapshot.snapshot.targetBefore.refNo,
                    sourceBefore: activeSnapshot.snapshot.sourceBefore.refNo,
                    merged: `${activeSnapshot.targetRefNo}（含别号 ${activeSnapshot.sourceRefNo}）`,
                  },
                  {
                    field: '合同签约总额（万）',
                    targetBefore: amount(activeSnapshot.snapshot.targetBefore.contractAmount),
                    sourceBefore: amount(activeSnapshot.snapshot.sourceBefore.contractAmount),
                    merged: amount(activeSnapshot.snapshot.mergedResult.contractAmount),
                  },
                  {
                    field: '累计计收（万）',
                    targetBefore: decimal(activeSnapshot.snapshot.targetBefore.revenueTotal),
                    sourceBefore: decimal(activeSnapshot.snapshot.sourceBefore.revenueTotal),
                    merged: decimal(activeSnapshot.snapshot.mergedResult.revenueTotal),
                  },
                  {
                    field: '计收五态',
                    targetBefore: activeSnapshot.snapshot.targetBefore.revenueStatus,
                    sourceBefore: activeSnapshot.snapshot.sourceBefore.revenueStatus,
                    merged: (
                      <RevenueTag status={activeSnapshot.snapshot.mergedResult.revenueStatus} />
                    ),
                  },
                  {
                    field: '标杆属性',
                    targetBefore: activeSnapshot.snapshot.targetBefore.benchmark ? '标杆' : '否',
                    sourceBefore: activeSnapshot.snapshot.sourceBefore.benchmark ? '标杆' : '否',
                    merged: activeSnapshot.snapshot.mergedResult.benchmark ? '标杆' : '否',
                  },
                ]}
                columns={[
                  { title: '字段', dataIndex: 'field', width: 150 },
                  { title: '主项目合并前', dataIndex: 'targetBefore' },
                  { title: '被合并项目合并前', dataIndex: 'sourceBefore' },
                  { title: '合并生效结果', dataIndex: 'merged' },
                ]}
              />
            </FormSection>

            <FormSection
              title={`关联迁移商机（${activeSnapshot.snapshot.migratedOpportunities.length}）与计收快照清单（${activeSnapshot.snapshot.linkedRevenueIds.length}）`}
            >
              <Descriptions bordered size="small" column={1}>
                <Descriptions.Item label="迁移商机 ID">
                  {activeSnapshot.snapshot.migratedOpportunities.length > 0
                    ? activeSnapshot.snapshot.migratedOpportunities
                        .map((o) => `${o.opportunityId}（${o.name}）`)
                        .join('；')
                    : '无迁移商机'}
                </Descriptions.Item>
                <Descriptions.Item label="快照计收 ID">
                  {activeSnapshot.snapshot.linkedRevenueIds.join('、') || '—'}
                </Descriptions.Item>
              </Descriptions>
            </FormSection>
          </Space>
        )}
      </DetailDrawerShell>

      <Modal
        open={Boolean(rollbackTarget)}
        title={dangerProps.title}
        width={520}
        mask={{ closable: false }}
        onCancel={() => {
          if (rollingBack) return;
          setRollbackTarget(null);
          setRollbackError('');
        }}
        footer={
          <Space>
            <Button
              onClick={() => {
                setRollbackTarget(null);
                setRollbackError('');
              }}
              disabled={rollingBack}
            >
              关闭
            </Button>
            <Button
              danger
              type="primary"
              data-testid="formal-merge-rollback-confirm-btn"
              loading={rollingBack}
              disabled={Boolean(rollbackTarget?.rollbackBlockReason)}
              onClick={() => void handleConfirmRollback()}
            >
              {dangerProps.okText}
            </Button>
          </Space>
        }
      >
        {rollbackTarget && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <Typography.Text>
              合并单号：<strong>{rollbackTarget.mergeNo}</strong>（主项目「
              {rollbackTarget.targetProjectName}」 ← 被合并项目「{rollbackTarget.sourceProjectName}
              」）
            </Typography.Text>

            {rollbackError ? (
              <Alert
                type="error"
                showIcon
                data-testid="formal-merge-rollback-error-alert"
                title={
                  rollbackTarget.rollbackBlockReason
                    ? '撤销保护硬拦截（仅拦截二次合并与主项目人工编辑）'
                    : '校验未通过'
                }
                description={rollbackError}
              />
            ) : rollbackTarget.aliasRoutedEntryCount > 0 ? (
              <Alert
                type="warning"
                showIcon
                data-testid="formal-merge-rollback-routed-warning"
                title={`注意：合并后通过旧编号 ${rollbackTarget.sourceRefNo} 新路由进了 ${rollbackTarget.aliasRoutedEntryCount} 笔有效计收`}
                description={`确认撤销后，旧编号别号映射将立即失效并释放锁定；上述 ${rollbackTarget.aliasRoutedEntryCount} 笔新路由计收将随单事务无损重算从主项目剥离并自然归回恢复后的源项目「${rollbackTarget.sourceProjectName}」。`}
              />
            ) : (
              <Alert
                type="warning"
                showIcon
                title="旧编号新增路由计收 0 笔。撤销后将在单事务内失效旧编号别号路由并释放锁定、恢复被软删的源项目、还原双方字段与商机，并无损重算双方计收与五态。"
              />
            )}

            {!rollbackTarget.rollbackBlockReason && (
              <div>
                <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                  撤销原因（必填）
                </Typography.Text>
                <Input.TextArea
                  rows={3}
                  maxLength={300}
                  showCount
                  value={rollbackReason}
                  onChange={(e) => setRollbackReason(e.target.value)}
                  data-testid="formal-merge-rollback-reason-input"
                  placeholder="请说明撤销合并的业务原因"
                />
              </div>
            )}
          </Space>
        )}
      </Modal>
    </LedgerPageShell>
  );
}
