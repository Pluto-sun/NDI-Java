import { useLedgerRevision } from '../../../shared/ui/ledgerRefresh';
import { useEffect, useState } from 'react';
import { requestAt } from '../../../shared/api/http';
import { formatWan } from '../../../shared/ui/format';
import { KpiStatusView, KpiStrip, type KpiMetricItem } from '../../../shared/ui/KpiStrip';

export function SchedulingNationalKpis({
  revision = 0,
  'data-testid': testId,
}: { revision?: number; 'data-testid'?: string } = {}) {
  const [items, setItems] = useState<KpiMetricItem[]>([]);
  const ledgerRevision = useLedgerRevision();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    requestAt<{
      plannedProjects: number;
      recognizedProjects: number;
      total: { planned: string; recognized: string; gap: string; rate: string | null };
    }>('/api/v1/production', '/national-summary')
      .then((data) => {
        if (!active) return;
        if (!data?.total) throw new Error('全国指标响应缺少汇总数据');
        const rateText =
          data.total.rate === null || data.total.rate === undefined
            ? '—'
            : `${Number(data.total.rate).toFixed(1)}%`;
        setError('');
        setItems([
          { label: '累计排产金额', value: formatWan(data.total.planned), unit: '万元' },
          { label: '累计计收金额', value: formatWan(data.total.recognized), unit: '万元' },
          {
            label: '排产项目数',
            value: Number(data.plannedProjects || 0).toLocaleString('zh-CN'),
            unit: '个',
          },
          {
            label: '计收项目数',
            value: Number(data.recognizedProjects || 0).toLocaleString('zh-CN'),
            unit: '个',
          },
          { label: '排产计收差额', value: formatWan(data.total.gap), unit: '万元' },
          { label: '兑现率', value: rateText },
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
  }, [ledgerRevision, revision]);

  if (loading || error || items.length === 0) {
    return <KpiStatusView loading={loading} error={error} empty={!loading && !error} />;
  }
  return <KpiStrip ariaLabel="当年全国排产指标" items={items} data-testid={testId} />;
}
