import './revenueKpis.css';
import { revenueKpi } from '../../../shared/revenue/format';
import { useEffect, useState } from 'react';
import { requestAt } from '../../../shared/api/http';
import { KpiStatusView, KpiStrip, type KpiMetricItem } from '../../../shared/ui/KpiStrip';

export function RevenueNationalKpis({ 'data-testid': testId }: { 'data-testid'?: string } = {}) {
  const [items, setItems] = useState<KpiMetricItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    requestAt<{
      currentMonth: number;
      coveredProvinces: number;
      total: { total: string; network: string; digital: string; intelligent: string };
      months: { money: { total: string } }[];
    }>('/api/v1/revenue', '/national-summary')
      .then((data) => {
        if (!active) return;
        if (!data?.total) throw new Error('全国指标响应缺少汇总数据');
        const currentMonthTotal = data.months?.[data.currentMonth - 1]?.money?.total ?? '0';
        setError('');
        setItems([
          { label: '全国三化累计计收金额', ...revenueKpi(data.total.total, 3) },
          {
            label: '网络化累计计收金额',
            ...revenueKpi(data.total.network, 3),
          },
          {
            label: '数字化累计计收金额',
            ...revenueKpi(data.total.digital, 3),
          },
          {
            label: '智能化累计计收金额',
            ...revenueKpi(data.total.intelligent, 3),
          },
          { label: '本月计收金额', ...revenueKpi(currentMonthTotal, 3) },
          {
            label: '覆盖省份数',
            value: Number(data.coveredProvinces || 0).toLocaleString('zh-CN'),
            unit: '个',
          },
        ]);
      })
      .catch(() => {
        if (active) setError('全国指标加载失败，请刷新页面重试。');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading || error || items.length === 0) {
    return <KpiStatusView loading={loading} error={error} empty={!loading && !error} />;
  }
  return <KpiStrip ariaLabel="当年全国计收指标" items={items} data-testid={testId} />;
}
