export type Preferences = {
  order: string[];
  hidden: string[];
  widths: Record<string, number>;
  version?: number;
  /** 标记用户是否已显式保存过个人列可见性；未标记时自动折叠目录层的 defaultHiddenFields */
  hiddenCustomized?: boolean;
};

export const defaultPreferences: Preferences = { order: [], hidden: [], widths: {} };
export const minWidth = 72;
export const maxWidth = 520;

export function orderedIds(ids: string[], preferences: Preferences): string[] {
  const existing = preferences.order.filter((id) => ids.includes(id));
  return [...existing, ...ids.filter((id) => !existing.includes(id))];
}

export interface ResolveColumnStateInput {
  ids: string[];
  fixedFields?: string[];
  hiddenFields?: string[];
  defaultHiddenFields?: string[];
  lockedFields?: string[];
  defaultOrder?: string[];
  version?: number;
  preferences: Preferences;
}

export interface ResolvedColumnState {
  versionStale: boolean;
  effectivePreferences: Preferences;
  locked: string[];
  adminHidden: string[];
  defaultHidden: string[];
  allowedIds: string[];
  fixed: string[];
  defaultOrder: string[];
  movable: string[];
  shown: boolean;
  visibleIds: string[];
}

/**
 * 计算两层解耦后的有效列状态：
 * 1. 管理员全局隐藏为硬约束（锁定列不可隐藏）；
 * 2. 全局配置版本递增时，个人偏好自动回退至最新全局基线；
 * 3. 在允许可见列内，个人偏好优先于全局默认顺序，锁定列始终可见；
 * 4. 首次访问、版本重置或旧缓存无 hiddenCustomized 标记时，自动折叠目录层 defaultHiddenFields。
 */
export function resolveColumnState({
  ids,
  fixedFields = [],
  hiddenFields = [],
  defaultHiddenFields = [],
  lockedFields = [],
  defaultOrder: serverDefaultOrder = [],
  version,
  preferences,
}: ResolveColumnStateInput): ResolvedColumnState {
  const versionStale =
    version !== undefined && preferences.version !== undefined && preferences.version !== version;
  const effectivePreferences = versionStale ? { ...defaultPreferences, version } : preferences;

  const idSet = new Set(ids);
  const locked = lockedFields.filter((id) => idSet.has(id));
  const lockedSet = new Set(locked);

  const adminHidden = hiddenFields.filter((id) => idSet.has(id) && !lockedSet.has(id));
  const adminHiddenSet = new Set(adminHidden);

  const allowedIds = ids.filter((id) => !adminHiddenSet.has(id));
  const allowedSet = new Set(allowedIds);

  const fixed = fixedFields.filter((id) => allowedSet.has(id));
  const fixedSet = new Set(fixed);

  const defaultHidden = defaultHiddenFields.filter(
    (id) => allowedSet.has(id) && !lockedSet.has(id) && !fixedSet.has(id),
  );

  const filteredServerOrder = serverDefaultOrder.filter((id) => allowedSet.has(id));
  const serverOrderSet = new Set(filteredServerOrder);
  const defaultOrder = filteredServerOrder.length
    ? [...filteredServerOrder, ...allowedIds.filter((id) => !serverOrderSet.has(id))]
    : allowedIds;

  const movable = orderedIds(allowedIds, {
    ...effectivePreferences,
    order: effectivePreferences.order.length ? effectivePreferences.order : defaultOrder,
  }).filter((id) => !fixedSet.has(id));

  const baseHidden = effectivePreferences.hiddenCustomized
    ? effectivePreferences.hidden
    : [...effectivePreferences.hidden, ...defaultHidden];
  const personalHidden = new Set(baseHidden.filter((id) => !lockedSet.has(id)));
  const shown =
    fixed.length > 0 ||
    locked.some((id) => allowedSet.has(id)) ||
    movable.some((id) => !personalHidden.has(id));

  const visibleMovable = movable.filter(
    (id, index) => lockedSet.has(id) || !personalHidden.has(id) || (!shown && index === 0),
  );

  return {
    versionStale,
    effectivePreferences,
    locked,
    adminHidden,
    defaultHidden,
    allowedIds,
    fixed,
    defaultOrder,
    movable,
    shown,
    visibleIds: [...fixed, ...visibleMovable],
  };
}

export function resizeColumn(
  current: Preferences,
  id: string,
  width: number,
  limit = maxWidth,
): Preferences {
  return {
    ...current,
    widths: { ...current.widths, [id]: Math.min(limit, Math.max(minWidth, Math.round(width))) },
  };
}
