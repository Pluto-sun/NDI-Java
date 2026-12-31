import { ResizableTable } from '../../shared/list-columns/ResizableTable';
import { HistoryOutlined } from '@ant-design/icons';
import { Button, Form, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import {
  ColumnSettingsPopover,
  useTableColumnPreferences,
} from '../../shared/ui/ColumnSettingsPopover';
import { ListSortingControl } from '../../shared/list-columns/ListSortingControl';
import { useTableHeaderSort } from '../../shared/list-columns/useTableHeaderSort';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { StatusTabs } from '../../shared/ui/StatusTabs';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { dateTime } from '../../shared/ui/format';
import { usePagedList } from '../../shared/api/usePagedList';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { benchmarksApi } from './api';
import type { BenchmarkAuditLog, BenchmarkEntityType, BenchmarkRow } from './types';

const BENCHMARK_COLUMN_FIELDS = [
  { id: 'entityType', label: '对象类型' },
  { id: 'name', label: '项目 / 商机名称' },
  { id: 'refOrStage', label: '合同编号或阶段' },
  { id: 'province', label: '归属省分' },
  { id: 'customerName', label: '客户名称' },
  { id: 'benchmark', label: '是否标杆项目' },
  { id: 'updatedAt', label: '更新时间' },
];

const rowKey = (row: BenchmarkRow) => row.entityType + ':' + row.id;
export function BenchmarksPage({ accountId = 'current' }: { accountId?: string }) {
  const [form] = Form.useForm();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('benchmarks:edit');
  const [entityType, setEntityType] = useState<'ALL' | BenchmarkEntityType>('ALL');
  const [filter, setFilter] = useState<Record<string, unknown>>({});
  const [selected, setSelected] = useState<BenchmarkRow[]>([]);
  const [auditOpen, setAuditOpen] = useState(false);
  const colPrefs = useTableColumnPreferences({
    list: 'BENCHMARKS',
    accountId,
    fields: BENCHMARK_COLUMN_FIELDS,
  });
  const headerSort = useTableHeaderSort<BenchmarkRow>({
    sortableFields: colPrefs.data?.sortableFields,
    onSortApplied: () => setSelected([]),
  });
  const { result, rows, loading, saving, search, mutate, pagination } = usePagedList(
    benchmarksApi.list,
    true,
    {
      sortField: headerSort.sortField,
      sortDirection: headerSort.sortDirection,
    },
  );
  const provinceOptions = result?.provinceOptions;
  useEffect(() => {
    if (loading) return;
    const allowed = (id: unknown) => provinceOptions?.some((option) => option.value === id);
    if (form.getFieldValue('provinceId') && !allowed(form.getFieldValue('provinceId'))) {
      form.resetFields(['provinceId']);
    }
    if (filter.provinceId && !allowed(filter.provinceId)) {
      setFilter({ ...filter, provinceId: undefined });
    }
  }, [loading, provinceOptions, filter, form]);
  const audit = usePagedList(benchmarksApi.audit, auditOpen);
  function apply(values: Record<string, unknown>, kind = entityType) {
    setSelected([]);
    setFilter(values);
    setEntityType(kind);
    search({ ...values, entityType: kind === 'ALL' ? undefined : kind });
  }
  function handleAssign(targets: BenchmarkRow[], value: boolean) {
    if (!canEdit || !targets.length) return;
    setSelected([]);
    return mutate(async () => {
      const { affected, skipped } = await benchmarksApi.assign(targets, value);
      if (auditOpen) audit.refresh();
      return `已${value ? '设为' : '取消'}标杆项目 ${affected} 项，跳过 ${skipped} 项`;
    });
  }

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        label: '名称 / 编号',
        type: 'input',
        placeholder: '项目或商机名称、合同编号',
      },
      {
        name: 'provinceId',
        label: '归属省分',
        type: 'select',
        placeholder: '全部省分',
        options: provinceOptions ?? [],
      },
      {
        name: 'benchmark',
        label: '标杆状态',
        type: 'select',
        placeholder: '全部',
        options: [
          { value: 'true', label: '是（标杆）' },
          { value: 'false', label: '否' },
        ],
      },
    ],
    [provinceOptions],
  );

  const allColumns: (ColumnsType<BenchmarkRow>[number] & { key: string; titleText: string })[] =
    useMemo(
      () => [
        {
          key: 'entityType',
          titleText: '对象类型',
          title: '对象类型',
          dataIndex: 'entityType',
          width: 96,
          render: (t: BenchmarkEntityType) => (
            <Tag color={t === 'FORMAL' ? 'blue' : 'default'} style={{ marginInlineEnd: 0 }}>
              {t === 'FORMAL' ? '正式项目' : '商机'}
            </Tag>
          ),
        },
        {
          key: 'name',
          titleText: '项目 / 商机名称',
          title: '项目 / 商机名称',
          dataIndex: 'name',
          width: 280,
          ellipsis: true,
        },
        {
          key: 'refOrStage',
          titleText: '合同编号或阶段',
          title: '合同编号或阶段',
          dataIndex: 'refOrStage',
          width: 155,
        },
        {
          key: 'province',
          titleText: '归属省分',
          title: '归属省分',
          dataIndex: 'province',
          width: 95,
        },
        {
          key: 'customerName',
          titleText: '客户名称',
          title: '客户名称',
          dataIndex: 'customerName',
          width: 200,
          ellipsis: true,
        },
        {
          key: 'benchmark',
          titleText: '是否标杆项目',
          title: '是否标杆项目',
          dataIndex: 'benchmark',
          width: 100,
          render: (val: boolean) =>
            val ? (
              <Tag color="red" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
                标杆
              </Tag>
            ) : (
              <Tag
                color="default"
                style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}
              >
                否
              </Tag>
            ),
        },
        {
          key: 'updatedAt',
          titleText: '更新时间',
          title: '更新时间',
          dataIndex: 'updatedAt',
          width: 164,
          render: (val: string | null | undefined) => (
            <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
              {dateTime(val, 'Asia/Shanghai')}
            </span>
          ),
        },
        {
          key: 'actions',
          titleText: '操作',
          title: '操作',
          width: 116,
          fixed: 'right',
          render: (_: unknown, r: BenchmarkRow) => (
            <TableActionCell
              items={[
                {
                  key: 'toggle',
                  hidden: !canEdit,
                  disabled: saving,
                  label: r.benchmark ? '取消标杆' : '设为标杆',
                  onClick: () => void handleAssign([r], !r.benchmark),
                },
              ]}
            />
          ),
        },
      ],
      [canEdit, saving],
    );

  const columns = useMemo<ColumnsType<BenchmarkRow>>(() => {
    const map = new Map(allColumns.map((c) => [c.key, c]));
    const ordered: ColumnsType<BenchmarkRow> = colPrefs.visibleIds.flatMap((id) => {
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

  return (
    <LedgerPageShell
      title="标杆项目分配"
      subtitle="独立权限收口 · 默认仅集团审核员与系统管理员可见 · 商机与正式项目转项后各自独立维护"
      headerExtra={
        <Button
          icon={<HistoryOutlined />}
          onClick={() => {
            audit.pagination.onPageChange(0);
            setAuditOpen(true);
          }}
        >
          变更审计记录
        </Button>
      }
      filters={
        <FilterForm
          form={form}
          items={filterItems}
          onSearch={(v) => apply(v)}
          onReset={() => apply({})}
          loading={loading}
          defaultVisibleCount={4}
        />
      }
      selectionAlert={
        canEdit && selected.length > 0
          ? {
              count: selected.length,
              onClear: () => setSelected([]),
              actions: (
                <Space size={8}>
                  <Button
                    size="small"
                    type="primary"
                    disabled={saving}
                    onClick={() => void handleAssign(selected, true)}
                  >
                    批量设为标杆
                  </Button>
                  <Button
                    size="small"
                    disabled={saving}
                    onClick={() => void handleAssign(selected, false)}
                  >
                    批量取消标杆
                  </Button>
                </Space>
              ),
            }
          : null
      }
      toolbar={
        <>
          <StatusTabs
            label="标杆对象分类"
            activeKey={entityType}
            items={[
              { key: 'ALL', label: '全部对象' },
              { key: 'FORMAL', label: '正式项目' },
              { key: 'OPPORTUNITY', label: '商机' },
            ]}
            onChange={(key) => apply(filter, key as 'ALL' | BenchmarkEntityType)}
          />
          <Space size={10} align="center">
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              共 <strong className="tabular-nums">{pagination.totalElements}</strong> 条记录
            </Typography.Text>
            {colPrefs.data && (
              <ListSortingControl
                fields={BENCHMARK_COLUMN_FIELDS}
                config={colPrefs.data}
                list="BENCHMARKS"
              />
            )}
            {colPrefs.error && (
              <Button data-testid="benchmark-columns-retry" onClick={() => void colPrefs.refresh()}>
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
          label="标杆项目分配"
          {...pagination}
          onPageChange={(n) => {
            setSelected([]);
            pagination.onPageChange(n);
          }}
          onSizeChange={(n) => {
            setSelected([]);
            pagination.onSizeChange(n);
          }}
        />
      }
      overlays={
        <DetailDrawer
          open={auditOpen}
          size={680}
          title="标杆项目分配审计记录"
          onClose={() => setAuditOpen(false)}
          footer={<Button onClick={() => setAuditOpen(false)}>关闭</Button>}
        >
          <Table<BenchmarkAuditLog>
            rowKey="id"
            size="small"
            pagination={{
              current: audit.pagination.page + 1,
              total: audit.pagination.totalElements,
              pageSize: audit.pagination.pageSize,
              showSizeChanger: false,
              onChange: (next) => audit.pagination.onPageChange(next - 1),
            }}
            dataSource={audit.rows}
            loading={audit.loading}
            columns={[
              { title: '操作时间', dataIndex: 'time', width: 140 },
              { title: '操作人', dataIndex: 'actor', width: 95 },
              { title: '变更对象', dataIndex: 'target', ellipsis: true },
              {
                title: '变更内容',
                dataIndex: 'change',
                width: 150,
                render: (text: string) => <Tag color="red">{text}</Tag>,
              },
            ]}
          />
        </DetailDrawer>
      }
    >
      <ResizableTable<BenchmarkRow>
        binding={colPrefs}
        rowKey={rowKey}
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        onChange={headerSort.handleTableChange}
        pagination={false}
        scroll={{ x: 1020 }}
        rowSelection={
          canEdit
            ? {
                selectedRowKeys: selected.map(rowKey),
                onChange: (_, items) => setSelected(items),
              }
            : undefined
        }
      />
    </LedgerPageShell>
  );
}
