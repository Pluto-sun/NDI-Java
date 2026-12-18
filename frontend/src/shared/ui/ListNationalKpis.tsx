import { useEffect, useLayoutEffect, useState } from 'react';
import { request, requestAt } from '../api/http';
import { amount } from './format';
import databaseIcon from '../assets/list-kpis/database.svg';
import coinsIcon from '../assets/list-kpis/coins.svg';
import chartIcon from '../assets/list-kpis/chart-no-axes-column-increasing.svg';
import clipboardIcon from '../assets/list-kpis/clipboard-check.svg';
import scaleIcon from '../assets/list-kpis/scale.svg';
import gaugeIcon from '../assets/list-kpis/gauge.svg';
import networkIcon from '../assets/list-kpis/radio-tower.svg';
import digitalIcon from '../assets/list-kpis/layers.svg';
import intelligentIcon from '../assets/list-kpis/brain-circuit.svg';
import calendarIcon from '../assets/list-kpis/calendar-days.svg';
import provincesIcon from '../assets/list-kpis/map-pin.svg';
import './list-national-kpis.css';

interface MetricItem {
  label: string;
  value: string;
  unit: string;
  icon: string;
  redFilter?: boolean;
}

function SixCardStrip({ ariaLabel, items }: { ariaLabel: string; items: MetricItem[] }) {
  return (
    <section className="list-kpi-strip" aria-label={ariaLabel}>
      {items.map((item) => (
        <article className="list-kpi-card" key={item.label}>
          <div className="list-kpi-icon" aria-hidden="true">
            <img
              src={item.icon}
              alt=""
              className={item.redFilter ? 'list-kpi-red-icon' : undefined}
            />
          </div>
          <div className="list-kpi-body">
            <h3>{item.label}</h3>
            <div className="list-kpi-reading" title={`${item.value} ${item.unit}`}>
              <strong>{item.value}</strong>
              {item.unit && <span>{item.unit}</span>}
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}

const formatQianwan = (wan: string | number) => {
  const num = Number(wan) / 1000;
  if (!Number.isFinite(num) || Math.abs(num) < 0.005) return '0';
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatYi = (wan: string | number) => {
  const num = Number(wan) / 10000;
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export function RevenueNationalKpis() {
  const [items, setItems] = useState<MetricItem[]>([]);
  const [status, setStatus] = useState('正在加载全国指标…');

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
        setStatus('');
        setItems([
          {
            label: '全国三化累计计收金额',
            value: formatQianwan(data.total.total),
            unit: '千万元',
            icon: databaseIcon,
          },
          {
            label: '网络化累计计收金额',
            value: formatQianwan(data.total.network),
            unit: '千万元',
            icon: networkIcon,
            redFilter: true,
          },
          {
            label: '数字化累计计收金额',
            value: formatQianwan(data.total.digital),
            unit: '千万元',
            icon: digitalIcon,
            redFilter: true,
          },
          {
            label: '智能化累计计收金额',
            value: formatQianwan(data.total.intelligent),
            unit: '千万元',
            icon: intelligentIcon,
            redFilter: true,
          },
          {
            label: '本月计收金额',
            value: formatQianwan(currentMonthTotal),
            unit: '千万元',
            icon: calendarIcon,
            redFilter: true,
          },
          {
            label: '覆盖省份数',
            value: Number(data.coveredProvinces || 0).toLocaleString('zh-CN'),
            unit: '个',
            icon: provincesIcon,
            redFilter: true,
          },
        ]);
      })
      .catch(() => {
        if (active) setStatus('全国指标加载失败，请刷新页面重试。');
      });
    return () => {
      active = false;
    };
  }, []);

  if (status) return <p role="status">{status}</p>;
  return <SixCardStrip ariaLabel="当年全国计收指标" items={items} />;
}

export function SchedulingNationalKpis() {
  const [items, setItems] = useState<MetricItem[]>([]);
  const [status, setStatus] = useState('正在加载全国指标…');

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
        setStatus('');
        setItems([
          {
            label: '累计排产金额',
            value: formatYi(data.total.planned),
            unit: '亿元',
            icon: databaseIcon,
          },
          {
            label: '累计计收金额',
            value: formatYi(data.total.recognized),
            unit: '亿元',
            icon: coinsIcon,
          },
          {
            label: '排产项目数',
            value: Number(data.plannedProjects || 0).toLocaleString('zh-CN'),
            unit: '个',
            icon: chartIcon,
          },
          {
            label: '计收项目数',
            value: Number(data.recognizedProjects || 0).toLocaleString('zh-CN'),
            unit: '个',
            icon: clipboardIcon,
          },
          { label: '排产计收差额', value: formatYi(data.total.gap), unit: '亿元', icon: scaleIcon },
          { label: '兑现率', value: rateText, unit: '', icon: gaugeIcon },
        ]);
      })
      .catch(() => {
        if (active) setStatus('全国指标加载失败，请刷新页面重试。');
      });
    return () => {
      active = false;
    };
  }, []);

  if (status) return <p role="status">{status}</p>;
  return <SixCardStrip ariaLabel="当年全国排产指标" items={items} />;
}

interface CountAmount {
  count: number;
  amount: number;
}

interface ProjectSummaryBlock {
  projectCount: number;
  totalAmount: number;

  digital: CountAmount;
  intelligent: CountAmount;
  network: CountAmount;
  gewu: CountAmount;
  bigData: CountAmount;
  wangwu: CountAmount;
}

interface ProjectStageRow {
  stageCode: string;
  summary: ProjectSummaryBlock;
}

interface ProjectNationalOverview {
  current: ProjectSummaryBlock;
  stages: ProjectStageRow[];
}

const PRODUCT_META = [
  { key: 'network', label: '5G工业专网' },
  { key: 'gewu', label: '格物工业互联网平台' },
  { key: 'bigData', label: '工业大数据平台' },
  { key: 'wangwu', label: '万悟工业智能体平台' },
] as const;

const STAGE_LABELS: Record<string, string> = {
  SOLUTION_EXCHANGE: '方案交流',
  SOLUTION: '方案交流',
  BIDDING: '招投标',
  SIGNED: '签约',
  COLLECTION: '待计收',
  TERMINATED: '已终止',
};

export function ProjectNationalKpis({
  stages = [],
  id,
  onReady,
}: {
  stages?: { code: string; label: string }[];
  id?: string;
  onReady?: () => void;
}) {
  const [data, setData] = useState<ProjectNationalOverview | null>(null);
  const [status, setStatus] = useState('正在加载全国指标…');

  useEffect(() => {
    let active = true;
    request<ProjectNationalOverview>('/national-summary')
      .then((res) => {
        if (!active) return;
        if (!res?.current) throw new Error('全国指标响应缺少汇总数据');
        setData(res);
      })
      .catch(() => {
        if (active) setStatus('全国指标加载失败，请刷新页面重试。');
      });
    return () => {
      active = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (data) onReady?.();
  }, [data, onReady]);

  if (!data) return <p role="status">{status}</p>;

  const stageLabel = (code: string) =>
    stages.find((item) => item.code === code)?.label ?? STAGE_LABELS[code] ?? code;

  const cards = [
    {
      label: '全国项目数及总金额',
      count: data.current.projectCount,
      total: data.current.totalAmount,
    },
    {
      label: '网络化项目数及总金额',
      count: data.current.network.count,
      total: data.current.network.amount,
    },
    {
      label: '数字化项目数及总金额',
      count: data.current.digital.count,
      total: data.current.digital.amount,
    },
    {
      label: '智能化项目数及总金额',
      count: data.current.intelligent.count,
      total: data.current.intelligent.amount,
    },
  ];

  return (
    <section id={id} className="project-list-kpis-wrap" aria-label="当年全国项目指标与阶段分布">
      <div className="project-list-kpi-grid">
        {cards.map((card) => (
          <article className="project-list-kpi-card" key={card.label}>
            <span>{card.label}</span>
            <div className="project-list-kpi-pair">
              <div>
                <small>项目数（个）</small>
                <strong>{card.count}</strong>
              </div>
              <div>
                <small>项目总金额（万元）</small>
                <strong>{amount(card.total)}</strong>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="project-list-stage-panel">
        <h2>阶段分布概览（项目数／金额）</h2>
        <div className="project-list-stage-cards">
          {PRODUCT_META.map((product) => {
            const productTotal = data.current[product.key].amount || 0;
            return (
              <article className="project-list-stage-card" key={product.key}>
                <header>
                  <h3>{product.label}</h3>
                </header>
                <table aria-label={`${product.label}阶段分布`}>
                  <thead>
                    <tr>
                      <th>阶段</th>
                      <th>项目数</th>
                      <th>金额（万元）</th>
                      <th>金额占比</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stages.map((row) => {
                      const cell = row.summary[product.key];
                      const pct = productTotal > 0 ? (cell.amount / productTotal) * 100 : 0;
                      const barWidth = Math.max(0, Math.min(100, pct));
                      return (
                        <tr key={row.stageCode}>
                          <th scope="row">
                            <span
                              className={`project-list-stage-chip stage-${row.stageCode.toLowerCase()}`}
                            >
                              {stageLabel(row.stageCode)}
                            </span>
                          </th>
                          <td>{cell.count}</td>
                          <td>{amount(cell.amount)}</td>
                          <td>
                            <div className="project-list-stage-share">
                              <span className="project-list-stage-share-track" aria-hidden="true">
                                <span
                                  className="project-list-stage-share-fill"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </span>
                              <small>{pct.toFixed(1)}%</small>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
