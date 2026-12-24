import { EmptyState } from '../ui/OverlayShell';
import { Button, Empty, Space, Table } from 'antd';
import type { TableColumnsType } from 'antd';
import {
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useLiveQuery } from '../api/useLiveQuery';
import { Feedback } from '../ui/Feedback';
import { listColumnsApi, type Field, type ListId } from './api';
import { ColumnSettingsPopover } from './ColumnSettingsPopover';
import { ListSortingControl } from './ListSortingControl';
import { loginOrderKey, orderChanged } from './loginOrder';
import { maxWidth, orderedIds, readPreferences, type Preferences } from './preferences';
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

export function PersonalizedTable<Row extends { id: string }>(props: PersonalizedTableProps<Row>) {
  const storageKey = `ndi.list-columns:${props.accountId}:${props.list}`;
  return <ColumnTable key={storageKey} {...props} storageKey={storageKey} />;
}

function ColumnTable<Row extends { id: string }>({
  storageKey,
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
}: PersonalizedTableProps<Row> & { storageKey: string }) {
  const [preferences, setPreferences] = useState(() => readPreferences(storageKey));
  const [storageError, setStorageError] = useState('');
  const load = useCallback((signal: AbortSignal) => listColumnsApi.read(list, signal), [list]);
  const { data, error, refresh } = useLiveQuery(load, '无法加载固定列配置');
  const ownScroll = useRef<HTMLDivElement>(null);
  const container = scrollRef ?? ownScroll;

  useEffect(() => {
    const update = () => setPreferences(readPreferences(storageKey));
    window.addEventListener(orderChanged, update);
    const storage = (event: StorageEvent) => {
      if (event.key === 'ndi.column-order-login' || event.key === loginOrderKey(storageKey)) {
        update();
      }
    };
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(orderChanged, update);
      window.removeEventListener('storage', storage);
    };
  }, [storageKey]);

  function save(next: Preferences) {
    setPreferences(next);
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ hidden: next.hidden, widths: next.widths }),
      );
      localStorage.setItem(loginOrderKey(storageKey), JSON.stringify(next.order));
      setStorageError('');
    } catch {
      setStorageError('浏览器无法保存列设置。本次设置在离开页面后可能丢失。');
    }
  }

  const ids = useMemo(() => columns.map(({ id }) => id), [columns]);
  const lookup = useMemo(() => new Map(columns.map((col) => [col.id, col])), [columns]);
  const adminHidden = useMemo(
    () =>
      new Set((data?.hiddenFields ?? []).filter((id) => !(data?.lockedFields ?? []).includes(id))),
    [data?.hiddenFields, data?.lockedFields],
  );
  const allowedIds = useMemo(() => ids.filter((id) => !adminHidden.has(id)), [ids, adminHidden]);
  const fixed = useMemo(
    () => (data?.fixedFields ?? []).filter((id) => allowedIds.includes(id)),
    [data?.fixedFields, allowedIds],
  );
  const defaultOrder = useMemo(
    () => (data?.defaultOrder ?? []).filter((id) => allowedIds.includes(id)),
    [data?.defaultOrder, allowedIds],
  );
  const movable = useMemo(
    () =>
      orderedIds(allowedIds, {
        ...preferences,
        order: preferences.order.length ? preferences.order : defaultOrder,
      }).filter((id) => !fixed.includes(id)),
    [allowedIds, preferences, defaultOrder, fixed],
  );
  const shown = fixed.length > 0 || movable.some((id) => !preferences.hidden.includes(id));

  const visibleIds = useMemo(() => {
    const visibleMovable = movable.filter(
      (id, index) => !preferences.hidden.includes(id) || (!shown && index === 0),
    );
    return [...fixed, ...visibleMovable];
  }, [fixed, movable, preferences.hidden, shown]);

  useEffect(() => {
    setActiveTableExportMeta(list, {
      columns: columns.map(({ id, label }) => ({ id, label })),
      visibleIds,
      defaultOrder: defaultOrder.length ? defaultOrder : allowedIds,
      hiddenFields: [...adminHidden],
    });
  }, [list, columns, visibleIds, defaultOrder, allowedIds, adminHidden]);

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
      const col = lookup.get(id);
      if (!col) continue;
      const isFixed = fixed.includes(id);
      const colWidth = Math.min(maxWidth, preferences.widths[id] ?? col.width);
      result.push({
        key: col.id,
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
  }, [selection, visibleIds, lookup, fixed, preferences.widths, actionWidth, actions]);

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
        <Table<Row>
          size="small"
          rowKey="id"
          sticky={sticky}
          className={className}
          columns={tableColumns}
          dataSource={rows}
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
