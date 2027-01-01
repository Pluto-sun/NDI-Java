import {
  CompassOutlined,
  EnvironmentOutlined,
  ReloadOutlined,
  RobotOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { useEffect } from 'react';
import { useAnnualScope } from '../../shared/cockpit/annualScope';
import { Loading } from '../../shared/cockpit/Panels';
import {
  CockpitScreen,
  KpiGrid,
  RankBarList,
  TechPanel,
  type KpiItem,
} from '../../shared/cockpit/CockpitShell';
import { States, CustomerTokens } from './WangwuPanels';

import { loadOverview, number } from './api';
import { WangwuMap } from './WangwuMap';

const scopeNames = { NATIONAL: '全国', PROVINCE: '授权省分', CITY: '本地市' };

export default function WangwuCockpit() {
  useEffect(() => {
    const previous = document.title;
    document.title = '万悟能力指标驾驶舱 · 联通格物';
    return () => {
      document.title = previous;
    };
  }, []);

  const { data, error, busy, refresh, yearSelect, provinceScope, selectedProvince } =
    useAnnualScope('wangwu', loadOverview);
  const live = data?.statuses.find((item) => item.name === '已上线')?.count ?? 0;
  const drills = [
    ['live', '新增上线', useLedgerDrill('live', data?.year)],
    ['development', '开发新增', useLedgerDrill('development', data?.year)],
    ['token', 'Token 用量', useLedgerDrill('token', data?.year)],
    ['deployment', '已部署（当前存量）', useLedgerDrill('deployment')],
  ] as const;
  const kpiItems: KpiItem[] = data
    ? [
        {
          label: '年度新增智能体',
          value: number(data.agents),
          unit: '个',
          subText: `新增上线 ${live} · 开发新增 ${data.agents - live}`,
          tone: 'cyan',
          icon: <RobotOutlined />,
        },
        {
          label: '年度 Token 用量',
          value: number(
            Number(data.tokenAmount) >= 10000 ? Number(data.tokenAmount) / 10000 : data.tokenAmount,
          ),
          unit: Number(data.tokenAmount) >= 10000 ? '亿' : '万',
          subText: `含往年上线 · ${number(data.tokenAmount)} 万 Token`,
          tone: 'amber',
          icon: <ThunderboltOutlined />,
        },
        {
          label: '年度新增智能体客户数',
          value: number(data.customers),
          unit: '家',
          subText: '按最终客户名称去重',
          tone: 'emerald',
          icon: <TeamOutlined />,
        },
        {
          label: '万悟已部署 · 当前存量',
          value: number(data.deployments),
          unit: '条',
          subText: `已部署 ${data.deployedProvinces} 省 · 综合参与 ${data.provinces} 省`,
          tone: 'blue',
          icon: <EnvironmentOutlined />,
        },
      ]
    : [];

  return (
    <CockpitScreen
      id="wangwu-board"
      title="万悟能力指标驾驶舱"
      subtitle="WANGWU AI AGENT COCKPIT"
      provinceScope={provinceScope}
      controls={
        <>
          <span className="ndi-ck-panel-note">统计年度</span>
          {yearSelect}
          <button
            type="button"
            className="ndi-ck-icon-btn"
            data-testid="wangwu-cockpit-refresh"
            aria-label="刷新数据"
            disabled={busy}
            onClick={() => void refresh()}
          >
            <ReloadOutlined spin={busy} aria-hidden="true" />
          </button>
        </>
      }
      footer={
        data && (
          <>
            <span>
              {data.year} 年 1–{data.currentMonth} 月新增及用量 · 部署为当前存量
            </span>
            <div className="ndi-ck-pill-group is-compact">
              {drills.map(
                ([key, label, open]) =>
                  open && (
                    <button
                      type="button"
                      key={key}
                      className="ndi-ck-pill"
                      data-testid={`wangwu-${key}-drill`}
                      onClick={() => void open(selectedProvince)}
                    >
                      {label}
                    </button>
                  ),
              )}
            </div>
            <span className="ndi-ck-num">
              更新于{' '}
              {new Date(data.generatedAt).toLocaleString('zh-CN', {
                timeZone: 'Asia/Shanghai',
                hour12: false,
              })}
            </span>
          </>
        )
      }
    >
      {data ? (
        <>
          <KpiGrid items={kpiItems} ariaLabel="能力核心指标" />

          {/* 3列2行非对称网格：右侧排行跨行通底，底表仅跨左+中列，底边严格齐平 */}
          <div className="ndi-ck-grid-wangwu">
            <States data={data} className="ndi-ck-wangwu-states" />

            <TechPanel
              id="ww-map"
              title="省分年度 Token 分布"
              icon={<CompassOutlined />}
              note={(selectedProvince || scopeNames[data.scope]) + '可见范围'}
              className="ndi-ck-wangwu-map"
            >
              <WangwuMap year={data.year} regions={data.regions} />
            </TechPanel>

            <TechPanel
              id="ww-ranking"
              title="客户维度 · 新增上线智能体排行"
              icon={<TrophyOutlined />}
              note={`共 ${data.customerRanking.length} 家`}
              className="ndi-ck-wangwu-ranking"
            >
              <RankBarList
                emptyText="暂无新增上线智能体客户排行"
                items={data.customerRanking.map((r) => ({
                  id: r.name,
                  name: r.name,
                  value: r.count,
                  displayValue: `${r.count} 个`,
                }))}
              />
            </TechPanel>

            <CustomerTokens data={data} className="ndi-ck-wangwu-tokens" />
          </div>
        </>
      ) : (
        <Loading error={error} busy={busy} retry={refresh} label="重新加载" />
      )}
    </CockpitScreen>
  );
}
