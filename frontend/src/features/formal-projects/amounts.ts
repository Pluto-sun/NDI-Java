import { amountToCents } from '../../shared/ui/format';
import type { ProductAmounts } from './types';

export function signedCents(products: ProductAmounts) {
  let sum = 0n;
  for (const value of Object.values(products)) {
    const cents = amountToCents(value);
    if (cents == null) return null;
    sum += cents;
  }
  return sum;
}
export function signedTotal(products: ProductAmounts | null | undefined) {
  const cents = products && signedCents(products);
  if (cents == null) return '—';
  return (cents / 100n).toLocaleString('zh-CN') + '.' + String(cents % 100n).padStart(2, '0');
}
export function decimal(value: string) {
  const [whole, fraction] = value.split('.');
  const digits = fraction?.replace(/0+$/, '');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (digits ? '.' + digits : '');
}
export function completion(rate: number | null) {
  return rate == null ? '—' : (100 * rate).toFixed(1) + '%';
}
export const signedAmount = (value?: string | null) => (value == null ? '—' : decimal(value));
