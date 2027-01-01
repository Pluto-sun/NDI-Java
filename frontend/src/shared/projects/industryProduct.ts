export const industryProducts = [
  '能源版',
  '化工版',
  '电子版',
  '轻工版',
  '矿山版',
  '汽车版',
  '装备版',
  '其他',
];
export function currentIndustryProduct(value?: string | null) {
  return value && industryProducts.includes(value) ? value : '';
}
export const industryProductOptions = industryProducts.map((value) => ({ value, label: value }));
