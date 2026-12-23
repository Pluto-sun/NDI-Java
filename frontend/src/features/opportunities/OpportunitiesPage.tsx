import { DownOutlined, ExportOutlined, SettingOutlined, UpOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Checkbox,
  Popover,
  Progress,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { ActionButton, ActionLink } from '../../shared/ui/ActionButton';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { KpiStrip, type KpiMetricItem } from '../../shared/ui/KpiStrip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import { StatusTag } from '../../shared/ui/OverlayShell';
import type { LedgerRules } from '../../shared/ui/ledgerState';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { amount } from '../../shared/ui/format';
import {
  FORMAL_PROJECT_INDUSTRIES,
  FORMAL_PROJECT_PROVINCES,
} from '../formal-projects/formalProjectsMockApi';
import '../projects/projectsLedger.css';
import { ConvertToFormalProjectModal } from './ConvertToFormalProjectModal';
import {
  INDUSTRY_PRODUCT_OPTIONS,
  OPPORTUNITY_CATEGORY_META,
  OPPORTUNITY_STAGES,
  opportunitiesMockApi,
  type OpportunityCategoryCode,
  type OpportunityFilter,
  type OpportunityItem,
  type OpportunityNationalKpi,
  type OpportunityStage,
} from './opportunitiesMockApi';

const STAGE_TONE: Record<OpportunityStage, 'processing' | 'warning' | 'success' | 'default'> = {
  方案交流: 'processing',
  招投标: 'warning',
  已转签约: 'success',
  '已签约（旧）': 'warning',
  已终止: 'default',
};

const STAGE_TAG_COLOR: Record<OpportunityStage, string> = {
  方案交流: 'blue',
  招投标: 'orange',
  已转签约: 'green',
  '已签约（旧）': 'gold',
  已终止: 'default',
};

const CATEGORY_SHORT: Record<OpportunityCategoryCode, string> = {
  NETWORK: '5G',
  GEWU: '格物',
  BIG_DATA: '大数据',
  WANGWU: '万悟',
};

const STAGE_PRODUCTS = [
  { key: 'network', label: '5G工业专网' },
  { key: 'gewu', label: '格物工业互联网平台' },
  { key: 'bigData', label: '工业大数据平台' },
  { key: 'wangwu', label: '万悟工业智能体平台' },
] as const;

const OPP_LEDGER_RULES: LedgerRules = {
  keyword: 'text',
  code: 'text',
  stageMode: ['active', 'all'],
  stage: OPPORTUNITY_STAGES,
  signingSubject: ['PROVINCE_SIGN', 'DS_SIGN'],
  province: 'text',
  city: 'text',
  category: ['NETWORK', 'GEWU', 'BIG_DATA', 'WANGWU'],
  industry: 'text',
  industryProduct: 'text',
  benchmark: ['true', 'false'],
  owner: 'text',
};

export function OpportunitiesPage({ userId }: { userId: string }) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermissions();

  const canCreate = hasPermission('opportunities:create') || hasPermission('projects:create');
  const canImport = hasPermission('opportunities:import') || hasPermission('projects:import');
  const canExport = hasPermission('opportunities:export') || hasPermission('projects:export');
  const canDelete = hasPermission('opportunities:delete') || hasPermission('projects:delete');

  const [kpi, setKpi] = useState<OpportunityNationalKpi | null>(null);
  const [kpisCollapsed, setKpisCollapsed] = useState(true);
  const [rows, setRows] = useState<OpportunityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [converting, setConverting] = useState<OpportunityItem | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);

  const filter = useMemo<OpportunityFilter>(
    () => ({
      keyword: searchParams.get('keyword') ?? '',
      code: searchParams.get('code') ?? '',
      stageMode: searchParams.get('stageMode') === 'all' ? 'all' : 'active',
      stage: searchParams.get('stage') ?? '',
      signingSubject: searchParams.get('signingSubject') ?? '',
      province: searchParams.get('province') ?? '',
      city: searchParams.get('city') ?? '',
      category: searchParams.get('category') ?? '',
      industry: searchParams.get('industry') ?? '',
      industryProduct: searchParams.get('industryProduct') ?? '',
      benchmark: searchParams.get('benchmark') ?? '',
      owner: searchParams.get('owner') ?? '',
    }),
    [searchParams],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // TODO(DEV): 对接迁移后的商机全国 KPI 与列表查询接口 /api/v1/opportunities
      const [kpiRes, listRes] = await Promise.all([
        opportunitiesMockApi.getNationalKpis(),
        opportunitiesMockApi.list(filter),
      ]);
      setKpi(kpiRes);
      setRows(listRes);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const kpiItems = useMemo<KpiMetricItem[]>(() => {
    if (!kpi) return [];
    return [
      {
        label: '当年全国商机数及预计总金额',
        value: kpi.total.count.toLocaleString('zh-CN'),
        unit: '个',
        secondary: amount(kpi.total.amount),
      },
      {
        label: '网络化商机数及预计总金额',
        value: kpi.network.count.toLocaleString('zh-CN'),
        unit: '个',
        secondary: amount(kpi.network.amount),
      },
      {
        label: '数字化商机数及预计总金额',
        value: kpi.digital.count.toLocaleString('zh-CN'),
        unit: '个',
        secondary: amount(kpi.digital.amount),
      },
      {
        label: '智能化商机数及预计总金额',
        value: kpi.intelligent.count.toLocaleString('zh-CN'),
        unit: '个',
        secondary: amount(kpi.intelligent.amount),
      },
    ];
  }, [kpi]);

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        label: '商机名称',
        type: 'input',
        placeholder: '输入商机名称 / 客户名称',
      },
      {
        name: 'stage',
        label: '当前阶段',
        type: 'select',
        placeholder: '默认跟进中',
        options: OPPORTUNITY_STAGES.map((s) => ({ value: s, label: s })),
      },
      {
        name: 'industryProduct',
        label: '行业版产品',
        type: 'select',
        placeholder: '全部行业版',
        options: INDUSTRY_PRODUCT_OPTIONS.map((p) => ({ value: p, label: p })),
      },
      {
        name: 'signingSubject',
        label: '签约主体',
        type: 'select',
        placeholder: '全部主体',
        options: [
          { value: 'PROVINCE_SIGN', label: '省分签约' },
          { value: 'DS_SIGN', label: '数科签约' },
        ],
      },
      {
        name: 'province',
        label: '归属省分',
        type: 'select',
        placeholder: '全部省分',
        options: FORMAL_PROJECT_PROVINCES.map((p) => ({ value: p, label: p })),
      },
      {
        name: 'city',
        label: '归属地市',
        type: 'input',
        placeholder: '输入地市名称',
      },
      {
        name: 'category',
        label: '产品类别',
        type: 'select',
        placeholder: '全部类别',
        options: OPPORTUNITY_CATEGORY_META.map((c) => ({ value: c.code, label: c.label })),
      },
      {
        name: 'code',
        label: '商机编号',
        type: 'input',
        placeholder: '输入商机编号',
      },
      {
        name: 'industry',
        label: '所属行业',
        type: 'select',
        placeholder: '全部行业',
        options: FORMAL_PROJECT_INDUSTRIES.map((i) => ({ value: i, label: i })),
      },
      {
        name: 'benchmark',
        label: '标杆项目',
        type: 'select',
        placeholder: '全部',
        options: [
          { value: 'true', label: '是（标杆）' },
          { value: 'false', label: '否' },
        ],
      },
      {
        name: 'owner',
        label: '商机负责人',
        type: 'input',
        placeholder: '按负责人姓名查找',
      },
    ],
    [],
  );

  const handleSearch = (values: Record<string, unknown>) => {
    const next = new URLSearchParams();
    if (filter.stageMode === 'all') next.set('stageMode', 'all');
    Object.entries(values).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) next.set(k, v.trim());
    });
    setSearchParams(next);
  };

  const handleReset = () => {
    setSearchParams(new URLSearchParams());
  };

  const handleBatchDelete = async () => {
    if (selectedKeys.length === 0) return;
    // TODO(DEV): 对接商机批量删除接口
    await opportunitiesMockApi.batchDelete(selectedKeys);
    message.success(`已批量删除 ${selectedKeys.length} 条商机记录`);
    setSelectedKeys([]);
    await loadData();
  };

  const allColumns: (ColumnsType<OpportunityItem>[number] & {
    key: string;
    titleText: string;
  })[] = useMemo(
    () => [
      {
        key: 'name',
        titleText: '商机名称',
        title: '商机名称',
        dataIndex: 'name',
        width: 260,
        ellipsis: true,
        render: (_: unknown, r: OpportunityItem) => (
          <div style={{ display: 'grid', minWidth: 0 }}>
            <Typography.Text ellipsis={{ tooltip: true }} style={{ maxWidth: '100%' }}>
              {r.name}
            </Typography.Text>
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12 }}
              ellipsis={{ tooltip: true }}
              copyable={{ text: r.code }}
            >
              {r.code}
            </Typography.Text>
          </div>
        ),
      },
      {
        key: 'location',
        titleText: '归属',
        title: '归属',
        width: 135,
        ellipsis: true,
        render: (_: unknown, r: OpportunityItem) =>
          [r.province, r.city].filter(Boolean).join(' / ') || '—',
      },
      {
        key: 'customerName',
        titleText: '客户',
        title: '客户',
        dataIndex: 'customerName',
        width: 170,
        ellipsis: true,
      },
      {
        key: 'stage',
        titleText: '阶段',
        title: '阶段',
        dataIndex: 'stage',
        width: 108,
        render: (stage: OpportunityStage) => (
          <StatusTag tone={STAGE_TONE[stage]}>{stage}</StatusTag>
        ),
      },
      {
        key: 'industryProduct',
        titleText: '行业版产品',
        title: '行业版产品',
        dataIndex: 'industryProduct',
        width: 96,
        render: (val: string) =>
          val ? (
            <Tag style={{ marginInlineEnd: 0 }}>{val}</Tag>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        key: 'categories',
        titleText: '类别',
        title: '类别',
        width: 120,
        ellipsis: true,
        render: (_: unknown, r: OpportunityItem) =>
          r.categories.map((c) => CATEGORY_SHORT[c]).join('、') || '—',
      },
      {
        key: 'signingSubject',
        titleText: '签约主体',
        title: '签约主体',
        dataIndex: 'signingSubject',
        width: 96,
        render: (val: OpportunityItem['signingSubject']) =>
          val === 'DS_SIGN' ? '数科签约' : '省分签约',
      },
      {
        key: 'estAmount',
        titleText: '预计总金额（万元）',
        title: '预计总金额（万元）',
        dataIndex: 'estAmount',
        width: 132,
        align: 'right' as const,
        render: (v: number) => <span className="tabular-nums">{amount(v)}</span>,
      },
      {
        key: 'linkedProjects',
        titleText: '关联正式项目',
        title: '关联正式项目',
        width: 104,
        render: (_: unknown, r: OpportunityItem) =>
          r.linkedProjectIds.length > 0 ? (
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              已转 {r.linkedProjectIds.length} 个
            </Tag>
          ) : (
            <Typography.Text type="secondary">0</Typography.Text>
          ),
      },
      {
        key: 'owners',
        titleText: '商机负责人',
        title: '商机负责人',
        width: 130,
        ellipsis: true,
        render: (_: unknown, r: OpportunityItem) => r.owners.map((p) => p.name).join('；') || '—',
      },
      {
        key: 'attributionMonth',
        titleText: '所属月份',
        title: '所属月份',
        dataIndex: 'attributionMonth',
        width: 96,
        render: (v: string) => <span className="tabular-nums">{v || '—'}</span>,
      },
      {
        key: 'industry',
        titleText: '行业',
        title: '行业',
        dataIndex: 'industry',
        width: 118,
        ellipsis: true,
      },
      {
        key: 'benchmark',
        titleText: '标杆项目',
        title: '标杆项目',
        dataIndex: 'benchmark',
        width: 82,
        render: (val: boolean) =>
          val ? (
            <Tag color="red" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
              标杆
            </Tag>
          ) : (
            <Tag color="default" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
              否
            </Tag>
          ),
      },
      {
        key: 'actions',
        titleText: '操作',
        title: '操作',
        width: 148,
        fixed: 'right' as const,
        render: (_: unknown, r: OpportunityItem) => (
          <TableActionCell
            maxPrimary={2}
            items={[
              {
                key: 'detail',
                label: '详情',
                onClick: () =>
                  navigate({ pathname: `/opportunities/${r.id}`, search: location.search }),
              },
              {
                key: 'convert',
                label: '转正式项目',
                disabled: r.stage === '已终止',
                onClick: () => setConverting(r),
              },
              {
                key: 'edit',
                label: '编辑商机',
                onClick: () =>
                  navigate({
                    pathname: '/opportunities/new',
                    search: `${location.search}${location.search ? '&' : '?'}edit=${r.id}`,
                  }),
              },
            ]}
          />
        ),
      },
    ],
    [location.search, navigate],
  );

  const visibleColumns = useMemo(
    () => allColumns.filter((c) => !hiddenCols.includes(c.key)),
    [allColumns, hiddenCols],
  );

  const pageTotalAmount = useMemo(
    () => rows.reduce((acc, row) => acc + Math.round(row.estAmount * 100), 0) / 100,
    [rows],
  );

  const columnSettingPopover = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 150 }}>
      {allColumns
        .filter((c) => c.key !== 'actions' && c.key !== 'name')
        .map((c) => (
          <Checkbox
            key={c.key}
            checked={!hiddenCols.includes(c.key)}
            onChange={(e) => {
              setHiddenCols((prev) =>
                e.target.checked ? prev.filter((k) => k !== c.key) : [...prev, c.key],
              );
            }}
          >
            {c.titleText}
          </Checkbox>
        ))}
    </div>
  );

  // 按钮主次规范：仅查询实心红，导入/新建红描边，导出灰描边
  const headerExtra = (
    <Space orientation="horizontal" size={8} wrap>
      <ActionButton
        kind="secondary"
        icon={
          kpisCollapsed ? <DownOutlined aria-hidden="true" /> : <UpOutlined aria-hidden="true" />
        }
        aria-expanded={!kpisCollapsed}
        onClick={() => setKpisCollapsed((v) => !v)}
      >
        {kpisCollapsed ? '展开阶段分布' : '收起阶段分布'}
      </ActionButton>
      {canExport && (
        <ActionButton
          kind="export"
          icon={<ExportOutlined aria-hidden="true" />}
          onClick={() => message.info('已按当前条件触发商机列表 CSV 导出（含行业版产品列）')}
        >
          按当前条件导出 CSV
        </ActionButton>
      )}
      {canImport && (
        <ActionLink
          kind="import"
          to={{ pathname: '/opportunities/import', search: location.search }}
        >
          商机导入
        </ActionLink>
      )}
      {canCreate && (
        <ActionLink
          kind="create"
          to={{ pathname: '/opportunities/new', search: location.search }}
          data-testid="opportunities-create-link"
        >
          新建商机
        </ActionLink>
      )}
    </Space>
  );

  return (
    <LedgerPageShell
      className="projects-ledger"
      title="商机列表"
      subtitle="完整继承原项目管理能力 · 移除「待计收」并补「已签约（旧）」 · 新增「行业版产品」"
      headerExtra={headerExtra}
      kpis={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
          <KpiStrip ariaLabel="当年全国商机指标" items={kpiItems} />
          {!kpisCollapsed && kpi && (
            <div className="project-stage-grid" aria-label="商机阶段分布概览">
              {STAGE_PRODUCTS.map((prod) => {
                const prodTotal = kpi.stageRows.reduce((s, r) => s + r[prod.key].amount, 0);
                return (
                  <section key={prod.key} style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>{prod.label}</h3>
                    <Table
                      size="small"
                      rowKey="stage"
                      pagination={false}
                      dataSource={kpi.stageRows.map((r) => {
                        const cell = r[prod.key];
                        return {
                          stage: r.stage,
                          count: cell.count,
                          amount: cell.amount,
                          pct: prodTotal > 0 ? (cell.amount / prodTotal) * 100 : 0,
                        };
                      })}
                      columns={[
                        {
                          title: '阶段',
                          dataIndex: 'stage',
                          render: (s: OpportunityStage) => (
                            <Tag color={STAGE_TAG_COLOR[s]} style={{ marginInlineEnd: 0 }}>
                              {s}
                            </Tag>
                          ),
                        },
                        {
                          title: '商机数',
                          dataIndex: 'count',
                          align: 'right',
                          render: (v: number) => <span className="tabular-nums">{v}</span>,
                        },
                        {
                          title: '金额(万)',
                          dataIndex: 'amount',
                          align: 'right',
                          render: (v: number) => <span className="tabular-nums">{amount(v)}</span>,
                        },
                        {
                          title: '占比',
                          dataIndex: 'pct',
                          width: 92,
                          render: (pct: number) => (
                            <div className="stage-pct">
                              <Progress
                                percent={Math.max(0, Math.min(100, pct))}
                                showInfo={false}
                                size="small"
                                strokeColor="#D61F26"
                                style={{ width: 34, minWidth: 34, margin: 0 }}
                              />
                              <span className="tabular-nums stage-pct-value">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                          ),
                        },
                      ]}
                    />
                  </section>
                );
              })}
            </div>
          )}
        </div>
      }
      filters={
        <FilterForm
          items={filterItems}
          initialValues={filter as Record<string, unknown>}
          onSearch={handleSearch}
          onReset={handleReset}
          loading={loading}
          defaultVisibleCount={4}
        />
      }
      selectionAlert={
        canDelete && selectedKeys.length > 0
          ? {
              count: selectedKeys.length,
              onClear: () => setSelectedKeys([]),
              actions: (
                <ActionButton kind="danger" size="small" onClick={() => void handleBatchDelete()}>
                  批量删除商机
                </ActionButton>
              ),
            }
          : null
      }
      toolbar={
        <>
          <Space size={10} wrap>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              共 <strong className="tabular-nums">{rows.length}</strong> 条商机
            </Typography.Text>
            <LedgerViewTools
              accountId={userId}
              route="/opportunities"
              query={searchParams.toString()}
              rules={OPP_LEDGER_RULES}
              onChange={(next) => setSearchParams(next)}
              onRefresh={() => void loadData()}
              loading={loading}
            />
          </Space>
          <Space size={8} wrap>
            <Segmented
              size="small"
              value={filter.stage ? 'all' : (filter.stageMode ?? 'active')}
              options={[
                { label: '跟进中（方案交流 / 招投标）', value: 'active' },
                { label: '全部阶段', value: 'all' },
              ]}
              onChange={(val) => {
                const next = new URLSearchParams(searchParams);
                next.set('stageMode', String(val));
                next.delete('stage');
                setSearchParams(next);
              }}
            />
            <Popover
              content={columnSettingPopover}
              title="自定义显示列"
              trigger="click"
              placement="bottomRight"
            >
              <Button size="small" icon={<SettingOutlined />}>
                列设置
              </Button>
            </Popover>
          </Space>
        </>
      }
      pagination={
        <LedgerPagination
          label="商机列表"
          page={0}
          pageSize={20}
          totalElements={rows.length}
          onPageChange={() => {
            /* TODO(DEV): 分页联调 */
          }}
          onSizeChange={() => {
            /* TODO(DEV): 页大小联调 */
          }}
        />
      }
      overlays={
        <ConvertToFormalProjectModal opportunity={converting} onClose={() => setConverting(null)} />
      }
    >
      <Table<OpportunityItem>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={visibleColumns}
        pagination={false}
        className="project-list-table"
        scroll={{ x: 1760 }}
        rowSelection={
          canDelete
            ? {
                selectedRowKeys: selectedKeys,
                onChange: (keys) => setSelectedKeys(keys.map(String)),
              }
            : undefined
        }
        summary={
          rows.length > 0
            ? () => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell
                      index={0}
                      colSpan={visibleColumns.length + (canDelete ? 1 : 0)}
                    >
                      <strong className="tabular-nums">
                        本页合计（当前筛选，本页 {rows.length} 条）　预计总金额{' '}
                        {amount(pageTotalAmount)} 万元
                      </strong>
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )
            : undefined
        }
      />
    </LedgerPageShell>
  );
}
