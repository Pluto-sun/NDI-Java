import { money, revenueKpi, shiftWan } from '../../shared/revenue/format';

export function revenueAmount(value: string) {
  return money(value);
}

export function revenueCardAmount(value: string) {
  return money(shiftWan(value, 3));
}

export function revenueSmartMoney(wan: string) {
  const result = revenueKpi(wan, /^-?\d{5,}/.test(wan) ? 4 : 0);
  return { ...result, wanText: money(wan) + ' 万元' };
}
