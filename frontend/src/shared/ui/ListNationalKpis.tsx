import { useEffect, useState } from 'react';
import { request, requestAt } from '../api/http';
import { amount, businessDate } from './format';
import databaseIcon from '../../features/scheduling-cockpit/assets/database.svg';
import coinsIcon from '../../features/scheduling-cockpit/assets/coins.svg';
import chartIcon from '../../features/scheduling-cockpit/assets/chart-no-axes-column-increasing.svg';
import clipboardIcon from '../../features/scheduling-cockpit/assets/clipboard-check.svg';
import scaleIcon from '../../features/scheduling-cockpit/assets/scale.svg';
import gaugeIcon from '../../features/scheduling-cockpit/assets/gauge.svg';
import networkIcon from '../../features/scheduling-cockpit/assets/radio-tower.svg';
import digitalIcon from '../../features/scheduling-cockpit/assets/layers.svg';
import intelligentIcon from '../../features/scheduling-cockpit/assets/brain-circuit.svg';
import calendarIcon from '../../features/revenue-cockpit/assets/calendar-days.svg';
import provincesIcon from '../../features/revenue-cockpit/assets/map-pin.svg';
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

const MOCK_REVENUE_ITEMS: MetricItem[] = [
  { label: '全国三化累计计收金额', value: '33.28', unit: '千万元', icon: databaseIcon },
  {
    label: '网络化累计计收金额',
    value: '12.45',
    unit: '千万元',
    icon: networkIcon,
    redFilter: true,
  },
  {
    label: '数字化累计计收金额',
    value: '8.01',
    unit: '千万元',
    icon: digitalIcon,
    redFilter: true,
  },
  {
    label: '智能化累计计收金额',
    value: '12.82',
    unit: '千万元',
    icon: intelligentIcon,
    redFilter: true,
  },
  { label: '本月计收金额', value: '0', unit: '千万元', icon: calendarIcon, redFilter: true },
  { label: '覆盖省份数', value: '31', unit: '个', icon: provincesIcon, redFilter: true },
];

export function RevenueNationalKpis() {
  const [items, setItems] = useState<MetricItem[]>(MOCK_REVENUE_ITEMS);

  useEffect(() => {
    let active = true;
    // TODO(API): GET /api/v1/revenue/national-summary 仅校验 revenue:view，固定返回当年全国 6 项计收指标
    requestAt<{
      currentMonth: number;
      coveredProvinces: number;
      total: { total: string; network: string; digital: string; intelligent: string };
      months: { money: { total: string } }[];
    }>('/api/v1/revenue', '/cockpit/annual-overview')
      .then((data) => {
        if (!active || !data?.total) return;
        const currentMonthTotal = data.months?.[data.currentMonth - 1]?.money?.total ?? '0';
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
        /* 无驾驶舱权限或离线预览时保留当年全国 MOCK_DATA */
      });
    return () => {
      active = false;
    };
  }, []);

  return <SixCardStrip ariaLabel="当年全国计收指标" items={items} />;
}

const MOCK_SCHEDULING_ITEMS: MetricItem[] = [
  { label: '累计排产金额', value: '1.37', unit: '亿元', icon: databaseIcon },
  { label: '累计计收金额', value: '3.33', unit: '亿元', icon: coinsIcon },
  { label: '排产项目数', value: '466', unit: '个', icon: chartIcon },
  { label: '计收项目数', value: '425', unit: '个', icon: clipboardIcon },
  { label: '排产计收差额', value: '-1.96', unit: '亿元', icon: scaleIcon },
  { label: '兑现率', value: '242.9%', unit: '', icon: gaugeIcon },
];

export function SchedulingNationalKpis() {
  const [items, setItems] = useState<MetricItem[]>(MOCK_SCHEDULING_ITEMS);

  useEffect(() => {
    let active = true;
    const year = businessDate(new Date().toISOString()).slice(0, 4);
    // TODO(API): GET /api/v1/production/national-summary 仅校验 production:view，固定返回当年全国 6 项排产指标
    requestAt<{
      plannedProjects: number;
      recognizedProjects: number;
      total: { planned: string; recognized: string; gap: string; rate: string | null };
    }>('/api/v1/production', `/cockpit/overview?from=${year}-01&to=${year}-12`)
      .then((data) => {
        if (!active || !data?.total) return;
        const rateText =
          data.total.rate === null || data.total.rate === undefined
            ? '—'
            : `${Number(data.total.rate).toFixed(1)}%`;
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
        /* 无驾驶舱权限或离线预览时保留当年全国 MOCK_DATA */
      });
    return () => {
      active = false;
    };
  }, []);

  return <SixCardStrip ariaLabel="当年全国排产指标" items={items} />;
}

interface CountAmount {
  count: number;
  amount: number;
}

interface ProjectSummaryBlock {
  projectCount: number;
  totalAmount: number;
  networking: CountAmount;
  digitalization: CountAmount;
  intelligence: CountAmount;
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

const MOCK_PROJECT_OVERVIEW: ProjectNationalOverview = {
  current: {
    projectCount: 1028,
    totalAmount: 354133.19,
    networking: { count: 488, amount: 55252.35 },
    digitalization: { count: 478, amount: 16433.69 },
    intelligence: { count: 471, amount: 25592.99 },
    network: { count: 488, amount: 55252.35 },
    gewu: { count: 478, amount: 16433.69 },
    bigData: { count: 217, amount: 6405.48 },
    wangwu: { count: 454, amount: 19187.51 },
  },
  stages: [
    {
      stageCode: 'SOLUTION_EXCHANGE',
      summary: {
        projectCount: 680,
        totalAmount: 192000,
        networking: { count: 360, amount: 34059.8 },
        digitalization: { count: 326, amount: 9510.4 },
        intelligence: { count: 294, amount: 12657.3 },
        network: { count: 360, amount: 34059.8 },
        gewu: { count: 326, amount: 9510.4 },
        bigData: { count: 134, amount: 2899.6 },
        wangwu: { count: 294, amount: 12657.3 },
      },
    },
    {
      stageCode: 'BIDDING',
      summary: {
        projectCount: 158,
        totalAmount: 82000,
        networking: { count: 72, amount: 14474.4 },
        digitalization: { count: 73, amount: 3828.88 },
        intelligence: { count: 66, amount: 2649.42 },
        network: { count: 72, amount: 14474.4 },
        gewu: { count: 73, amount: 3828.88 },
        bigData: { count: 45, amount: 1735 },
        wangwu: { count: 66, amount: 2649.42 },
      },
    },
    {
      stageCode: 'SIGNED',
      summary: {
        projectCount: 190,
        totalAmount: 80133.19,
        networking: { count: 56, amount: 6718.15 },
        digitalization: { count: 79, amount: 3094.41 },
        intelligence: { count: 94, amount: 3880.79 },
        network: { count: 56, amount: 6718.15 },
        gewu: { count: 79, amount: 3094.41 },
        bigData: { count: 38, amount: 1770.88 },
        wangwu: { count: 94, amount: 3880.79 },
      },
    },
    {
      stageCode: 'COLLECTION',
      summary: {
        projectCount: 0,
        totalAmount: 0,
        networking: { count: 0, amount: 0 },
        digitalization: { count: 0, amount: 0 },
        intelligence: { count: 0, amount: 0 },
        network: { count: 0, amount: 0 },
        gewu: { count: 0, amount: 0 },
        bigData: { count: 0, amount: 0 },
        wangwu: { count: 0, amount: 0 },
      },
    },
  ],
};

export function ProjectNationalKpis({
  stages = [],
  id,
}: {
  stages?: { code: string; label: string }[];
  id?: string;
}) {
  const [data, setData] = useState<ProjectNationalOverview>(MOCK_PROJECT_OVERVIEW);

  useEffect(() => {
    let active = true;
    const year = businessDate(new Date().toISOString()).slice(0, 4);
    const params = new URLSearchParams({
      from: `${year}-01`,
      to: `${year}-12`,
      part: 'OVERVIEW',
    });
    // TODO(API): GET /api/v1/projects/national-summary 仅校验 projects:view，固定返回当年全国项目 4 指标卡与阶段分布概览
    request<ProjectNationalOverview>(`/dashboard?${params}`)
      .then((res) => {
        if (active && res?.current) setData(res);
      })
      .catch(() => {
        /* 无驾驶舱权限或离线预览时保留当年全国 MOCK_DATA */
      });
    return () => {
      active = false;
    };
  }, []);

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
      count: data.current.networking.count,
      total: data.current.networking.amount,
    },
    {
      label: '数字化项目数及总金额',
      count: data.current.digitalization.count,
      total: data.current.digitalization.amount,
    },
    {
      label: '智能化项目数及总金额',
      count: data.current.intelligence.count,
      total: data.current.intelligence.amount,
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
