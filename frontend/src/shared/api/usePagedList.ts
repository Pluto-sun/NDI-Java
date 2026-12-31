import { scheduleRefresh } from './refreshPolicy';
import { App } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, type Page } from './http';

export function usePagedList<P extends Page<unknown>>(
  list: (query: URLSearchParams, signal: AbortSignal) => Promise<P>,
  enabled = true,
  sort?: { sortField?: string; sortDirection?: string },
) {
  const { message } = App.useApp();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [filters, setFilters] = useState<Record<string, unknown>>({});
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<P>();
  const [loading, setLoading] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const sortField = sort?.sortField?.trim() ?? '';
  const sortDirection = sort?.sortDirection?.trim() ?? '';
  const sortKey = `${sortField}:${sortDirection}`;
  const [lastSortKey, setLastSortKey] = useState(sortKey);
  if (sortKey !== lastSortKey) {
    setLastSortKey(sortKey);
    if (page !== 0) setPage(0);
  }
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  function search(values: Record<string, unknown>) {
    setFilters(values);
    setPage(0);
  }
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setResult(undefined);
    setLoading(enabled);
    if (!enabled) return;
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    for (const [key, value] of Object.entries(filters)) {
      if (value != null && String(value).trim()) query.set(key, String(value).trim());
    }
    if (sortField) {
      query.set('sortField', sortField);
      if (sortDirection) query.set('sortDirection', sortDirection);
    }
    list(query, signal)
      .then((data) => {
        if (signal.aborted) return;
        if (page > 0 && page >= data.totalPages) setPage(Math.max(0, data.totalPages - 1));
        else setResult(data);
      })
      .catch((error: unknown) => {
        if (!signal.aborted) message.error(error instanceof Error ? error.message : '列表加载失败');
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    const stopRefresh = scheduleRefresh('ledger', refresh);
    return () => {
      stopRefresh();
      controller.abort();
    };
  }, [list, filters, page, size, sortField, sortDirection, revision, enabled, message]);

  async function mutate(operation: () => Promise<string>) {
    if (saving) return;
    setSaving(true);
    try {
      message.success(await operation());
      refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : '操作失败');
      if (error instanceof ApiError && [401, 403, 409].includes(error.status)) refresh();
    } finally {
      setSaving(false);
    }
  }
  return {
    result,
    rows: (result?.items ?? []) as P['items'],
    loading,
    saving,
    search,
    mutate,
    refresh,
    pagination: {
      page,
      pageSize: size,
      totalElements: result?.totalElements ?? 0,
      onPageChange: setPage,
      onSizeChange: (next: number) => {
        setSize(next);
        setPage(0);
      },
    },
  };
}
