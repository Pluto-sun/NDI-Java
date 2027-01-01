import { App, Button, Table, type TableProps } from 'antd';
import { createContext, useContext, useRef, useState, type ThHTMLAttributes } from 'react';
import { resizeColumn, minWidth, maxWidth, type Preferences } from './columnState';
import { readPreferences, writePreferences } from './preferences';
import './resize.css';

export const TableAccount = createContext('');
type WidthOptions = { widthLimits?: Record<string, number> };
type Binding = WidthOptions & { preferences: Preferences; save: (next: Preferences) => void };
type Handle = { limit: number; id: string; save: (width: number) => void };
function HeaderCell({
  handle,
  children,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { handle?: Handle }) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [delta, setDelta] = useState(0);
  return (
    <th {...props}>
      {children}
      {handle && (
        <span
          className="ndi-resize-handle"
          data-testid="table-column-resize"
          data-field={handle.id}
          aria-hidden="true"
          title="拖动调整列宽"
          style={{ transform: 'translateX(' + delta + 'px)' }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onDoubleClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            event.preventDefault();
            const cell = event.currentTarget.closest('th');
            if (!cell) return;
            drag.current = { x: event.clientX, width: cell.getBoundingClientRect().width };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (start)
              setDelta(
                Math.min(handle.limit, Math.max(minWidth, start.width + event.clientX - start.x)) -
                  start.width,
              );
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            setDelta(0);
          }}
          onPointerUp={(event) => {
            event.stopPropagation();
            const start = drag.current;
            if (start && event.clientX !== start.x)
              handle.save(start.width + event.clientX - start.x);
            drag.current = null;
            setDelta(0);
          }}
        />
      )}
    </th>
  );
}
const components = { header: { cell: HeaderCell } };

function columnId<T extends object>(
  column: NonNullable<TableProps<T>['columns']>[number],
  index: number,
) {
  return String(column.key ?? ('dataIndex' in column ? column.dataIndex : undefined) ?? index);
}
export function ResizableTable<T extends object>({
  binding,
  ...props
}: TableProps<T> & { binding: Binding }) {
  const { preferences, save } = binding;
  const columns = props.columns?.map((column, index) => {
    const id = columnId<T>(column, index);
    if (['__selection__', '__actions__', 'actions', '操作'].includes(id) || column.title === '操作')
      return column;
    const limit = binding.widthLimits?.[id] ?? maxWidth;
    const handle = {
      id,
      limit,
      save: (width: number) => save(resizeColumn(preferences, id, width, limit)),
    };
    return {
      ...column,
      width: preferences.widths[id] ?? column.width,
      onHeaderCell: (col: typeof column) =>
        ({
          ...column.onHeaderCell?.(col as Parameters<NonNullable<typeof column.onHeaderCell>>[0]),
          handle,
        }) as ThHTMLAttributes<HTMLTableCellElement>,
    };
  });
  const resized = columns?.some((column, index) =>
    Object.hasOwn(preferences.widths, columnId(column, index)),
  );
  const width = columns?.reduce(
    (total, col) => total + (Number(col.width) || 180),
    props.rowSelection ? 48 : 0,
  );
  return (
    <Table<T>
      {...props}
      components={components}
      columns={columns}
      tableLayout={resized ? 'fixed' : props.tableLayout}
      scroll={resized ? { ...props.scroll, x: width } : props.scroll}
    />
  );
}
export function ManagementTable<T extends object>({
  scope,
  ...props
}: TableProps<T> & WidthOptions & { scope: string }) {
  const account = useContext(TableAccount);
  const storageKey =
    'ndi.management-widths:' +
    account +
    ':' +
    (typeof window === 'undefined' ? '' : window.location.pathname) +
    ':' +
    scope;
  return <StoredTable<T> key={storageKey} storageKey={storageKey} {...props} />;
}
function StoredTable<T extends object>({
  storageKey,
  widthLimits,
  ...props
}: TableProps<T> & WidthOptions & { storageKey: string }) {
  const [preferences, setPreferences] = useState(() => readPreferences(storageKey, widthLimits));
  const { message } = App.useApp();
  function save(next: Preferences) {
    setPreferences(next);
    try {
      writePreferences(storageKey, next);
    } catch {
      void message.warning('浏览器无法保存列宽，离开后设置可能丢失。');
    }
  }
  return (
    <>
      <Button
        size="small"
        data-testid="table-width-reset"
        onClick={() => save({ ...preferences, widths: {} })}
      >
        恢复默认列宽
      </Button>
      <ResizableTable<T> {...props} binding={{ preferences, save, widthLimits }} />
    </>
  );
}
