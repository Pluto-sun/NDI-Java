import { useLedgerRevision } from '../../shared/ui/ledgerRefresh';
import { ResizableTable } from '../../shared/list-columns/ResizableTable';
import { DeleteFilteredProjects } from './DeleteFilteredProjects';
import { mayDeleteFiltered } from './deletion';
import { downloadBlob } from '../../shared/util/downloadAttachment';
import { useRef } from 'react';
import { useFormalReference } from './useFormalReference';
import {
  ExportOutlined,
  HistoryOutlined,
  MergeCellsOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { App, Button, Form, Space, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { ActionButton, ActionLink } from '../../shared/ui/ActionButton';
import { ColumnExportModal } from '../../shared/ui/ColumnExportModal';
import {
  ColumnSettingsPopover,
  useTableColumnPreferences,
} from '../../shared/ui/ColumnSettingsPopover';
import { ListSortingControl } from '../../shared/list-columns/ListSortingControl';
import { useTableHeaderSort } from '../../shared/list-columns/useTableHeaderSort';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { KpiStrip, type KpiMetricItem } from '../../shared/ui/KpiStrip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import { FormalProjectMergeDrawer } from './FormalProjectMergeDrawer';
import { useFormalProjectColumns, type FormalColumn } from './FormalProjectColumns';
import type { LedgerRules } from '../../shared/ui/ledgerState';
import { formatWan } from '../../shared/ui/format';
import {
  formalProductFilterOptions,
  formalProductFilters,
  revenueStatuses,
  type FormalProductFilter,
  type FormalProjectFilter,
  type FormalProjectItem,
  type FormalProjectNationalKpi,
} from './types';
import { stripNumber } from '../../shared/contractNumber';
import { formalApi } from './api';

const year = String(new Date().getFullYear());
const years = Array.from({ length: 30 }, (_, index) => String(Number(year) + 1 - index));
const LEDGER_RULES: LedgerRules = {
  keyword: 'text',
  numberStatus: ['CONTRACT', 'BIZ_FALLBACK'],
  revenueStatus: revenueStatuses,
  products: formalProductFilters,
  attributionConflict: ['true', 'false'],
  signYear: years,
  revenueYear: years,
  province: 'text',
  industry: 'text',
  benchmark: ['true', 'false'],
  sortField: 'text',
  sortDirection: ['asc', 'desc', 'ASC', 'DESC'],
};

export function FormalProjectsPage({
  userId,
  isBypass,
  isAdmin,
}: {
  userId: string;
  isBypass: boolean;
  isAdmin: boolean;
}) {
  const reference = useFormalReference();
  const { message, modal } = App.useApp();
  const ledgerRevision = useLedgerRevision();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filterForm] = Form.useForm<Record<string, unknown>>();
  const { hasPermission } = usePermissions();

  const page = Math.max(0, Number.parseInt(searchParams.get('page') ?? '0', 10) || 0);
  const size = [20, 50, 100].includes(Number(searchParams.get('size')))
    ? Number(searchParams.get('size'))
    : 20;
  const [total, setTotal] = useState(0);
  const generation = useRef(0);
  const canSubmit = isBypass || hasPermission('approvals:view');
  const canCreate = canSubmit && hasPermission('projects:create');
  const canImport = canSubmit && hasPermission('projects:import');
  const canMerge = canSubmit && hasPermission('projects.merges:edit');
  const canViewMerges = hasPermission('projects.merges:view');
  const canViewGovernance = hasPermission('projects.governance:view');
  const canExport = hasPermission('projects:export');
  const canDelete = hasPermission('projects:delete');

  const [kpi, setKpi] = useState<FormalProjectNationalKpi | null>(null);
  const [rows, setRows] = useState<FormalProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [mergeRows, setMergeRows] = useState<FormalProjectItem[]>([]);
  const mergeSources = useMemo(() => mergeRows.slice(1), [mergeRows]);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState('');

  const filter = useMemo<FormalProjectFilter>(
    () => ({
      numberStatus: (['CONTRACT', 'BIZ_FALLBACK'] as const).find(
        (s) => s === searchParams.get('numberStatus'),
      ),
      keyword: stripNumber(searchParams.get('keyword')),
      revenueStatus: revenueStatuses.find((status) => status === searchParams.get('revenueStatus')),
      products: searchParams
        .getAll('products')
        .flatMap((v) => v.split(','))
        .map((v) => v.trim())
        .filter((v): v is FormalProductFilter =>
          (formalProductFilters as readonly string[]).includes(v),
        )
        .filter((v, idx, arr) => arr.indexOf(v) === idx),
      attributionConflict: (['true', 'false'] as const).find(
        (value) => value === searchParams.get('attributionConflict'),
      ),
      signYear: searchParams.get('signYear') ?? '',
      revenueYear: searchParams.get('revenueYear') ?? '',
      province: searchParams.get('province') ?? '',
      industry: searchParams.get('industry') ?? '',
      benchmark: searchParams.get('benchmark') ?? '',
      sortField: searchParams.get('sortField') ?? '',
      sortDirection: searchParams.get('sortDirection') ?? '',
    }),
    [searchParams],
  );

  const loadData = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    try {
      const [kpiRes, listRes] = await Promise.all([
        formalApi.getNationalKpis(),
        formalApi.list(filter, page, size),
      ]);
      if (current !== generation.current) return;
      setKpi(kpiRes);
      setTotal(listRes.totalElements);
      setSelectedKeys((keys) =>
        keys.filter((key) => listRes.items.some((row) => row.id === key && !row.pendingApproval)),
      );
      setRows(listRes.items);
    } catch (e) {
      if (current === generation.current) {
        setKpi(null);
        setRows([]);
        setTotal(0);
        message.error((e as Error).message);
      }
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [filter, page, size, message]);

  useEffect(() => {
    filterForm.setFieldsValue(filter as Record<string, unknown>);
  }, [filterForm, filter]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
      generation.current++;
    };
  }, [loadData, ledgerRevision]);

  const kpiItems = useMemo<KpiMetricItem[]>(() => {
    if (!kpi) return [];
    const pb = kpi.productBreakdown;
    return [
      {
        label: `${kpi.year}年全国签约项目数`,
        value: String(kpi.projectCount),
        unit: '个',
        badge: '全国有效',
        breakdown: '仅校验正式项目列表查看权',
      },
      {
        label: '合同签约总额',
        value: formatWan(kpi.contractTotal),
        unit: '万元',
        breakdown: '合同编号全量汇总',
      },
      {
        label: '四类产品签约额合计',
        value: formatWan(kpi.fourProductTotal),
        unit: '万元',
        highlight: true,
        breakdown: `专网 ${formatWan(pb.net5g)} · 格物 ${formatWan(pb.gewu)} · 大数据 ${formatWan(pb.bigData)} · 万悟 ${formatWan(pb.wangwu)}`,
      },
      {
        label: '当年累计计收 / 完成率',
        value: formatWan(kpi.revenueTotal),
        unit: `万元 (${kpi.completionRate == null ? '—' : (100 * kpi.completionRate).toFixed(1) + '%'})`,
        breakdown: '分母为四类产品签约总额',
      },
    ];
  }, [kpi]);

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        label: '关键词',
        type: 'input',
        placeholder: '项目名称 / 合同编号 / 客户',
      },
      {
        name: 'numberStatus',
        type: 'select',
        label: '编号状态',
        placeholder: '全部',
        'data-testid': 'formal-project-number-status-filter',
        options: [
          { value: 'CONTRACT', label: '正式合同号' },
          { value: 'BIZ_FALLBACK', label: '业务编号兜底' },
        ],
      },
      {
        name: 'revenueStatus',
        label: '计收状态',
        type: 'select',
        placeholder: '全部状态',
        'data-testid': 'formal-project-revenue-status-filter',
        options: revenueStatuses.map((value) => ({ value, label: value })),
      },
      {
        name: 'products',
        label: '所属产品',
        type: 'select',
        multiple: true,
        allowClear: true,
        placeholder: '全部产品',
        'data-testid': 'formal-project-products-filter',
        options: formalProductFilterOptions,
      },
      {
        name: 'attributionConflict',
        label: '归属冲突',
        type: 'select',
        'data-testid': 'formal-project-conflict-filter',
        placeholder: '全部',
        options: [
          { value: 'true', label: '有冲突' },
          { value: 'false', label: '无冲突' },
        ],
      },
      {
        name: 'signYear',
        label: '签约年份',
        type: 'select',
        placeholder: '全部年份',
        options: years.map((value) => ({ value, label: value + '年' })),
      },
      {
        name: 'province',
        label: '归属省分',
        type: 'select',
        placeholder: '全部省分',
        options: reference.provinces.map((p) => ({ value: p.id, label: p.name })),
      },
      {
        name: 'revenueYear',
        label: '计收年份',
        type: 'select',
        placeholder: '全部年份',
        options: years.map((value) => ({ value, label: value + '年' })),
      },
      {
        name: 'industry',
        label: '客户行业',
        type: 'select',
        placeholder: '全部行业',
        options: Object.entries(reference.industries).map(([value, label]) => ({
          value,
          label: value + ' ' + label,
        })),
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
    ],
    [reference],
  );

  const handleSearch = (values: Record<string, unknown>) => {
    const merged = { ...filterForm.getFieldsValue(true), ...values };
    const next = new URLSearchParams();
    Object.entries(merged).forEach(([k, v]) => {
      if (Array.isArray(v)) {
        const seen = new Set<string>();
        v.forEach((item) => {
          if (typeof item === 'string' && item.trim() && !seen.has(item.trim())) {
            seen.add(item.trim());
            next.append(k, item.trim());
          }
        });
      } else if (typeof v === 'string' && stripNumber(v)) {
        next.set(k, stripNumber(v));
      }
    });
    const currentSortField = searchParams.get('sortField');
    const currentSortDirection = searchParams.get('sortDirection');
    if (currentSortField) {
      next.set('sortField', currentSortField);
      if (currentSortDirection) next.set('sortDirection', currentSortDirection);
    }
    setSearchParams(next);
  };

  const handleReset = () => {
    setSearchParams(new URLSearchParams());
  };

  const handleBatchDelete = () => {
    const selection = rows.filter((r) => selectedKeys.includes(r.id));
    if (!selection.length || selection.length !== selectedKeys.length) return;
    modal.confirm({
      title: '确认批量软删',
      content: isBypass
        ? `将软删选中的 ${selection.length} 个正式项目并记审计。`
        : `将提交 1 张审批单，待审期间锁定选中的 ${selection.length} 个正式项目。`,
      okText: isBypass ? '确认软删' : '提交审批',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const result = await formalApi.batchSoftDelete(selection);
          message.success(
            result.status === 'PENDING'
              ? '已提交 1 张批量软删审批单'
              : `已软删 ${result.affected} 个正式项目`,
          );
          if (result.status === 'APPLIED' && page > 0 && total - result.affected <= page * size) {
            const next = new URLSearchParams(searchParams);
            next.set('page', String(Math.max(0, Math.ceil((total - result.affected) / size) - 1)));
            setSearchParams(next, { replace: true });
          } else await loadData();
        } catch (e) {
          message.error((e as Error).message);
          throw e;
        }
      },
    });
  };

  const handleDetail = useCallback(
    (record: FormalProjectItem) =>
      navigate({ pathname: `/projects/${record.id}`, search: location.search }),
    [navigate, location.search],
  );
  const handleEdit = useCallback(
    (record: FormalProjectItem) =>
      navigate({
        pathname: '/projects/new',
        search: `${location.search}${location.search ? '&' : '?'}edit=${record.id}`,
      }),
    [navigate, location.search],
  );

  const allColumns = useFormalProjectColumns({
    canSubmit,
    onDetail: handleDetail,
    onEdit: handleEdit,
  });

  const businessColumns = useMemo(
    () => allColumns.filter((c) => c.key !== 'actions'),
    [allColumns],
  );
  const columnFields = useMemo(
    () => businessColumns.map((c) => ({ id: c.key, label: c.titleText })),
    [businessColumns],
  );
  const colPrefs = useTableColumnPreferences({
    list: 'FORMAL_PROJECTS',
    accountId: userId,
    fields: columnFields,
  });
  const headerSort = useTableHeaderSort<FormalProjectItem>({
    sortableFields: colPrefs.data?.sortableFields,
  });

  const visibleColumns = useMemo(() => {
    const map = new Map(allColumns.map((c) => [c.key, c]));
    const ordered: FormalColumn[] = colPrefs.visibleIds.flatMap((id) => {
      const col = map.get(id);
      if (!col) return [];
      return [
        {
          ...col,
          ...headerSort.getColumnSortProps(id),
          fixed: colPrefs.fixed.includes(id) ? ('left' as const) : undefined,
          onHeaderCell: () =>
            ({
              'data-column-id': id,
              'aria-label': col.titleText,
            }) as React.ThHTMLAttributes<HTMLTableCellElement>,
        },
      ];
    });
    const actionCol = map.get('actions');
    if (actionCol) ordered.push(actionCol);
    return ordered;
  }, [allColumns, colPrefs.visibleIds, colPrefs.fixed, headerSort.getColumnSortProps]);

  const selectedRows = useMemo(
    () => rows.filter((r) => selectedKeys.includes(r.id)),
    [rows, selectedKeys],
  );

  // 严格遵循全站按钮主次规范：导出/快捷跳转灰描边，导入/新建红描边，严禁把新建做成实心红
  const headerExtra = (
    <Space orientation="horizontal" size={8} wrap>
      {canViewMerges && (
        <ActionButton
          kind="secondary"
          icon={<HistoryOutlined aria-hidden="true" />}
          data-testid="formal-projects-merges-link"
          onClick={() => navigate('/projects/merges')}
        >
          合并记录
        </ActionButton>
      )}
      {canViewGovernance && (
        <ActionButton
          kind="secondary"
          icon={<ToolOutlined aria-hidden="true" />}
          data-testid="formal-projects-governance-link"
          onClick={() => navigate('/projects/governance')}
        >
          异常计收治理
        </ActionButton>
      )}
      {canExport && (
        <ActionButton
          kind="export"
          aria-label="导出"
          icon={<ExportOutlined aria-hidden="true" />}
          data-testid="formal-projects-export-btn"
          disabled={!colPrefs.ready || exportBusy || loading || !!colPrefs.error}
          onClick={() => {
            setExportError('');
            setExportOpen(true);
          }}
        >
          导出
        </ActionButton>
      )}
      {canImport && (
        <ActionLink kind="import" to={{ pathname: '/projects/import', search: location.search }}>
          项目导入
        </ActionLink>
      )}
      {canCreate && (
        <ActionLink
          kind="create"
          to={{ pathname: '/projects/new', search: location.search }}
          data-testid="formal-projects-create-link"
        >
          新建项目
        </ActionLink>
      )}
    </Space>
  );

  return (
    <LedgerPageShell
      data-testid="formal-projects-page"
      title="项目列表"
      subtitle="正式项目台账 · 登录后默认首页 · 双归属与防双算"
      headerExtra={headerExtra}
      kpis={<KpiStrip ariaLabel="全国正式项目当年汇总KPI" items={kpiItems} />}
      filters={
        <FilterForm
          form={filterForm}
          items={filterItems}
          initialValues={filter as Record<string, unknown>}
          onSearch={handleSearch}
          onReset={handleReset}
          loading={loading}
          defaultVisibleCount={4}
        />
      }
      selectionAlert={
        (canDelete || canMerge) && selectedKeys.length > 0
          ? {
              count: selectedKeys.length,
              onClear: () => setSelectedKeys([]),
              actions: (
                <Space size={8} wrap>
                  {canMerge && (
                    <ActionButton
                      kind="create"
                      size="small"
                      icon={<MergeCellsOutlined />}
                      disabled={
                        selectedRows.length < 2 ||
                        selectedRows.length > 21 ||
                        selectedRows.some((r) => !r.canEdit || r.pendingApproval)
                      }
                      data-testid="formal-projects-merge-btn"
                      onClick={() => setMergeRows(selectedRows)}
                    >
                      {selectedRows.length >= 2 && selectedRows.length <= 21
                        ? '合并项目（' + selectedRows.length + '条）'
                        : '合并项目（请勾选2至21条）'}
                    </ActionButton>
                  )}
                  {canDelete && (
                    <ActionButton
                      kind="danger"
                      size="small"
                      disabled={selectedRows.some((r) => r.revenueStatus === '计收完成')}
                      onClick={() => void handleBatchDelete()}
                    >
                      {isBypass ? '批量软删（免审直通）' : '提交批量软删审批（第6组）'}
                    </ActionButton>
                  )}
                </Space>
              ),
            }
          : null
      }
      toolbar={
        <>
          <Space size={10} wrap>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              共 <strong className="tabular-nums">{total}</strong> 条正式项目
            </Typography.Text>
            {mayDeleteFiltered(isAdmin, hasPermission('projects:view'), canDelete) && (
              <DeleteFilteredProjects
                key={userId + ':' + searchParams.toString()}
                filter={filter}
                fields={filterItems}
                disabled={loading}
                onDeleted={(count) => {
                  void message.success('已软删 ' + count + ' 条正式项目');
                  setSelectedKeys([]);
                  if (!page) return void loadData();
                  const next = new URLSearchParams(searchParams);
                  next.delete('page');
                  setSearchParams(next, { replace: true });
                }}
              />
            )}
            <LedgerViewTools
              accountId={userId}
              route="/projects"
              query={searchParams.toString()}
              rules={LEDGER_RULES}
              onChange={(next) => setSearchParams(next)}
            />
          </Space>
          <Space size={8} align="center">
            {colPrefs.data && (
              <ListSortingControl
                fields={columnFields}
                config={colPrefs.data}
                list="FORMAL_PROJECTS"
              />
            )}
            {colPrefs.error && (
              <Button data-testid="formal-columns-retry" onClick={() => void colPrefs.refresh()}>
                重试加载列设置
              </Button>
            )}
            <ColumnSettingsPopover
              disabled={!colPrefs.ready}
              ids={colPrefs.ids}
              fixed={colPrefs.fixed}
              locked={colPrefs.locked}
              defaultHidden={colPrefs.defaultHidden}
              movable={colPrefs.movable}
              defaultOrder={colPrefs.defaultOrder}
              shown={colPrefs.shown}
              preferences={colPrefs.preferences}
              lookup={colPrefs.lookup}
              onSave={colPrefs.save}
            />
          </Space>
        </>
      }
      pagination={
        <LedgerPagination
          label="正式项目列表"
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
      <ResizableTable<FormalProjectItem>
        binding={colPrefs}
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={visibleColumns}
        onChange={headerSort.handleTableChange}
        pagination={false}
        data-testid="formal-project-table"
        scroll={{ x: 'max-content' }}
        rowSelection={
          canDelete || canMerge
            ? {
                selectedRowKeys: selectedKeys,
                onChange: (keys) => setSelectedKeys(keys.map(String)),
                getCheckboxProps: (record) => ({
                  disabled: !canSubmit || record.pendingApproval,
                }),
              }
            : undefined
        }
      />
      <FormalProjectMergeDrawer
        open={!!mergeRows.length}
        isBypass={isBypass}
        initialTarget={mergeRows[0] ?? null}
        initialSources={mergeSources}
        onClose={() => setMergeRows([])}
        onSubmitted={() => {
          setSelectedKeys([]);
          void loadData();
        }}
      />
      <ColumnExportModal
        open={exportOpen}
        title="导出配置 · 正式项目"
        loading={!colPrefs.ready}
        columns={allColumns
          .filter((col) => col.key !== 'actions' && colPrefs.ids.includes(col.key))
          .map((col) => ({
            id: col.key,
            label: col.titleText,
            lockedHidden: colPrefs.adminHidden.includes(col.key),
          }))}
        visibleColumnIds={visibleColumns
          .filter((col) => col.key !== 'actions')
          .map((col) => col.key)}
        defaultColumnIds={colPrefs.defaultOrder}
        submitting={exportBusy}
        error={exportError}

        data-testid="formal-projects-export-modal"
        onCancel={() => {
          setExportOpen(false);
          setExportError('');
        }}
        onConfirm={async (selectedFields, format) => {
          setExportBusy(true);
          setExportError('');
          try {
            const blob = await formalApi.export(filter, selectedFields, format);
            downloadBlob(blob, '正式项目.' + format);
            setExportOpen(false);
          } catch (e) {
            const msg = e instanceof Error ? e.message : '导出失败，请重试';
            setExportError(msg);
            message.error(msg);
          } finally {
            setExportBusy(false);
          }
        }}
      />
    </LedgerPageShell>
  );
}
