import { ResizableTable } from './ResizableTable';
import { EmptyState } from '../ui/OverlayShell';
import { Button, Empty, Space, Table } from 'antd';
import type { TableColumnsType, TableProps } from 'antd';
import { isValidElement, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useInRouterContext } from 'react-router-dom';
import { Feedback } from '../ui/Feedback';
import type { Field, ListId } from './api';
import { ColumnSettingsPopover } from './ColumnSettingsPopover';
import { ListSortingControl } from './ListSortingControl';
import { maxWidth } from './preferences';
import { useTableColumnPreferences } from './useTableColumnPreferences';
import { useTableHeaderSort, type ColumnSortProps } from './useTableHeaderSort';
import { setActiveTableExportMeta } from './visibleColumnsStore';

export type BusinessColumn<Row> = Field & {
  width: number;
  cell: (row: Row) => ReactNode;
  heading?: ReactNode;
  className?: string;
  cellClassName?: string;
  align?: 'left' | 'right' | 'center';
  title?: (row: Row) => string | undefined;
};

export type PersonalizedTableProps<Row> = {
  list: ListId;
  accountId: string;
  label: string;
  columns: BusinessColumn<Row>[];
  rows: Row[];
  summary?: ReactNode;
  sticky?: boolean;
  fixedLayout?: boolean;
  className?: string;
  scrollClassName?: string;
  scrollLabel: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  selection?: {
    head: ReactNode;
    cell: (row: Row) => ReactNode;
    action?: ReactNode;
    feedback?: ReactNode;
  };
  actions: (row: Row) => ReactNode;
  actionWidth?: 72 | 116 | 148;
  heading?: ReactNode;
  loading?: boolean;
  emptyText?: ReactNode;
  resetEmpty?: () => void;
  'data-testid'?: string;
};

function unwrapTableCell(node: ReactNode): ReactNode {
  if (
    isValidElement<{ children?: ReactNode }>(node) &&
    (node.type === 'th' || node.type === 'td')
  ) {
    return node.props.children;
  }
  return node;
}

type TableHeaderSortBinding<Row> = {
  getColumnSortProps: (columnId: string) => ColumnSortProps;
  handleTableChange?: TableProps<Row>['onChange'];
};

const EMPTY_SORT_PROPS: ColumnSortProps = {};
function noopGetColumnSortProps(): ColumnSortProps {
  return EMPTY_SORT_PROPS;
}

export function PersonalizedTable<Row extends { id: string }>(props: PersonalizedTableProps<Row>) {
  const storageKey = `ndi.list-columns:${props.accountId}:${props.list}`;
  const inRouter = useInRouterContext();
  return inRouter ? (
    <RouterColumnTable key={storageKey} {...props} />
  ) : (
    <StandaloneColumnTable key={storageKey} {...props} />
  );
}

function RouterColumnTable<Row extends { id: string }>(props: PersonalizedTableProps<Row>) {
  const colPrefs = useTableColumnPreferences({
    list: props.list,
    accountId: props.accountId,
    fields: props.columns,
  });
  const headerSort = useTableHeaderSort<Row>({
    sortableFields: colPrefs.data?.sortableFields,
  });
  return <ColumnTable {...props} colPrefs={colPrefs} headerSort={headerSort} />;
}

function StandaloneColumnTable<Row extends { id: string }>(props: PersonalizedTableProps<Row>) {
  const colPrefs = useTableColumnPreferences({
    list: props.list,
    accountId: props.accountId,
    fields: props.columns,
  });
  const noopHeaderSort = useMemo<TableHeaderSortBinding<Row>>(
    () => ({ getColumnSortProps: noopGetColumnSortProps }),
    [],
  );
  return <ColumnTable {...props} colPrefs={colPrefs} headerSort={noopHeaderSort} />;
}

function ColumnTable<Row extends { id: string }>({
  list,
  label,
  columns,
  rows,
  className,
  scrollClassName,
  scrollLabel,
  scrollRef,
  selection,
  actions,
  actionWidth = 72,
  heading,
  summary,
  sticky,
  fixedLayout,
  loading = false,
  resetEmpty,
  emptyText,
  'data-testid': testId,
  colPrefs,
  headerSort,
}: PersonalizedTableProps<Row> & {
  colPrefs: ReturnType<typeof useTableColumnPreferences>;
  headerSort: TableHeaderSortBinding<Row>;
}) {
  const ownScroll = useRef<HTMLDivElement>(null);
  const container = scrollRef ?? ownScroll;

  const {
    data,
    error,
    refresh,
    storageError,
    ids: allowedIds,
    fixed,
    locked,
    adminHidden,
    defaultHidden,
    movable,
    defaultOrder,
    shown,
    visibleIds,
    preferences,
    lookup,
    save,
  } = colPrefs;
  const columnLookup = useMemo(() => new Map(columns.map((col) => [col.id, col])), [columns]);

  useEffect(() => {
    if (!data || error) return;
    return setActiveTableExportMeta(list, {
      columns: columns.map(({ id, label }) => ({ id, label })),
      visibleIds,
      defaultOrder: defaultOrder.length ? defaultOrder : allowedIds,
      hiddenFields: adminHidden,
    });
  }, [data, error, list, columns, visibleIds, defaultOrder, allowedIds, adminHidden]);

  const tableColumns = useMemo<TableColumnsType<Row>>(() => {
    const result: TableColumnsType<Row> = [];

    if (selection) {
      result.push({
        key: '__selection__',
        title: unwrapTableCell(selection.head),
        width: 44,
        align: 'center',
        fixed: 'left',
        render: (_value, record) => unwrapTableCell(selection.cell(record)),
      });
    }

    for (const id of visibleIds) {
      const col = columnLookup.get(id);
      if (!col) continue;
      const isFixed = fixed.includes(id);
      const colWidth = Math.min(maxWidth, preferences.widths[id] ?? col.width);
      result.push({
        key: col.id,
        ...headerSort.getColumnSortProps(col.id),
        title: (
          <span title={col.label} style={{ whiteSpace: 'nowrap' }}>
            {col.heading ?? col.label}
          </span>
        ),
        width: colWidth,
        align: col.align,
        fixed: isFixed ? 'left' : undefined,
        onHeaderCell: () =>
          ({
            'data-column-id': col.id,
            'aria-label': col.label,
            className: col.className,
          }) as React.ThHTMLAttributes<HTMLTableCellElement>,
        onCell: (record) =>
          ({
            'data-column-id': col.id,
            title: col.title?.(record),
            className: [col.className, col.cellClassName].filter(Boolean).join(' ') || undefined,
          }) as React.TdHTMLAttributes<HTMLTableCellElement>,
        render: (_value, record) => col.cell(record),
      });
    }

    result.push({
      key: '__actions__',
      title: '操作',
      width: actionWidth,
      fixed: 'right',
      render: (_value, record) => actions(record),
    });

    return result;
  }, [
    selection,
    visibleIds,
    columnLookup,
    fixed,
    preferences.widths,
    actionWidth,
    actions,
    headerSort.getColumnSortProps,
  ]);

  return (
    <div className="ndi-antd-scope" data-testid={testId} style={{ width: '100%', minWidth: 0 }}>
      {(error || storageError) && <Feedback tone="error">{error || storageError}</Feedback>}
      {selection?.feedback && <div className="column-table-feedback">{selection.feedback}</div>}
      <div className="column-table-tools column-table-heading">
        {heading}
        <Space orientation="horizontal" size={6} wrap className="column-table-actions">
          {selection?.action}
          {data && <ListSortingControl fields={columns} config={data} list={list} />}
          {error && (
            <Button size="small" onClick={() => void refresh()}>
              重试
            </Button>
          )}
          <ColumnSettingsPopover
            disabled={!data}
            ids={allowedIds}
            fixed={fixed}
            locked={locked}
            defaultHidden={defaultHidden}
            movable={movable}
            defaultOrder={defaultOrder}
            shown={shown}
            preferences={preferences}
            lookup={lookup}
            onSave={save}
          />
        </Space>
      </div>
      <div
        ref={container}
        className={['personalized-table-wrap', scrollClassName].filter(Boolean).join(' ')}
        role="region"
        aria-label={scrollLabel}
        style={{ width: '100%', minWidth: 0 }}
      >
        <ResizableTable<Row>
          binding={colPrefs}
          size="small"
          rowKey="id"
          sticky={sticky}
          className={className}
          columns={tableColumns}
          dataSource={rows}
          onChange={headerSort.handleTableChange}
          pagination={false}
          summary={
            summary
              ? () => (
                  <Table.Summary>
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0} colSpan={tableColumns.length}>
                        {summary}
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                  </Table.Summary>
                )
              : undefined
          }
          loading={loading || (!data && !error)}
          tableLayout={fixedLayout ? 'fixed' : undefined}
          scroll={{
            x: fixedLayout
              ? tableColumns.reduce((sum, column) => sum + Number(column.width), 0)
              : 'max-content',
          }}
          aria-label={label}
          locale={{
            emptyText:
              emptyText === undefined ? (
                <EmptyState onReset={resetEmpty} />
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
              ),
          }}
        />
      </div>
    </div>
  );
}
