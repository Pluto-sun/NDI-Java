export type LedgerRules = Record<
  string,
  'text' | 'year' | 'month' | 'date' | 'id' | readonly string[]
>;
export function cleanLedgerQuery(query: string, rules: LedgerRules) {
  const params = new URLSearchParams();
  let invalid = false;
  const entries = [...new URLSearchParams(query)].flatMap(([key, raw]) =>
    rules[key] && rules[key] !== 'text'
      ? raw.split(',').map((v) => [key, v] as const)
      : [[key, raw] as const],
  );
  for (const [key, raw] of entries) {
    const value = raw.trim();
    const rule = rules[key];
    if (!value && rule) continue;
    const valid =
      key === 'page' || key === 'size'
        ? /^\d{1,4}$/.test(value) && (key !== 'size' || ['20', '50', '100'].includes(value))
        : rule === 'text'
          ? value.length <= 300
          : rule === 'year'
            ? /^[1-9]\d{3}$/.test(value)
            : rule === 'month'
              ? /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
              : rule === 'date'
                ? /^\d{4}-\d{2}-\d{2}$/.test(value) &&
                  !Number.isNaN(Date.parse(value)) &&
                  new Date(value).toISOString().slice(0, 10) === value
                : rule === 'id'
                  ? /^[\w-]{1,80}$/.test(value)
                  : Array.isArray(rule) && rule.includes(value);
    if (valid && value) {
      if (!params.getAll(key).includes(value)) params.append(key, value);
    } else invalid = true;
  }
  return { params, invalid };
}
export const viewStorageKey = (account: string, route: string) =>
  JSON.stringify(['ndi-ledger-views', 1, account, route]);
export interface LedgerView {
  name: string;
  query: string;
}
export function readViews(raw: string | null): LedgerView[] {
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (
    !Array.isArray(data) ||
    data.length > 50 ||
    !data.every(
      (v: unknown) =>
        typeof v === 'object' &&
        v !== null &&
        'name' in v &&
        typeof v.name === 'string' &&
        'query' in v &&
        typeof v.query === 'string' &&
        v.name.length <= 40 &&
        v.query.length <= 10000,
    )
  )
    throw new Error('保存视图已损坏');
  return data;
}
export function pageAmount(values: (string | number | null | undefined)[]) {
  let sum = 0n;
  let count = 0;
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
    if (!match) continue;
    const fraction = (match[3] ?? '').padEnd(3, '0');
    const cents =
      BigInt(match[2]) * 100n + BigInt(fraction.slice(0, 2)) + (Number(fraction[2]) >= 5 ? 1n : 0n);
    sum += match[1] ? -cents : cents;
    count++;
  }
  const magnitude = sum < 0n ? -sum : sum;
  return count
    ? `${sum < 0n ? '-' : ''}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, '0')}`
    : '—';
}
