/** 按万元原始定点数换算，四舍五入到两位，避免大金额转成浮点数。 */
export function formatWan(input: string | number): string {
  const value = String(input).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(value)) return '0.00';
  const [integer, fraction = ''] = value.split('.');
  const negative = integer.startsWith('-');
  const digits = integer.replace(/^-/, '') + fraction;
  const precisionShift = fraction.length - 2;
  const base = BigInt(digits);
  const divisor = 10n ** BigInt(Math.max(0, precisionShift));
  const cents =
    precisionShift > 0 ? (base + divisor / 2n) / divisor : base * 10n ** BigInt(-precisionShift);
  const whole = (cents / 100n).toLocaleString('zh-CN');
  const decimals = (cents % 100n).toString().padStart(2, '0');
  return (negative && cents !== 0n ? '-' : '') + whole + '.' + decimals;
}

export function formatSmartMoney(valueWan: string | number | null | undefined) {
  const value = formatWan(valueWan ?? 0);
  return { value, unit: '万元', wanText: value + ' 万元' };
}
