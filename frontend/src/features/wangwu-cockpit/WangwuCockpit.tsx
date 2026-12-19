import { Button, Flex, Alert } from 'antd';
import { Indicators, Details } from '../../shared/cockpit/Cockpit';
import { Board, Panel, Loading } from '../../shared/cockpit/Panels';
import { States, CustomerTokens } from './WangwuPanels';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { loadOverview, number, type WangwuOverview } from './api';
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
  const metrics = data
    ? [
        {
          label: '智能体总数',
          value: number(data.agents),
          unit: '个',
          hint: '已上线 + 开发中台账',
        },
        {
          label: '累计 Token 总量',
          value: number(
            Number(data.tokenAmount) >= 10000 ? Number(data.tokenAmount) / 10000 : data.tokenAmount,
          ),
          unit: Number(data.tokenAmount) >= 10000 ? '亿' : '万',
          hint: number(data.tokenAmount) + ' 万 Token',
        },
        {
          label: '服务客户数',
          value: number(data.customers),
          unit: '家',
          hint: '按最终客户名称去重',
        },
        {
          label: '参与省份数',
          value: number(data.provinces),
          unit: '个',
          hint: '智能体覆盖 + 万悟已部署',
        },
      ]
    : [];
  return (
    <Board
      id="wangwu-board"
      title="万悟工业智能体平台"
      controls={
        <Flex gap={12}>
          <Link to="/workbench">联通格物</Link>
          <span>{data ? scopeNames[data.scope] : '当前可见范围'}</span>
          <Button loading={busy} onClick={() => void refresh()}>
            刷新数据
          </Button>
          <Button
            onClick={() =>
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              ).catch(() => {})
            }
          >
            全屏
          </Button>
        </Flex>
      }
    >
      <a href="#ww-customer-tokens">跳至客户用量分析</a>
      {data ? (
        <>
          <section aria-label="能力核心指标">
            <Indicators
              items={metrics.map((m, i) => ({
                label: m.label,
                href: ['#ww-states', '#ww-customer-tokens', '#ww-ranking', '#ww-map'][i],
                values: [{ title: m.hint, value: m.value, suffix: m.unit }],
              }))}
            />
          </section>
          <States data={data} />
          <Panel id="ww-map" title="省分 Token 分布" note={scopeNames[data.scope] + '可见范围'}>
            <WangwuMap regions={data.regions} />
          </Panel>
          <Panel id="ww-ranking" title="客户已上线智能体排行">
            <Details
              rowKey="name"
              dataSource={data.customerRanking.slice(0, 10)}
              columns={[
                { title: '客户', dataIndex: 'name', rowScope: 'row' },
                { title: '已上线智能体', dataIndex: 'count' },
              ]}
            />
          </Panel>
          <CustomerTokens data={data} />
          <footer>
            当前台账状态 · Token 为全部已登记月份累计 · 评审不参与统计
            {error ? (
              <Alert type="warning" title={error + '（暂显示上次成功数据）'} />
            ) : (
              <span>
                更新于{' '}
                {new Date(data.generatedAt).toLocaleString('zh-CN', {
                  timeZone: 'Asia/Shanghai',
                  hour12: false,
                })}
              </span>
            )}
          </footer>
        </>
      ) : (
        <Loading error={error} busy={busy} retry={refresh} label="重新加载" />
      )}
    </Board>
  );
}
