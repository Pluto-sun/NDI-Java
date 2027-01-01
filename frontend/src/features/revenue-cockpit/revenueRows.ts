import type { ProductRevenueBreakdown } from './annualOverview';

const fields = { NET5G: 'net5g', GEWU: 'gewu', BIG_DATA: 'bigData', WANGWU: 'wangwu' } as const;
export type RevenueProductBucket = 'ALL' | keyof typeof fields;
type Row = {
  name: string;
  adcode: string;
  total: { total: string };
  products: ProductRevenueBreakdown;
};

export function revenueRows(regions: readonly Row[], product: RevenueProductBucket) {
  const rows = regions.map(({ name, adcode, total, products }) => ({
    name,
    adcode,
    total: total.total,
    ...products,
    selected: product === 'ALL' ? total.total : products[fields[product]],
  }));
  // 对齐到本批最大精度再比较。转浮点数只用于图形坐标。
  const scale = Math.max(0, ...rows.map((r) => r.selected.split('.')[1]?.length ?? 0));
  const fixed = (value: string) => {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole + fraction.padEnd(scale, '0'));
  };
  return rows.sort((a, b) => {
    const delta = fixed(b.selected) - fixed(a.selected);
    return delta === 0n ? a.adcode.localeCompare(b.adcode) : delta > 0n ? 1 : -1;
  });
}
