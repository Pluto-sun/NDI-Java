import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../../shared/api/http';
import { businessDate } from '../../shared/ui/format';
import { CockpitMap, ProvinceRanking } from './CockpitRegions';
import { ProvinceComboChart } from './ProvinceComboChart';
import { fetchOverview, formatMoney, formatRate, type Overview } from './overview';
import { Indicators } from '../../shared/cockpit/Cockpit';
import { Board, Panel, Loading } from '../../shared/cockpit/Panels';
import { Select, Flex, Empty } from 'antd';
const title = '工业三化排产驾驶舱';
const yearPattern = /^(?:19\d{2}|[2-9]\d{3})$/;
const scopeNames = { NATIONAL: '全国', PROVINCE: '本账号可见省分', CITY: '本账号可见地市' };

function Metrics({ result }: { result: Overview }) {
  const { total } = result;
  const values = [
    {
      label: '累计排产金额',
      value: formatMoney(total.planned),
      unit: '亿元',
      full: total.planned,
    },
    {
      label: '累计计收金额',
      value: formatMoney(total.recognized),
      unit: '亿元',
      full: total.recognized,
    },
    {
      label: '排产项目数',
      value: result.plannedProjects.toLocaleString('zh-CN'),
      unit: '个',
    },
    {
      label: '计收项目数',
      value: result.recognizedProjects.toLocaleString('zh-CN'),
      unit: '个',
    },
    {
      label: '排产计收差额',
      value: formatMoney(total.gap),
      unit: '亿元',
      full: total.gap,
    },
    { label: '兑现率', value: formatRate(total.rate), unit: '' },
  ];

  return (
    <section aria-label="累计指标">
      <Indicators
        items={values.map(({ label, value, unit, full }) => ({
          label,
          values: [
            {
              title: '',
              value,
              suffix: unit,
              hint: full === undefined ? value : formatMoney(full, '万') + ' 万元',
            },
          ],
        }))}
      />
    </section>
  );
}
function Categories({ categories }: { categories: Overview['categories'] }) {
  return (
    <Indicators
      items={categories.map(({ name, amounts }) => ({
        label: name,
        values: [
          {
            title: '排产',
            value: formatMoney(amounts.planned),
            hint: formatMoney(amounts.planned, '万') + ' 万元',
          },
          {
            title: '计收',
            value: formatMoney(amounts.recognized),
            hint: formatMoney(amounts.recognized, '万') + ' 万元',
          },
          { title: '兑现率', value: formatRate(amounts.rate) },
        ],
      }))}
    />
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

  return (
    <Board
      id="scheduling-board"
      title={title}
      controls={
        <Flex gap={12} align="center">
          总体概览
          <Select
            aria-label="统计年份"
            style={{ width: 130 }}
            value={year}
            onChange={(year) => setSearch({ year }, { replace: true })}
            options={Array.from(new Set([...yearOptions, year])).map((value) => ({
              value,
              label: value + ' 年',
            }))}
          />
        </Flex>
      }
    >
      {result ? (
        <>
          <Metrics result={result} />

          <Panel title="三化排产／计收概览" note="累计 · 亿元">
            <Categories categories={result.categories} />
          </Panel>
          <Panel
            title={
              (result.productionScope === 'NATIONAL' && result.revenueScope === 'NATIONAL'
                ? '全国'
                : '') + '三化排产计收区域分布'
            }
            note="累计计收金额 · 亿元"
          >
            <CockpitMap
              provinces={result.provinces}
              nationwide={result.revenueScope === 'NATIONAL'}
            />
          </Panel>
          <Panel title="省分排产计收 TOP 10" note="按累计计收排序 · 金额单位：亿元">
            <ProvinceRanking provinces={result.provinces} />
          </Panel>

          <Panel title="各省排产与计收" note={`${year} 年 · 按累计计收降序 · 31 省`}>
            <ProvinceComboChart provinces={result.provinces} />
          </Panel>
          <footer>
            按 {year} 年度统计 · 排产按排产月份，计收按费用账期 · 排产范围：
            {scopeNames[result.productionScope]} · 计收范围：{scopeNames[result.revenueScope]}
            {result.empty && <Empty description="所选年度内暂无数据" />}
          </footer>
        </>
      ) : (
        <Loading error={error} retry={() => setAttempt(attempt + 1)} />
      )}
    </Board>
  );
}
