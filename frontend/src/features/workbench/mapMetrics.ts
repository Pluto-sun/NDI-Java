import type { ProjectMapView } from '../../shared/types';
import { formatWan as amount } from '../../shared/cockpit/moneyFormat';

export type MapRegion = ProjectMapView['regions'][number];
export type MapMetric =
  'projectCount' | 'expectedAmount' | 'network' | 'gewu' | 'bigData' | 'wangwu';

export const MAP_METRICS: { value: MapMetric; label: string }[] = [
  { value: 'expectedAmount', label: '商机总金额' },
  { value: 'projectCount', label: '商机数量' },
  { value: 'network', label: '5G工业专网金额' },
  { value: 'gewu', label: '格物工业互联网平台金额' },
  { value: 'bigData', label: '工业大数据平台金额' },
  { value: 'wangwu', label: '万悟工业智能体平台金额' },
];

export function metricValue(region: MapRegion, metric: MapMetric) {
  if (metric === 'projectCount') return region.projectCount;
  if (metric === 'expectedAmount') return region.expectedAmount;
  return region.categoryTotals[metric];
}

export function metricText(region: MapRegion, metric: MapMetric) {
  const value = metricValue(region, metric);
  return metric === 'projectCount' ? `${value} 个` : `${amount(value)} 万元`;
}
