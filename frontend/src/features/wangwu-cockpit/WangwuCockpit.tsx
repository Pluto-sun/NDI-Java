import { useCockpitRefresh } from '../../shared/api/useCockpitRefresh';
import { Alert } from 'antd';
import {
  CompassOutlined,
  EnvironmentOutlined,
  ReloadOutlined,
  RobotOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { useEffect } from 'react';
import { Loading } from '../../shared/cockpit/Panels';
import {
  CockpitScreen,
  KpiGrid,
  RankBarList,
  TechPanel,
  useCockpitProvinceScope,
  type KpiItem,
} from '../../shared/cockpit/CockpitShell';
import { States, CustomerTokens } from './WangwuPanels';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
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

  const { data, error, busy, refresh } = useLiveQuery(loadOverview, '万悟能力驾驶舱加载失败');
  // TODO(DEV): 后端 /api/v1/capability/wangwu-cockpit 支持 province 查询参数与 authorizedProvinces 返回后，
  // 将 selectedProvince 传入 loadOverview 并在切换省分时触发刷新（30 分钟自动刷新与手动刷新保持当前省分）。
  const { provinceScope } = useCockpitProvinceScope({
    scope: data?.scope,
    lockedProvinceName: data?.regions[0]?.name,
    disabled: busy,
  });
  useCockpitRefresh(() => {
    if (!busy) void refresh();
  });

  const kpiItems: KpiItem[] = data
    ? [
        {
          label: '智能体总数',
          value: number(data.agents),
          unit: '个',
          subText: '已上线 + 开发中台账',
          tone: 'cyan',
          icon: <RobotOutlined />,
        },
        {
          label: '累计 Token 总量',
          value: number(
            Number(data.tokenAmount) >= 10000 ? Number(data.tokenAmount) / 10000 : data.tokenAmount,
          ),
          unit: Number(data.tokenAmount) >= 10000 ? '亿' : '万',
          subText: `${number(data.tokenAmount)} 万 Token`,
          tone: 'amber',
          icon: <ThunderboltOutlined />,
        },
        {
          label: '服务客户数',
          value: number(data.customers),
          unit: '家',
          subText: '按最终客户名称去重',
          tone: 'emerald',
          icon: <TeamOutlined />,
        },
        {
          label: '参与省份数',
          value: number(data.provinces),
          unit: '个',
          subText: '智能体覆盖 + 万悟已部署',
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
          <span className="ndi-ck-panel-note">
            {data ? `${scopeNames[data.scope]}可见范围` : '当前可见范围'}
          </span>
          <button
            type="button"
            className="ndi-ck-icon-btn"
            data-testid="wangwu-cockpit-refresh"
            aria-label="刷新数据"
            disabled={busy}
            onClick={() => void refresh()}
          >
            <ReloadOutlined spin={busy} aria-hidden="true" />
            <span>刷新</span>
          </button>
        </>
      }
      footer={
        data && (
          <>
            <span>当前台账状态 · Token 为全部已登记月份累计 · 评审不参与统计</span>
            {error ? (
              <Alert type="warning" title={error + '（暂显示上次成功数据）'} />
            ) : (
              <span className="ndi-ck-num">
                更新于{' '}
                {new Date(data.generatedAt).toLocaleString('zh-CN', {
                  timeZone: 'Asia/Shanghai',
                  hour12: false,
                })}
              </span>
            )}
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
              title="省分累计 Token 分布"
              icon={<CompassOutlined />}
              note={scopeNames[data.scope] + '可见范围'}
              className="ndi-ck-wangwu-map"
            >
              <WangwuMap regions={data.regions} />
            </TechPanel>

            <TechPanel
              id="ww-ranking"
              title="客户维度 · 已上线智能体排行"
              icon={<TrophyOutlined />}
              note={`共 ${data.customerRanking.length} 家`}
              className="ndi-ck-wangwu-ranking"
            >
              <RankBarList
                emptyText="暂无已上线智能体客户排行"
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
