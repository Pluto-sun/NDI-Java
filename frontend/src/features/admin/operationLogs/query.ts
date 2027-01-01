const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const keys = ['from', 'to', 'actor', 'module', 'actionType', 'result', 'keyword'] as const;
export type Filters = Partial<Record<(typeof keys)[number], string>>;

export function readQuery(params: URLSearchParams, now = new Date()) {
  const filters: Filters = {};
  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value) filters[key] = value;
  }
  if (!filters.from && !filters.to && params.get('allTime') !== 'true') {
    filters.from = dateFormat.format(now.getTime() - 29 * 86400000);
    filters.to = dateFormat.format(now);
  }
  const page = Number(params.get('page'));
  const size = Number(params.get('size'));
  return {
    ...filters,
    page: Number.isSafeInteger(page) && page >= 0 ? page : 0,
    size: [20, 50, 100].includes(size) ? size : 20,
  };
}

export function filterParams(filters: Filters) {
  const params = new URLSearchParams();
  for (const key of keys) {
    const value = filters[key]?.trim();
    if (value) params.set(key, value);
  }
  if (!params.has('from') && !params.has('to')) params.set('allTime', 'true');
  return params;
}
