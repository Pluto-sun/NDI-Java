import { useMemo } from 'react';
import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { CategoryChart, provinceAxis } from '../../shared/cockpit/Chart';
import { DARK_AXIS_COMMON, DARK_TOOLTIP_STYLE } from '../../shared/cockpit/CockpitShell';
import { MAINLAND_PROVINCES, canonical } from '../../shared/cockpit/provinces';
import type { AnnualOverview } from './annualOverview';
import { revenueAmount } from './format';

import { revenueRows, type RevenueProductBucket } from './revenueRows';
export type { RevenueProductBucket } from './revenueRows';

export const REVENUE_PRODUCT_OPTIONS: readonly {
  code: RevenueProductBucket;
  label: string;
  testId: string;
}[] = [
  { code: 'ALL', label: '全部', testId: 'revenue-product-tab-all' },
  { code: 'NET5G', label: '5G工业专网', testId: 'revenue-product-tab-net5g' },
  { code: 'GEWU', label: '格物', testId: 'revenue-product-tab-gewu' },
  { code: 'BIG_DATA', label: '工业大数据', testId: 'revenue-product-tab-big-data' },
  { code: 'WANGWU', label: '万悟', testId: 'revenue-product-tab-wangwu' },
];

function formatTooltipRow(label: string, value: string, active: boolean) {
  const color = active ? '#00E5FF' : '#CBD5E1';
  const weight = active ? 700 : 400;
  return `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.65;color:${color};font-weight:${weight};"><span>${label}</span><span style="font-variant-numeric:tabular-nums;">${revenueAmount(value)} 万元</span></div>`;
}

export function NationalRevenueBarChart({
  data,
  product = 'ALL',
  selectedProvince = '',
}: {
  data: AnnualOverview;
  product?: RevenueProductBucket;
  selectedProvince?: string;
}) {
  const drill = useLedgerDrill('revenue', data.year, data.currentMonth);

  const rows = useMemo(() => {
    const byName = new Map(data.nationalProvinces.map((row) => [canonical(row.name), row]));
    const names = selectedProvince ? [selectedProvince] : MAINLAND_PROVINCES;
    // 完整响应按原区划码排序。旧空态或缺行按标准名单（区划码升序）补零。
    if (byName.size === names.length && names.every((name) => byName.has(canonical(name))))
      return revenueRows(data.nationalProvinces, product);
    const regions = names.map((name, index) => ({
      ...(byName.get(canonical(name)) ?? {
        name,
        total: { total: '0' },
        products: { net5g: '0', gewu: '0', bigData: '0', wangwu: '0' },
      }),
      adcode: String(index).padStart(2, '0'),
    }));
    return revenueRows(regions, product);
  }, [data.nationalProvinces, product, selectedProvince]);

  const seriesLabel =
    REVENUE_PRODUCT_OPTIONS.find((item) => item.code === product)?.label ?? '累计计收';

  return (
    <CategoryChart
      onSelect={
        drill
          ? (name) => {
              void drill(name);
            }
          : undefined
      }
      label="全国各省计收金额柱状图"
      height="100%"
      items={rows.map((r) => ({ name: r.name, detail: revenueAmount(r.selected) + ' 万元' }))}
      option={{
        ...provinceAxis(rows.map((r) => canonical(r.name))),
        tooltip: {
          trigger: 'axis',
          confine: true,
          ...DARK_TOOLTIP_STYLE,
          formatter: (params: unknown) => {
            const list = Array.isArray(params) ? params : [params];
            const first = list[0] as { dataIndex?: number } | undefined;
            const row = typeof first?.dataIndex === 'number' ? rows[first.dataIndex] : undefined;
            if (!row) return '';
            return [
              `<div style="min-width:190px;">`,
              `<div style="font-weight:700;color:#F0F9FF;margin-bottom:4px;font-size:13px;">${row.name}</div>`,
              formatTooltipRow('5G工业专网', row.net5g, product === 'NET5G'),
              formatTooltipRow('格物', row.gewu, product === 'GEWU'),
              formatTooltipRow('工业大数据', row.bigData, product === 'BIG_DATA'),
              formatTooltipRow('万悟', row.wangwu, product === 'WANGWU'),
              `<div style="border-top:1px solid rgba(56,189,248,0.28);margin-top:4px;padding-top:4px;">`,
              formatTooltipRow('合计', row.total, product === 'ALL'),
              `</div></div>`,
            ].join('');
          },
        },
        grid: { top: 26, bottom: 42, left: 54, right: 14 },
        yAxis: {
          type: 'value',
          name: '万元',
          nameTextStyle: { color: '#94A3B8', fontSize: 11 },
          ...DARK_AXIS_COMMON,
        },
        series: [
          {
            name: product === 'ALL' ? '累计计收' : seriesLabel,
            type: 'bar',
            barMaxWidth: 14,
            itemStyle: {
              borderRadius: [3, 3, 0, 0],
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: '#00E5FF' },
                  { offset: 1, color: '#0369A1' },
                ],
              },
            },
            data: rows.map((r) => Number(r.selected)),
          },
        ],
      }}
    />
  );
}
