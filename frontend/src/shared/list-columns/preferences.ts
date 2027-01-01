import { loginOrderKey } from './loginOrder';
import { defaultPreferences, maxWidth, minWidth, type Preferences } from './columnState';

export {
  defaultPreferences,
  maxWidth,
  minWidth,
  orderedIds,
  resolveColumnState,
  type Preferences,
  type ResolveColumnStateInput,
  type ResolvedColumnState,
} from './columnState';

function stringIds(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === 'string'))]
    : [];
}

export function readPreferences(key: string, widthLimits?: Record<string, number>): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    const temporary = JSON.parse(localStorage.getItem(loginOrderKey(key)) ?? '[]');
    if (!data || typeof data !== 'object')
      return { ...defaultPreferences, order: stringIds(temporary) };
    const widths = Object.fromEntries(
      Object.entries(data.widths ?? {}).flatMap(([id, width]) =>
        typeof width === 'number' && Number.isFinite(width)
          ? [[id, Math.max(minWidth, Math.min(widthLimits?.[id] ?? maxWidth, width))]]
          : [],
      ),
    );
    const version =
      typeof data.version === 'number' && Number.isFinite(data.version) ? data.version : undefined;
    const hiddenCustomized = data.hiddenCustomized === true ? true : undefined;
    return {
      order: stringIds(temporary),
      hidden: stringIds(data.hidden),
      widths,
      version,
      ...(hiddenCustomized ? { hiddenCustomized } : {}),
    };
  } catch {
    return defaultPreferences;
  }
}

export function writePreferences(key: string, next: Preferences, version?: number): Preferences {
  const persistedVersion = version ?? next.version;
  const saved: Preferences =
    persistedVersion === undefined ? next : { ...next, version: persistedVersion };
  localStorage.setItem(
    key,
    JSON.stringify({
      hidden: saved.hidden,
      widths: saved.widths,
      ...(saved.hiddenCustomized ? { hiddenCustomized: true } : {}),
      ...(persistedVersion === undefined ? {} : { version: persistedVersion }),
    }),
  );
  localStorage.setItem(loginOrderKey(key), JSON.stringify(saved.order));
  return saved;
}

export function resetStoredPreferences(key: string, version: number): Preferences {
  const reset: Preferences = { ...defaultPreferences, version };
  localStorage.setItem(key, JSON.stringify({ hidden: [], widths: {}, version }));
  localStorage.removeItem(loginOrderKey(key));
  return reset;
}
