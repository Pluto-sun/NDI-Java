import type { TableProps } from 'antd';
import { useCallback, useMemo, type Key } from 'react';
import { useSearchParams } from 'react-router-dom';

export type SortDirection = 'ASC' | 'DESC';
export type AntdSortOrder = 'ascend' | 'descend' | null;

export interface HeaderSortState {
  sortField: string;
  sortDirection: SortDirection | '';
}

export interface TableSorterLike {
  columnKey?: Key;
  field?: unknown;
  order?: 'ascend' | 'descend' | null;
}

export type ColumnSortProps =
  | {
      sorter: true;
      sortDirections: ('ascend' | 'descend')[];
      sortOrder: AntdSortOrder;
    }
  | Record<string, never>;

export function toAntdSortOrder(direction: string | null | undefined): AntdSortOrder {
  const normalized = direction?.trim().toUpperCase();
  if (normalized === 'ASC') return 'ascend';
  if (normalized === 'DESC') return 'descend';
  return null;
}

export function fromAntdSortOrder(
  order: 'ascend' | 'descend' | null | undefined,
): SortDirection | null {
  if (order === 'ascend') return 'ASC';
  if (order === 'descend') return 'DESC';
  return null;
}

export function nextHeaderSortOrder(current: AntdSortOrder): AntdSortOrder {
  if (current === null) return 'ascend';
  if (current === 'ascend') return 'descend';
  return null;
}

/**
 * 读取 URL 排序参数；当 sortableFields 已加载时过滤未放开或已撤销的字段，
 * 加载中（undefined）保留 URL 原始值以避免首屏二次请求。
 */
export function readSortParams(
  params: URLSearchParams,
  sortableFields?: readonly string[],
): HeaderSortState {
  const rawField = params.get('sortField')?.trim() ?? '';
  if (!rawField) {
    return { sortField: '', sortDirection: '' };
  }
  if (sortableFields !== undefined && !sortableFields.includes(rawField)) {
    return { sortField: '', sortDirection: '' };
  }
  const rawDirection = params.get('sortDirection')?.trim().toUpperCase() ?? '';
  const sortDirection: SortDirection = rawDirection === 'ASC' ? 'ASC' : 'DESC';
  return { sortField: rawField, sortDirection };
}

/**
 * 仅为管理员在 sortableFields 中放开的列生成 Antd 原生受控排序属性；
 * 未放开列返回空对象，不展示表头排序图标且不可点击排序。
 */
export function buildColumnSortProps(
  columnId: string,
  activeField: string,
  activeDirection: SortDirection | '',
  sortableFields?: readonly string[],
): ColumnSortProps {
  if (!sortableFields?.includes(columnId)) {
    return {};
  }
  return {
    sorter: true,
    sortDirections: ['ascend', 'descend'],
    sortOrder: activeField === columnId ? toAntdSortOrder(activeDirection) : null,
  };
}

/**
 * 将 Antd Table onChange 触发的排序结果同步到 URLSearchParams，
 * 与 ListSortingControl 共享 sortField / sortDirection，且切换排序始终重置 page=0。
 */
export function applyHeaderSortToParams(
  current: URLSearchParams,
  sorter: TableSorterLike | undefined,
  sortableFields?: readonly string[],
): URLSearchParams | null {
  const columnId =
    typeof sorter?.columnKey === 'string'
      ? sorter.columnKey
      : typeof sorter?.field === 'string'
        ? sorter.field
        : '';
  if (!columnId || !sortableFields?.includes(columnId)) {
    return null;
  }
  const next = new URLSearchParams(current);
  next.delete('sortField');
  next.delete('sortDirection');
  next.delete('page');
  const direction = fromAntdSortOrder(sorter?.order);
  if (direction) {
    next.set('sortField', columnId);
    next.set('sortDirection', direction);
  }
  return next;
}

export interface UseTableHeaderSortOptions {
  sortableFields?: readonly string[];
  onSortApplied?: (next: HeaderSortState) => void;
}

/**
 * 全站 11 张台账共用的 Antd 表头服务端排序 Hook：
 * 1. 仅对管理员放开的 sortableFields 列启用原生点击排序（ascend -> descend -> null 循环）；
 * 2. 与 URL（sortField / sortDirection）及 ListSortingControl 双向同步；
 * 3. 切换排序自动重置 page=0。
 */
export function useTableHeaderSort<Row = unknown>({
  sortableFields,
  onSortApplied,
}: UseTableHeaderSortOptions) {
  const [params, setParams] = useSearchParams();

  const { sortField, sortDirection } = useMemo(
    () => readSortParams(params, sortableFields),
    [params, sortableFields],
  );

  const getColumnSortProps = useCallback(
    (columnId: string): ColumnSortProps =>
      buildColumnSortProps(columnId, sortField, sortDirection, sortableFields),
    [sortField, sortDirection, sortableFields],
  );

  const handleTableChange = useCallback<NonNullable<TableProps<Row>['onChange']>>(
    (_pagination, _filters, sorter, extra) => {
      if (extra && extra.action !== 'sort') return;
      const current = Array.isArray(sorter) ? sorter[0] : sorter;
      const next = applyHeaderSortToParams(params, current, sortableFields);
      if (!next) return;
      setParams(next);
      onSortApplied?.({
        sortField: next.get('sortField') ?? '',
        sortDirection: (next.get('sortDirection') as SortDirection | null) ?? '',
      });
    },
    [params, setParams, sortableFields, onSortApplied],
  );

  return {
    sortField,
    sortDirection,
    getColumnSortProps,
    handleTableChange,
  };
}
