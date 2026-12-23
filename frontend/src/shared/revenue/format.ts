/** 未填写的来源值只在展示层替换，不改变保存及判重使用的空字符串。 */
export function revenueText(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value).trim();
  return text || '--';
}

/** 保留十进制字符串精度，未填写与零金额分别显示。 */
export function money(value: string | number | null | undefined): string {
  const text = revenueText(value);
  if (text === '--') return text;
  const [integer, fraction = ''] = text.replaceAll(',', '').split('.');
  const digits = fraction.replace(/0+$/, '');
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (digits ? '.' + digits : '');
}

export function precisionError(fields: Record<string, string>) {
  for (const key of ['条款金额', '产品本月计收不含税额/标品含税收入', '认定金额']) {
    if (/\.\d{16,}$/.test(fields[key]?.trim() ?? '')) return key + '最多15位小数';
  }
  return '';
}

function decimal(digits: string, scale: number, negative: boolean) {
  const padded = digits.padStart(scale + 1, '0');
  const integer = padded.slice(0, padded.length - scale).replace(/^0+(?=\d)/, '');
  const fraction = padded.slice(padded.length - scale).replace(/0+$/, '');
  return (
    (negative && (integer !== '0' || fraction) ? '-' : '') +
    integer +
    (fraction ? '.' + fraction : '')
  );
}

// 金额传输为普通十进制字符串，按 10^-15 元的整数单位累加。
export function pageRevenue(values: (string | null | undefined)[]) {
  let total = 0n;
  let seen = false;
  for (const value of values) {
    if (value == null || value === '') continue;
    const [integer, fraction = ''] = value.split('.');
    total += BigInt(integer + fraction.padEnd(15, '0'));
    seen = true;
  }
  return seen ? money(decimal((total < 0n ? -total : total).toString(), 15, total < 0n)) : '—';
}

export function shiftWan(wan: string, places: number) {
  const [integer, fraction = ''] = wan.replace(/^-/, '').split('.');
  const scale = fraction.length + places;
  return decimal(
    integer + fraction + '0'.repeat(Math.max(0, -scale)),
    Math.max(0, scale),
    wan.startsWith('-'),
  );
}

// 若换算后无法在 15 位小数内精确表示，改用元显示。
export function revenueKpi(wan: string, places: 0 | 3 | 4) {
  const display = shiftWan(wan, places);
  if ((display.split('.')[1]?.length ?? 0) > 15)
    return { value: money(shiftWan(wan, -4)), unit: '元' };
  return { value: money(display), unit: places === 4 ? '亿元' : places === 3 ? '千万元' : '万元' };
}
