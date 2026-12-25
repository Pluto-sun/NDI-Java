import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from '../api/useLiveQuery';
import { listColumnsApi, type Field, type Fixed, type ListId } from './api';
import { loginOrderKey, orderChanged } from './loginOrder';
import {
  readPreferences,
  resetStoredPreferences,
  resolveColumnState,
  writePreferences,
  type Preferences,
} from './preferences';

export interface TableColumnPreferencesOptions {
  list: ListId;
  accountId: string;
  fields: Field[];
  /** 可选：若外部已加载服务端配置可直接传入；未传入时自动读取 GET /api/v1/list-columns/{list} */
  config?: Fixed | null;
}

/**
 * 全站 11 张台账共用的列偏好状态管理 Hook：
 * 自动读取服务端 list-columns 配置（fixedFields / hiddenFields / lockedFields / defaultOrder / version），
 * 严格落实「全局硬约束 + 个人偏好 + 版本递增回退最新全局基线」两层解耦规则。
 */
export function useTableColumnPreferences({
  list,
  accountId,
  fields,
  config,
}: TableColumnPreferencesOptions) {
  const storageKey = `ndi.list-columns:${accountId}:${list}`;
  const [preferences, setPreferences] = useState<Preferences>(() => readPreferences(storageKey));
  const [storageError, setStorageError] = useState('');

  const load = useCallback(
    (signal: AbortSignal) =>
      config !== undefined ? Promise.resolve(config) : listColumnsApi.read(list, signal),
    [list, config],
  );
  const { data: loadedConfig, error, refresh } = useLiveQuery(load, '无法加载固定列配置');
  const data = config !== undefined ? config : loadedConfig;

  useEffect(() => {
    setPreferences(readPreferences(storageKey));
    const update = () => setPreferences(readPreferences(storageKey));
    window.addEventListener(orderChanged, update);
    const storage = (event: StorageEvent) => {
      if (
        event.key === 'ndi.column-order-login' ||
        event.key === storageKey ||
        event.key === loginOrderKey(storageKey)
      ) {
        update();
      }
    };
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(orderChanged, update);
      window.removeEventListener('storage', storage);
    };
  }, [storageKey]);

  const ids = useMemo(() => fields.map(({ id }) => id), [fields]);
  const lookup = useMemo(() => new Map(fields.map((col) => [col.id, col])), [fields]);
  const serverVersion = data?.version;

  const resolved = useMemo(
    () =>
      resolveColumnState({
        ids,
        fixedFields: data?.fixedFields,
        hiddenFields: data?.hiddenFields,
        defaultHiddenFields: data?.defaultHiddenFields,
        lockedFields: data?.lockedFields,
        defaultOrder: data?.defaultOrder,
        version: serverVersion,
        preferences,
      }),
    [
      ids,
      data?.fixedFields,
      data?.hiddenFields,
      data?.defaultHiddenFields,
      data?.lockedFields,
      data?.defaultOrder,
      serverVersion,
      preferences,
    ],
  );

  useEffect(() => {
    if (!resolved.versionStale || serverVersion === undefined) return;
    try {
      const reset = resetStoredPreferences(storageKey, serverVersion);
      setPreferences(reset);
      setStorageError('');
    } catch {
      setPreferences(resolved.effectivePreferences);
    }
  }, [resolved.versionStale, resolved.effectivePreferences, storageKey, serverVersion]);

  const save = useCallback(
    (next: Preferences) => {
      try {
        const saved = writePreferences(storageKey, next, serverVersion);
        setPreferences(saved);
        setStorageError('');
      } catch {
        setPreferences(serverVersion === undefined ? next : { ...next, version: serverVersion });
        setStorageError('浏览器无法保存列设置。本次设置在离开页面后可能丢失。');
      }
    },
    [storageKey, serverVersion],
  );

  return {
    data,
    ready: Boolean(data),
    error,
    refresh,
    storageError,
    ids: resolved.allowedIds,
    fixed: resolved.fixed,
    locked: resolved.locked,
    adminHidden: resolved.adminHidden,
    defaultHidden: resolved.defaultHidden,
    movable: resolved.movable,
    defaultOrder: resolved.defaultOrder,
    shown: resolved.shown,
    visibleIds: resolved.visibleIds,
    preferences: resolved.effectivePreferences,
    lookup,
    save,
  };
}
