import { CheckCircleOutlined, ReloadOutlined, SyncOutlined, ToolOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Empty,
  Input,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { ActionButton } from '../../shared/ui/ActionButton';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { FormSection } from '../../shared/ui/FormSection';
import { KpiStrip, type KpiMetricItem } from '../../shared/ui/KpiStrip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { DetailDrawerShell, StatusTag } from '../../shared/ui/OverlayShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';

import { decimal, signedAmount as amount } from './amounts';
import {
  governanceApi,
  type AttributionConflictItem,
  type GovernanceCategory,
  type GovernanceOverviewResponse,
  type InvalidBizNoItem,
  type MissingProvinceItem,
  type NegativeNetItem,
} from './governanceApi';
import { useFormalReference } from './useFormalReference';

type ActiveItem =
  | { kind: 'INVALID_BIZ_NO'; data: InvalidBizNoItem }
  | { kind: 'MISSING_PROVINCE'; data: MissingProvinceItem }
  | { kind: 'ATTRIBUTION_CONFLICT'; data: AttributionConflictItem }
  | { kind: 'NEGATIVE_NET'; data: NegativeNetItem };

const TAB_KEYS: GovernanceCategory[] = [
  'INVALID_BIZ_NO',
  'MISSING_PROVINCE',
  'ATTRIBUTION_CONFLICT',
  'NEGATIVE_NET',
];

function ClearedEmptyState({ label }: { label: string }) {
  return (
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={
        <Space size={6}>
          <CheckCircleOutlined style={{ color: '#52c41a' }} />
          <span>{label}已全部清零</span>
        </Space>
      }
    />
  );
}

export function RevenueGovernancePage({
  userId,
  isAdmin,
  isBypass,
}: {
  userId: string;
  isAdmin: boolean;
  isBypass: boolean;
}) {
  void userId;
  void isBypass;
  const reference = useFormalReference();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { hasPermission } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const canEditGovernance = hasPermission('projects.governance:edit');
  const canFixRevenue = canEditGovernance && hasPermission('revenue:edit');
  const canViewProjects = hasPermission('projects:view');
  const canViewMerges = hasPermission('projects.merges:view');

  const activeTab: GovernanceCategory =
    TAB_KEYS.find((k) => k === searchParams.get('tab')) ?? 'INVALID_BIZ_NO';
  const filter = useMemo(
    () => ({
      keyword: searchParams.get('keyword') ?? '',
      province: searchParams.get('province') ?? '',
    }),
    [searchParams],
  );

  const [overview, setOverview] = useState<GovernanceOverviewResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [backfilling, setBackfilling] = useState(false);
  const [active, setActive] = useState<ActiveItem | null>(null);
  const [contractInput, setContractInput] = useState('');
  const [bizNoInput, setBizNoInput] = useState('');
  const [provinceInput, setProvinceInput] = useState<string | undefined>(undefined);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [drawerError, setDrawerError] = useState('');

  const generation = useRef(0);
  const loadData = useCallback(async () => {
    const seq = ++generation.current;
    setLoading(true);
    try {
      const res = await governanceApi.getGovernanceOverview(filter);
      if (seq !== generation.current) return;
      setLoadError('');
      setOverview(res);
    } catch (e) {
      if (seq !== generation.current) return;
      setOverview(null);
      setLoadError((e as Error).message);
      message.error((e as Error).message);
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [filter, message]);

  useEffect(() => {
    void loadData();
    return () => {
      generation.current++;
    };
  }, [loadData]);

  const setTab = (tab: GovernanceCategory) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next);
  };

  const handleSearch = (values: Record<string, unknown>) => {
    const next = new URLSearchParams();
    next.set('tab', activeTab);
    Object.entries(values).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) next.set(k, v.trim());
    });
    setSearchParams(next);
  };

  const handleReset = () => {
    const next = new URLSearchParams();
    next.set('tab', activeTab);
    setSearchParams(next);
  };

  const handleFullBackfill = async () => {
    if (!isAdmin || backfilling || drawerBusy) return;
    setBackfilling(true);
    try {
      const status = await governanceApi.triggerFullBackfill();
      if (status.status === 'SUCCEEDED') message.success(`全量回填重算完成：${status.summary}`);
      else message.warning(`回填任务状态：${status.status}，${status.summary}`);
      await loadData();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBackfilling(false);
    }
  };

  const openDrawer = (item: ActiveItem) => {
    setActive(item);
    setDrawerError('');
    if (item.kind === 'INVALID_BIZ_NO') {
      setContractInput(item.data.contractNo ?? '');
      setBizNoInput(item.data.rawBizNo);
    } else if (item.kind === 'MISSING_PROVINCE') {
      setProvinceInput(undefined);
    } else if (item.kind === 'ATTRIBUTION_CONFLICT') {
      setProvinceInput(item.data.currentProvinceId);
    }
  };

  const handleSubmitDrawer = async () => {
    if (!active || drawerBusy || backfilling || !canEditGovernance) return;
    setDrawerBusy(true);
    setDrawerError('');
    try {
      if (
        (active.kind === 'MISSING_PROVINCE' || active.kind === 'ATTRIBUTION_CONFLICT') &&
        !provinceInput
      )
        throw new Error('请选择归属省分');
      const id = active.data.id;
      const result = await (active.kind === 'INVALID_BIZ_NO'
        ? governanceApi.fixInvalidBizNo(id, contractInput, bizNoInput)
        : active.kind === 'MISSING_PROVINCE'
          ? governanceApi.fixMissingProvince(id, provinceInput ?? '')
          : active.kind === 'ATTRIBUTION_CONFLICT'
            ? governanceApi.resolveAttributionConflict(id, provinceInput ?? '')
            : governanceApi.recalculateNegativeNet(id));
      if (result.cleared) message.success('处理完成，该项已消警');
      else message.warning('已完成同步，异常仍存在，请继续核查');
      setActive(null);
      await loadData();
    } catch (e) {
      setDrawerError((e as Error).message);
    } finally {
      setDrawerBusy(false);
    }
  };

  const kpiItems = useMemo<KpiMetricItem[]>(() => {
    const c = overview?.counts ?? {
      INVALID_BIZ_NO: 0,
      MISSING_PROVINCE: 0,
      ATTRIBUTION_CONFLICT: 0,
      NEGATIVE_NET: 0,
    };
    return [
      {
        label: '缺有效合同/业务编号或超长',
        value: String(c.INVALID_BIZ_NO),
        unit: '条待补录',
        highlight: c.INVALID_BIZ_NO > 0,
        breakdown: '修正编号后同步正式项目',
      },
      {
        label: '缺失归属省分跳过项',
        value: String(c.MISSING_PROVINCE),
        unit: '条待补省',
        highlight: c.MISSING_PROVINCE > 0,
        breakdown: '守住 province_id NOT NULL，补省后回填建项',
      },
      {
        label: '跨省归属冲突项目',
        value: String(c.ATTRIBUTION_CONFLICT),
        unit: '个待确认',
        highlight: c.ATTRIBUTION_CONFLICT > 0,
        breakdown: '人工确认归属省分并解除冲突标记',
      },
      {
        label: '计收异常（负净额）',
        value: String(c.NEGATIVE_NET),
        unit: '个待核查',
        highlight: c.NEGATIVE_NET > 0,
        breakdown: '核查正负冲销计收后一键触发幂等重算',
      },
    ];
  }, [overview]);

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        'data-testid': 'governance-keyword-filter',
        label: '关键词',
        type: 'input',
        placeholder: '项目名称 / 编号 / 计收单号 / 来源组织',
      },
      {
        name: 'province',
        'data-testid': 'governance-province-filter',
        label: '归属省分',
        type: 'select',
        placeholder: '全部省分',
        options: reference.provinces.map((p) => ({ value: p.id, label: p.name })),
      },
    ],
    [reference],
  );

  const invalidBizColumns: ColumnsType<InvalidBizNoItem> = [
    { title: '计收单号', dataIndex: 'revenueEntryId', width: 145 },
    { title: '账期', dataIndex: 'feeMonth', width: 88 },
    { title: '三化分类', dataIndex: 'category', width: 220, ellipsis: true },
    { title: '合同编号', dataIndex: 'contractNo', width: 165, ellipsis: true },
    {
      title: '当前业务号',
      dataIndex: 'rawBizNo',
      width: 190,
      ellipsis: true,
      render: (v: string) =>
        v ? (
          <Tooltip title={v}>
            <Typography.Text type="danger">{v}</Typography.Text>
          </Tooltip>
        ) : (
          <Typography.Text type="secondary">（空）</Typography.Text>
        ),
    },
    {
      title: '异常原因',
      dataIndex: 'issueReason',
      width: 155,
      render: (v: string) => <StatusTag tone="error">{v}</StatusTag>,
    },
    { title: '归属省分', dataIndex: 'province', width: 88 },
    {
      title: '认定金额(元)',
      dataIndex: 'recognizedAmountYuan',
      width: 120,
      align: 'right',
      render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: InvalidBizNoItem) => (
        <TableActionCell
          items={[
            ...(canEditGovernance
              ? [
                  {
                    key: 'fix',
                    label: '补录同步',
                    'data-testid': 'governance-business-btn',
                    disabled: !canFixRevenue,
                    onClick: () => openDrawer({ kind: 'INVALID_BIZ_NO', data: r }),
                  },
                ]
              : []),
            {
              key: 'view',
              label: '原计收',
              'data-testid': 'governance-revenue-detail-btn',
              disabled: !hasPermission('revenue:view'),
              onClick: () => navigate(`/revenue/${r.revenueEntryId}`),
            },
          ]}
        />
      ),
    },
  ];

  const missingProvColumns: ColumnsType<MissingProvinceItem> = [
    { title: '计收单号', dataIndex: 'revenueEntryId', width: 145 },
    { title: '账期', dataIndex: 'feeMonth', width: 88 },
    { title: '三化分类', dataIndex: 'category', width: 85 },
    { title: '编号', dataIndex: 'refNo', width: 155 },
    { title: '异常原因', dataIndex: 'reasonMessage', width: 220, ellipsis: true },
    { title: '原归属省分', dataIndex: 'province', width: 200, ellipsis: true },
    {
      title: '认定金额(元)',
      dataIndex: 'recognizedAmountYuan',
      width: 120,
      align: 'right',
      render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: MissingProvinceItem) => (
        <TableActionCell
          items={[
            ...(canEditGovernance
              ? [
                  {
                    key: 'fix',
                    label: '补录省分',
                    'data-testid': 'governance-province-btn',
                    disabled: !canFixRevenue,
                    onClick: () => openDrawer({ kind: 'MISSING_PROVINCE', data: r }),
                  },
                ]
              : []),
            {
              key: 'view',
              label: '原计收',
              'data-testid': 'governance-revenue-detail-btn',
              disabled: !hasPermission('revenue:view'),
              onClick: () => navigate(`/revenue/${r.revenueEntryId}`),
            },
          ]}
        />
      ),
    },
  ];

  const conflictColumns: ColumnsType<AttributionConflictItem> = [
    { title: '编号', dataIndex: 'refNo', width: 155 },
    { title: '正式项目名称', dataIndex: 'projectName', width: 250, ellipsis: true },
    { title: '当前归属省分', dataIndex: 'currentProvince', width: 110 },
    {
      title: '计收涉及省分',
      dataIndex: 'distinctProvinces',
      width: 180,
      render: (provs: string[]) => (
        <Space size={4} wrap>
          {provs.map((p) => (
            <Tag key={p} color="warning" style={{ marginInlineEnd: 0 }}>
              {p}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '累计计收(万)',
      dataIndex: 'revenueTotal',
      width: 120,
      align: 'right',
      render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
    },
    { title: '有效计收笔数', dataIndex: 'revenueEntryCount', width: 105, align: 'right' },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: AttributionConflictItem) => (
        <TableActionCell
          items={[
            ...(canEditGovernance
              ? [
                  {
                    key: 'resolve',
                    label: '确认归属',
                    'data-testid': 'governance-attribution-btn',
                    onClick: () => openDrawer({ kind: 'ATTRIBUTION_CONFLICT', data: r }),
                  },
                ]
              : []),
            {
              key: 'detail',
              label: '项目详情',
              'data-testid': 'governance-project-detail-btn',
              disabled: !canViewProjects,
              onClick: () => navigate(`/projects/${r.projectId}`),
            },
          ]}
        />
      ),
    },
  ];

  const negativeColumns: ColumnsType<NegativeNetItem> = [
    { title: '编号', dataIndex: 'refNo', width: 155 },
    { title: '正式项目名称', dataIndex: 'projectName', width: 250, ellipsis: true },
    { title: '归属省分', dataIndex: 'province', width: 95 },
    {
      title: '合同总额(万)',
      dataIndex: 'contractAmount',
      width: 115,
      align: 'right',
      render: (v: string | undefined) => <span className="tabular-nums">{amount(v)}</span>,
    },
    {
      title: '当前净计收(万)',
      dataIndex: 'revenueTotal',
      width: 125,
      align: 'right',
      render: (v: string) => (
        <Typography.Text type="danger" strong className="tabular-nums">
          {decimal(v)}
        </Typography.Text>
      ),
    },
    { title: '计收笔数', dataIndex: 'revenueEntryCount', width: 90, align: 'right' },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: NegativeNetItem) => (
        <TableActionCell
          items={[
            ...(canEditGovernance
              ? [
                  {
                    key: 'recalc',
                    label: '核查重算',
                    'data-testid': 'governance-recalculate-btn',
                    onClick: () => openDrawer({ kind: 'NEGATIVE_NET', data: r }),
                  },
                ]
              : []),
            {
              key: 'detail',
              label: '项目详情',
              'data-testid': 'governance-project-detail-btn',
              disabled: !canViewProjects,
              onClick: () => navigate(`/projects/${r.projectId}`),
            },
          ]}
        />
      ),
    },
  ];

  const totalPending = overview ? Object.values(overview.counts).reduce((a, b) => a + b, 0) : 0;

  return (
    <LedgerPageShell
      data-testid="revenue-governance-page"
      title="异常计收治理"
      subtitle="四类异常聚合治理面板 · 幂等同步消警 · 跨省归属确认与负净额重算"
      headerExtra={
        <Space size={8} wrap>
          {canViewProjects && (
            <ActionButton
              kind="secondary"
              onClick={() => navigate('/projects')}
              data-testid="governance-back-projects-btn"
            >
              返回项目列表
            </ActionButton>
          )}
          {canViewMerges && (
            <ActionButton
              kind="secondary"
              onClick={() => navigate('/projects/merges')}
              data-testid="governance-to-merges-btn"
            >
              合并记录
            </ActionButton>
          )}
          {isAdmin && (
            <ActionButton
              kind="create"
              icon={<SyncOutlined spin={backfilling} />}
              loading={backfilling}
              disabled={drawerBusy}
              data-testid="governance-full-backfill-btn"
              onClick={() => void handleFullBackfill()}
            >
              触发全量回填重算
            </ActionButton>
          )}
        </Space>
      }
      kpis={<KpiStrip ariaLabel="四类异常待治理计数" items={kpiItems} />}
      filters={
        <FilterForm
          testIdPrefix="governance"
          items={filterItems}
          initialValues={filter}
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
              当前待治理合计 <strong className="tabular-nums">{totalPending}</strong> 项
            </Typography.Text>
            {isAdmin && overview?.lastBackfill && (
              <Tooltip title={overview.lastBackfill.summary}>
                <Tag color="blue" style={{ marginInlineEnd: 0, cursor: 'help' }}>
                  最近全量回填：{overview.lastBackfill.executedAt}（
                  {overview.lastBackfill.status === 'SUCCEEDED'
                    ? '成功'
                    : overview.lastBackfill.status}
                  ）
                </Tag>
              </Tooltip>
            )}
          </Space>
          <Button size="small" icon={<ReloadOutlined />} onClick={() => void loadData()}>
            刷新清单
          </Button>
        </>
      }
    >
      <Tabs
        activeKey={activeTab}
        onChange={(k) => setTab(k as GovernanceCategory)}
        data-testid="governance-category-tabs"
        items={[
          {
            key: 'INVALID_BIZ_NO',
            label: `缺有效合同/业务编号或超长 (${overview?.counts.INVALID_BIZ_NO ?? 0})`,
            children: (
              <Table<InvalidBizNoItem>
                data-testid="governance-business-table"
                rowKey="id"
                size="small"
                loading={loading}
                dataSource={overview?.invalidBizNos ?? []}
                columns={invalidBizColumns}
                pagination={false}
                scroll={{ x: 'max-content' }}
                locale={{
                  emptyText: loadError || (loading ? '加载中' : null) || (
                    <ClearedEmptyState label="缺有效合同/业务编号或超长异常" />
                  ),
                }}
              />
            ),
          },
          {
            key: 'MISSING_PROVINCE',
            label: `缺失归属省分跳过项 (${overview?.counts.MISSING_PROVINCE ?? 0})`,
            children: (
              <Table<MissingProvinceItem>
                data-testid="governance-province-table"
                rowKey="id"
                size="small"
                loading={loading}
                dataSource={overview?.missingProvinces ?? []}
                columns={missingProvColumns}
                pagination={false}
                scroll={{ x: 'max-content' }}
                locale={{
                  emptyText: loadError || (loading ? '加载中' : null) || (
                    <ClearedEmptyState label="缺失归属省分跳过项" />
                  ),
                }}
              />
            ),
          },
          {
            key: 'ATTRIBUTION_CONFLICT',
            label: `跨省归属冲突项目 (${overview?.counts.ATTRIBUTION_CONFLICT ?? 0})`,
            children: (
              <Table<AttributionConflictItem>
                data-testid="governance-attribution-table"
                rowKey="id"
                size="small"
                loading={loading}
                dataSource={overview?.attributionConflicts ?? []}
                columns={conflictColumns}
                pagination={false}
                scroll={{ x: 'max-content' }}
                locale={{
                  emptyText: loadError || (loading ? '加载中' : null) || (
                    <ClearedEmptyState label="跨省归属冲突项目" />
                  ),
                }}
              />
            ),
          },
          {
            key: 'NEGATIVE_NET',
            label: `计收异常（负净额） (${overview?.counts.NEGATIVE_NET ?? 0})`,
            children: (
              <Table<NegativeNetItem>
                data-testid="governance-negative-table"
                rowKey="id"
                size="small"
                loading={loading}
                dataSource={overview?.negativeNets ?? []}
                columns={negativeColumns}
                pagination={false}
                scroll={{ x: 'max-content' }}
                locale={{
                  emptyText: loadError || (loading ? '加载中' : null) || (
                    <ClearedEmptyState label="计收异常（负净额）项目" />
                  ),
                }}
              />
            ),
          },
        ]}
      />

      <DetailDrawerShell
        testIdPrefix="governance-action"
        data-testid="governance-action-drawer"
        open={Boolean(active)}
        size={720}
        title={
          active?.kind === 'INVALID_BIZ_NO'
            ? '修正计收编号'
            : active?.kind === 'MISSING_PROVINCE'
              ? '补录归属省分并触发回填同步'
              : active?.kind === 'ATTRIBUTION_CONFLICT'
                ? '人工确认跨省归属省分'
                : '计收异常（负净额）核查与重算'
        }
        onClose={() => !drawerBusy && setActive(null)}
        footer={
          <Space>
            <Button onClick={() => setActive(null)} disabled={drawerBusy}>
              取消
            </Button>
            <Button
              type="primary"
              icon={<ToolOutlined />}
              data-testid="governance-drawer-submit-btn"
              loading={drawerBusy}
              disabled={backfilling}
              onClick={() => void handleSubmitDrawer()}
            >
              {active?.kind === 'INVALID_BIZ_NO'
                ? '保存编号并同步'
                : active?.kind === 'MISSING_PROVINCE'
                  ? '补录省分并触发回填'
                  : active?.kind === 'ATTRIBUTION_CONFLICT'
                    ? '确认归属并解除冲突'
                    : '触发幂等重算'}
            </Button>
          </Space>
        }
      >
        {active && (
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            {drawerError && <Alert type="error" showIcon title={drawerError} />}

            {active.kind === 'INVALID_BIZ_NO' && (
              <>
                <Alert
                  type="info"
                  showIcon
                  title="合同编号与业务编号至少填写一项，每项最多 100 字符。同时填写优先合同编号，保存后同步正式项目并复查异常。"
                />
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="计收单号">
                    {active.data.revenueEntryId}
                  </Descriptions.Item>
                  <Descriptions.Item label="账期">{active.data.feeMonth}</Descriptions.Item>
                  <Descriptions.Item label="三化分类" span={2}>
                    {active.data.category}
                  </Descriptions.Item>
                  <Descriptions.Item label="当前异常">{active.data.issueReason}</Descriptions.Item>
                  <Descriptions.Item label="认定金额(元)">
                    {decimal(active.data.recognizedAmountYuan)}
                  </Descriptions.Item>
                </Descriptions>
                <FormSection title="合同编号">
                  <Input
                    data-testid="governance-contract-input"
                    aria-label="合同编号"
                    value={contractInput}
                    onChange={(e) => setContractInput(e.target.value)}
                  />
                </FormSection>
                <FormSection title="业务编号">
                  <Input
                    aria-label="业务编号"
                    value={bizNoInput}
                    onChange={(e) => setBizNoInput(e.target.value)}
                    data-testid="governance-bizno-input"
                    placeholder="请输入业务编号"
                  />
                </FormSection>
              </>
            )}

            {active.kind === 'MISSING_PROVINCE' && (
              <>
                <Alert
                  type="info"
                  showIcon
                  title={active.data.skippedReason}
                  description="补录归属省分后一键触发回填重算，系统将复查该项是否仍需处理。"
                />
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="计收单号">
                    {active.data.revenueEntryId}
                  </Descriptions.Item>
                  <Descriptions.Item label="编号">{active.data.refNo}</Descriptions.Item>
                  <Descriptions.Item label="三化分类" span={2}>
                    {active.data.category}
                  </Descriptions.Item>
                  <Descriptions.Item label="原归属省分" span={2}>
                    {active.data.province ?? '—'}
                  </Descriptions.Item>
                </Descriptions>
                <FormSection title="选择补录归属省分（守住 province_id NOT NULL）">
                  <Select
                    style={{ width: '100%' }}
                    placeholder="请选择归属省分"
                    value={provinceInput}
                    onChange={setProvinceInput}
                    data-testid="governance-province-select"
                    options={reference.provinces.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </FormSection>
              </>
            )}

            {active.kind === 'ATTRIBUTION_CONFLICT' && (
              <>
                <Alert
                  type="warning"
                  showIcon
                  title="当前正式项目存在跨省有效计收明细"
                  description="人工确认目标归属省分并解除冲突标记后将记录确认基线；若后续再新增其他省分有效计收，仍将重新触发冲突预警。"
                />
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="正式项目" span={2}>
                    {active.data.projectName}（{active.data.refNo}）
                  </Descriptions.Item>
                  <Descriptions.Item label="当前归属省分">
                    {active.data.currentProvince}
                  </Descriptions.Item>
                  <Descriptions.Item label="涉及省分">
                    {active.data.distinctProvinces.join('、')}
                  </Descriptions.Item>
                </Descriptions>
                <FormSection title="异省有效计收明细">
                  <Table
                    size="small"
                    rowKey="entryId"
                    pagination={false}
                    dataSource={active.data.entries}
                    columns={[
                      { title: '计收单号', dataIndex: 'entryId', width: 140 },
                      { title: '账期', dataIndex: 'feeMonth', width: 85 },
                      { title: '计收归属省分', dataIndex: 'province', width: 105 },
                      { title: '三化分类', dataIndex: 'category', ellipsis: true },
                      {
                        title: '认定金额(元)',
                        dataIndex: 'recognizedAmountYuan',
                        align: 'right',
                        render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
                      },
                    ]}
                  />
                </FormSection>
                <FormSection title="人工确认目标归属省分">
                  <Select
                    style={{ width: '100%' }}
                    value={provinceInput}
                    onChange={setProvinceInput}
                    data-testid="governance-conflict-province-select"
                    options={reference.provinces.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </FormSection>
              </>
            )}

            {active.kind === 'NEGATIVE_NET' && (
              <>
                <Alert
                  type="error"
                  showIcon
                  title={`当前项目净计收为 ${decimal(active.data.revenueTotal)} 万元（< 0），五态处于「计收异常」`}
                  description="可点击下方计收单号直达原计收页面核查冲销记录；修正后点击「触发幂等重算」，净额恢复 ≥ 0 即自动退出「计收异常」并消警。"
                />
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="正式项目" span={2}>
                    {active.data.projectName}（{active.data.refNo}）
                  </Descriptions.Item>
                  <Descriptions.Item label="归属省分">{active.data.province}</Descriptions.Item>
                  <Descriptions.Item label="合同总额(万)">
                    {amount(active.data.contractAmount)}
                  </Descriptions.Item>
                </Descriptions>
                <FormSection title="正负冲销计收明细">
                  <Table
                    size="small"
                    rowKey="entryId"
                    pagination={false}
                    dataSource={active.data.entries}
                    columns={[
                      {
                        title: '计收单号',
                        dataIndex: 'entryId',
                        width: 145,
                        render: (id: string) => (
                          <Button
                            type="link"
                            size="small"
                            style={{ paddingInline: 0 }}
                            disabled={!hasPermission('revenue:view')}
                            data-testid="governance-revenue-detail-btn"
                            onClick={() => navigate(`/revenue/${id}`)}
                          >
                            {id}
                          </Button>
                        ),
                      },
                      { title: '账期', dataIndex: 'feeMonth', width: 85 },
                      { title: '三化分类', dataIndex: 'category', width: 85 },
                      { title: '合同编号', dataIndex: 'contractNo', ellipsis: true },
                      {
                        title: '认定金额(元)',
                        dataIndex: 'recognizedAmountYuan',
                        align: 'right',
                        render: (v: string) => (
                          <Typography.Text
                            className="tabular-nums"
                            type={v.startsWith('-') ? 'danger' : undefined}
                          >
                            {decimal(v)}
                          </Typography.Text>
                        ),
                      },
                    ]}
                  />
                </FormSection>
              </>
            )}
          </Space>
        )}
      </DetailDrawerShell>
    </LedgerPageShell>
  );
}
