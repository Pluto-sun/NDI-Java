import { useEffect, useMemo, useState } from 'react';
import type { Field, ListId } from './api';
import { loginOrderKey, orderChanged } from './loginOrder';
import { orderedIds, readPreferences, type Preferences } from './preferences';

export interface TableColumnPreferencesOptions {
  list: ListId;
  accountId: string;
  fields: Field[];
  /** 管理员全局固定列（初始基线，默认显示在左侧且不可取消） */
  fixedFields?: string[];
  /** 管理员全局隐藏列（硬约束，普通用户不可见且不可重新勾选） */
  hiddenFields?: string[];
  /** 管理员默认列序 */
  defaultOrder?: string[];
}

/**
 * 与 PersonalizedTable 同源的列偏好状态管理，供直接使用 Ant Table 的台账页（如正式项目、标杆项目分配）
 * 统一复用公共 ColumnSettingsPopover，并无缝承接「全局配置 + 个人偏好」两层解耦规则。
 */
export function useTableColumnPreferences({
  list,
  accountId,
  fields,
  fixedFields = [],
  hiddenFields = [],
  defaultOrder: serverDefaultOrder = [],
}: TableColumnPreferencesOptions) {
  const storageKey = `ndi.list-columns:${accountId}:${list}`;
  const [preferences, setPreferences] = useState<Preferences>(() => readPreferences(storageKey));

  useEffect(() => {
    setPreferences(readPreferences(storageKey));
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

  const ids = useMemo(() => fields.map(({ id }) => id), [fields]);
  const lookup = useMemo(() => new Map(fields.map((col) => [col.id, col])), [fields]);
  const adminHidden = useMemo(() => new Set(hiddenFields), [hiddenFields]);
  const allowedIds = useMemo(() => ids.filter((id) => !adminHidden.has(id)), [ids, adminHidden]);
  const fixed = useMemo(
    () => fixedFields.filter((id) => allowedIds.includes(id)),
    [fixedFields, allowedIds],
  );
  const defaultOrder = useMemo(
    () =>
      serverDefaultOrder.length
        ? serverDefaultOrder.filter((id) => allowedIds.includes(id))
        : allowedIds,
    [serverDefaultOrder, allowedIds],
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

  function save(next: Preferences) {
    setPreferences(next);
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ hidden: next.hidden, widths: next.widths }),
      );
      localStorage.setItem(loginOrderKey(storageKey), JSON.stringify(next.order));
    } catch {
      // 忽略浏览器隐私模式存储限制
    }
  }

  return {
    ids: allowedIds,
    fixed,
    movable,
    defaultOrder,
    shown,
    visibleIds,
    preferences,
    lookup,
    save,
  };
}
