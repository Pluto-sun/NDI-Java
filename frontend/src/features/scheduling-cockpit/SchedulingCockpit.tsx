import { useCockpitRefresh } from '../../shared/api/useCockpitRefresh';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Empty } from 'antd';
import {
  ApartmentOutlined,
  BarChartOutlined,
  ClusterOutlined,
  CompassOutlined,
  DashboardOutlined,
  DollarOutlined,
  FundProjectionScreenOutlined,
  PieChartOutlined,
  ProjectOutlined,
  RiseOutlined,
  RobotOutlined,
  SwapOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { ApiError } from '../../shared/api/http';
import { businessDate } from '../../shared/ui/format';
import { CockpitMap, ProvinceRanking } from './CockpitRegions';
import { ProvinceComboChart } from './ProvinceComboChart';
import { fetchOverview, formatRate, type Overview } from './overview';
import { Loading } from '../../shared/cockpit/Panels';
import {
  CockpitScreen,
  CockpitSelect,
  KpiGrid,
  TechPanel,
  useCockpitProvinceScope,
  type KpiItem,
} from '../../shared/cockpit/CockpitShell';
import { formatSmartMoney } from '../../shared/cockpit/moneyFormat';

const title = '工业三化排产驾驶舱';
const yearPattern = /^(?:19\d{2}|[2-9]\d{3})$/;
const scopeNames = { NATIONAL: '全国', PROVINCE: '本账号可见省分', CITY: '本账号可见地市' };

function Metrics({ result }: { result: Overview }) {
  const { total } = result;
  const planned = formatSmartMoney(total.planned);
  const recognized = formatSmartMoney(total.recognized);
  const gap = formatSmartMoney(total.gap);

  const items: KpiItem[] = [
    {
      label: '累计排产金额',
      value: planned.value,
      unit: planned.unit,
      hint: planned.wanText,
      tone: 'cyan',
      icon: <FundProjectionScreenOutlined />,
    },
    {
      label: '累计计收金额',
      value: recognized.value,
      unit: recognized.unit,
      hint: recognized.wanText,
      tone: 'amber',
      icon: <DollarOutlined />,
    },
    {
      label: '排产项目数',
      value: result.plannedProjects.toLocaleString('zh-CN'),
      unit: '个',
      tone: 'blue',
      icon: <ProjectOutlined />,
    },
    {
      label: '计收项目数',
      value: result.recognizedProjects.toLocaleString('zh-CN'),
      unit: '个',
      tone: 'emerald',
      icon: <DashboardOutlined />,
    },
    {
      label: '排产计收差额',
      value: gap.value,
      unit: gap.unit,
      hint: gap.wanText,
      tone: 'purple',
      icon: <SwapOutlined />,
    },
    {
      label: '兑现率',
      value: formatRate(total.rate),
      tone: 'red',
      icon: <RiseOutlined />,
    },
  ];

  return <KpiGrid items={items} ariaLabel="累计指标" compact />;
}

const CAT_META = [
  {
    icon: <ApartmentOutlined />,
    color: '#00E5FF',
    fill: 'rgba(0, 229, 255, 0.16)',
    barEnd: '#38BDF8',
  },
  {
    icon: <ClusterOutlined />,
    color: '#2DD4BF',
    fill: 'rgba(45, 212, 191, 0.16)',
    barEnd: '#0EA5E9',
  },
  {
    icon: <RobotOutlined />,
    color: '#A78BFA',
    fill: 'rgba(167, 139, 250, 0.16)',
    barEnd: '#6366F1',
  },
];

function Categories({
  categories,
  totalPlanned,
  totalRecognized,
  plannedScopeLabel,
  revenueScopeLabel,
}: {
  categories: Overview['categories'];
  totalPlanned: string;
  totalRecognized: string;
  plannedScopeLabel: string;
  revenueScopeLabel: string;
}) {
  const totalPlanNum = Math.max(0, Number(totalPlanned) || 0);
  const totalRecNum = Math.max(0, Number(totalRecognized) || 0);

  return (
    <div className="ndi-ck-sched-cats">
      {categories.map(({ name, amounts }, idx) => {
        const meta = CAT_META[idx % CAT_META.length];
        const rateText = formatRate(amounts.rate);
        const planned = formatSmartMoney(amounts.planned);
        const recognized = formatSmartMoney(amounts.recognized);
        const gap = formatSmartMoney(amounts.gap);
        const plannedNum = Math.max(0, Number(amounts.planned) || 0);
        const recognizedNum = Math.max(0, Number(amounts.recognized) || 0);
        const barMax = Math.max(1e-6, plannedNum, recognizedNum);
        const plannedPct = Math.max(4, Math.min(100, (plannedNum / barMax) * 100));
        const recognizedPct = Math.max(4, Math.min(100, (recognizedNum / barMax) * 100));
        const plannedSharePct =
          totalPlanNum > 0
            ? ((plannedNum / totalPlanNum) * 100).toLocaleString('zh-CN', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              }) + '%'
            : '0.0%';
        const recognizedSharePct =
          totalRecNum > 0
            ? ((recognizedNum / totalRecNum) * 100).toLocaleString('zh-CN', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              }) + '%'
            : '0.0%';

        return (
          <div key={name} className="ndi-ck-sched-cat-card">
            {/* 顶行：发光图标底座 + 粗体三化名称 + 横向圆角发光胶囊兑现率徽章 */}
            <div className="ndi-ck-sched-cat-top">
              <div className="ndi-ck-sched-cat-head-left">
                <div className="ndi-ck-sched-cat-hex" style={{ color: meta.color }}>
                  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
                    <polygon
                      points="24,2 43,13 43,35 24,46 5,35 5,13"
                      fill={meta.fill}
                      stroke={meta.color}
                      strokeWidth="1.6"
                    />
                    <polygon
                      points="24,7 38,15 38,33 24,41 10,33 10,15"
                      fill="none"
                      stroke={meta.color}
                      strokeWidth="0.9"
                      opacity="0.5"
                    />
                  </svg>
                  <span className="ndi-ck-sched-cat-hex-glyph" aria-hidden="true">
                    {meta.icon}
                  </span>
                </div>
                <span className="ndi-ck-sched-cat-name">{name}</span>
              </div>

              <span
                className="ndi-ck-sched-rate-pill ndi-ck-num"
                style={{
                  color: meta.color,
                  borderColor: `${meta.color}66`,
                  background: meta.fill,
                  boxShadow: `0 0 10px ${meta.color}33`,
                }}
              >
                兑现率 {rateText}
              </span>
            </div>

            {/* 中行：3 个并排深蓝微光数值槽（累计排产 / 累计计收 / 排产计收差额） */}
            <div className="ndi-ck-sched-cat-metrics ndi-ck-num">
              <div className="ndi-ck-sched-cat-slot" title={`累计排产 ${planned.wanText}`}>
                <span className="ndi-ck-sched-cat-metric-lbl">累计排产</span>
                <strong className="ndi-ck-sched-cat-metric-val" style={{ color: '#F8FAFC' }}>
                  {planned.value}
                  <span className="ndi-ck-sched-cat-metric-unit">{planned.unit}</span>
                </strong>
              </div>
              <div className="ndi-ck-sched-cat-slot" title={`累计计收 ${recognized.wanText}`}>
                <span className="ndi-ck-sched-cat-metric-lbl">累计计收</span>
                <strong className="ndi-ck-sched-cat-metric-val" style={{ color: meta.color }}>
                  {recognized.value}
                  <span className="ndi-ck-sched-cat-metric-unit">{recognized.unit}</span>
                </strong>
              </div>
              <div className="ndi-ck-sched-cat-slot" title={`排产计收差额 ${gap.wanText}`}>
                <span className="ndi-ck-sched-cat-metric-lbl">排产计收差额</span>
                <strong className="ndi-ck-sched-cat-metric-val" style={{ color: '#FCD34D' }}>
                  {gap.value}
                  <span className="ndi-ck-sched-cat-metric-unit">{gap.unit}</span>
                </strong>
              </div>
            </div>

            {/* 底行：加粗 8px 双轨发光胶囊对比条 + 占全国排产 / 占全国计收占比 */}
            <div className="ndi-ck-sched-cat-foot">
              <div className="ndi-ck-sched-bar-row">
                <div className="ndi-ck-sched-dual-track" aria-hidden="true">
                  <div
                    className="ndi-ck-sched-dual-fill"
                    style={{
                      width: `${plannedPct}%`,
                      background: 'linear-gradient(90deg, #0284C7 0%, #38BDF8 100%)',
                      boxShadow: '0 0 8px rgba(56, 189, 248, 0.55)',
                    }}
                  />
                </div>
                <span className="ndi-ck-sched-share ndi-ck-num">
                  占{plannedScopeLabel}排产{' '}
                  <strong style={{ color: '#38BDF8' }}>{plannedSharePct}</strong>
                </span>
              </div>
              <div className="ndi-ck-sched-bar-row">
                <div className="ndi-ck-sched-dual-track" aria-hidden="true">
                  <div
                    className="ndi-ck-sched-dual-fill"
                    style={{
                      width: `${recognizedPct}%`,
                      background: `linear-gradient(90deg, ${meta.barEnd} 0%, ${meta.color} 100%)`,
                      boxShadow: `0 0 8px ${meta.color}88`,
                    }}
                  />
                </div>
                <span className="ndi-ck-sched-share ndi-ck-num">
                  占{revenueScopeLabel}计收{' '}
                  <strong style={{ color: meta.color }}>{recognizedSharePct}</strong>
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function SchedulingCockpit() {
  useEffect(() => {
    const previous = document.title;
    document.title = '工业三化排产驾驶舱 · 联通格物';
    return () => {
      document.title = previous;
    };
  }, []);

  const [search, setSearch] = useSearchParams();
  const currentYear = Number(businessDate(new Date().toISOString()).slice(0, 4));
  const rawYear = search.get('year') ?? String(currentYear);
  const year = yearPattern.test(rawYear) ? rawYear : String(currentYear);
  const yearOptions = Array.from({ length: 6 }, (_, i) => String(currentYear + 1 - i));
  const from = `${year}-01`;
  const to = `${year}-12`;
  const [view, setView] = useState<{ key: string; data?: Overview; error?: string }>({ key: '' });
  const [attempt, setAttempt] = useState(0);
  const key = year + ':' + attempt;
  useCockpitRefresh(() => {
    if (view.key === key) setAttempt((n) => n + 1);
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchOverview(from, to, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setView({ key, data });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const error =
          cause instanceof ApiError && cause.status === 403
            ? '当前账号没有查看排产驾驶舱的权限。'
            : cause instanceof Error
              ? cause.message
              : '驾驶舱数据查询失败。';
        setView({ key, error });
      });
    return () => controller.abort();
  }, [from, to, key]);

  const result = view.key === key ? view.data : undefined;
  const error = view.key === key ? view.error : undefined;
  // TODO(DEV): 后端排产驾驶舱接口支持 province 查询参数与 authorizedProvinces 返回后，
  // 将 selectedProvince 纳入 key 与 fetchOverview 请求参数（刷新保持当前省分）。
  const { provinceScope } = useCockpitProvinceScope({
    scope: result
      ? result.productionScope === 'NATIONAL' || result.revenueScope === 'NATIONAL'
        ? 'NATIONAL'
        : result.productionScope
      : undefined,
    lockedProvinceName: result?.provinces.find((p) => p.province)?.name,
    disabled: view.key !== key,
  });

  return (
    <CockpitScreen
      id="scheduling-board"
      title={title}
      subtitle="INDUSTRIAL SCHEDULING COCKPIT"
      provinceScope={provinceScope}
      controls={
        <>
          {' '}
          <button
            type="button"
            className="ndi-ck-icon-btn"
            data-testid="scheduling-cockpit-refresh"
            aria-label="刷新数据"
            disabled={view.key !== key}
            onClick={() => setAttempt((n) => n + 1)}
          >
            刷新
          </button>{' '}
          <CockpitSelect
            aria-label="统计年份"
            style={{ width: 108 }}
            value={year}
            onChange={(nextYear) => setSearch({ year: nextYear }, { replace: true })}
            options={Array.from(new Set([...yearOptions, year])).map((value) => ({
              value,
              label: value + ' 年',
            }))}
          />
        </>
      }
      footer={
        result && (
          <>
            <span>
              按 {year} 年度统计 · 排产按排产月份，计收按费用账期 · 排产范围：
              {scopeNames[result.productionScope]} · 计收范围：{scopeNames[result.revenueScope]}
            </span>
            {result.empty && (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="所选年度内暂无数据" />
            )}
          </>
        )
      }
    >
      {result ? (
        <>
          <Metrics result={result} />

          {/* 100vh 比例化网格：上行 1.48fr（4.5fr:12.5fr:7fr）/ 下行 1fr 31省全量无滚动 */}
          <div className="ndi-ck-grid-scheduling">
            <div className="ndi-ck-grid-scheduling-top">
              <TechPanel
                title="三化排产／计收概览"
                icon={<PieChartOutlined />}
                note="排产 / 计收 / 差额"
              >
                <Categories
                  categories={result.categories}
                  totalPlanned={result.total.planned}
                  totalRecognized={result.total.recognized}
                  plannedScopeLabel={result.productionScope === 'NATIONAL' ? '全国' : '可见'}
                  revenueScopeLabel={result.revenueScope === 'NATIONAL' ? '全国' : '可见'}
                />
              </TechPanel>

              <TechPanel
                title={
                  (result.productionScope === 'NATIONAL' && result.revenueScope === 'NATIONAL'
                    ? '全国'
                    : '') + '三化排产计收区域分布'
                }
                icon={<CompassOutlined />}
                note="累计计收 · 万元"
              >
                <CockpitMap
                  provinces={result.provinces}
                  nationwide={result.revenueScope === 'NATIONAL'}
                />
              </TechPanel>

              <TechPanel
                title="省分排产计收 TOP 10"
                icon={<TrophyOutlined />}
                note="按累计计收 · 万元"
              >
                <ProvinceRanking provinces={result.provinces} />
              </TechPanel>
            </div>

            <TechPanel
              title="各省排产与计收"
              icon={<BarChartOutlined />}
              note={`${year} 年 · 按累计计收降序 · 全量 31 省`}
              className="ndi-ck-grid-scheduling-bottom"
            >
              <ProvinceComboChart provinces={result.provinces} />
            </TechPanel>
          </div>
        </>
      ) : (
        <Loading error={error} retry={() => setAttempt(attempt + 1)} />
      )}
    </CockpitScreen>
  );
}
