import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CockpitBoard } from '../../shared/ui/CockpitBoard';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { loadOverview, number, type WangwuOverview } from './api';
import { WangwuMap } from './WangwuMap';
import brain from '../scheduling-cockpit/assets/brain-circuit.svg';
import layers from '../scheduling-cockpit/assets/layers.svg';
import gauge from '../scheduling-cockpit/assets/gauge.svg';
import database from '../scheduling-cockpit/assets/database.svg';
import radio from '../scheduling-cockpit/assets/radio-tower.svg';
import './wangwu-cockpit.css';
const scopeNames = { NATIONAL: '全国', PROVINCE: '授权省分', CITY: '本地市' };
const states = ['已上线', '已完成', '开发中', '未填写'];
function States({ data }: { data: WangwuOverview }) {
  const max = Math.max(
    1,
    ...data.stages.flatMap((s) => [s.live, s.completed, s.developing, s.unspecified]),
  );
  return (
    <section className="ww-panel ww-states" aria-label="智能体状态概览">
      <h2>智能体状态概览</h2>
      <div className="ww-statuses">
        {data.statuses.map((s, i) => (
          <div key={s.name} className={'ww-state-' + i}>
            <strong>{number(s.count)}</strong>
            <span>{s.name}</span>
          </div>
        ))}
      </div>
      <div className="ww-chart-legend">
        {states.map((s, i) => (
          <span key={s}>
            <i className={'ww-state-' + i} />
            {s}
          </span>
        ))}
      </div>
      <div
        className="ww-state-chart"
        role="img"
        aria-label={data.stages
          .map(
            (s) =>
              `${s.name}：已上线${s.live}，已完成${s.completed}，开发中${s.developing}，未填写${s.unspecified}`,
          )
          .join('；')}
      >
        {data.stages.map((s) => (
          <div className="ww-stage" key={s.name}>
            <div className="ww-bars">
              {[s.live, s.completed, s.developing, s.unspecified].map((count, i) => (
                <div
                  className={'ww-bar ww-state-' + i}
                  key={i}
                  style={{ height: `${(count / max) * 100}%` }}
                  title={states[i] + ' ' + count}
                >
                  <span>{count || ''}</span>
                </div>
              ))}
            </div>
            <span>{s.name}</span>
          </div>
        ))}
      </div>
      <p className="ww-note">
        待开发 {data.quality.pending} 条已并入开发中；状态未填 {data.quality.missingStatus}{' '}
        条，环节未分类 {data.quality.missingStage} 条。
      </p>
    </section>
  );
}
function CustomerTokens({ data }: { data: WangwuOverview }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const max = Math.max(1, ...data.customerTokens.map((r) => Number(r.amount)));
  return (
    <section
      id="ww-customer-tokens"
      tabIndex={-1}
      className="ww-panel ww-tokens"
      aria-label="客户累计 Token 使用分析"
    >
      <header>
        <h2>客户维度 · 累计 Token 使用分析</h2>
        <span>按客户汇总后展开智能体 · 单位：万 Token</span>
      </header>
      <div className="ww-token-scroll" tabIndex={0} aria-label="客户用量表格滚动区域">
        <table>
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '33%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '14%' }} />
          </colgroup>
          <thead>
            <tr>
              {[
                '排名',
                '最终客户 / 智能体',
                '已上线智能体',
                '累计 Token（万）',
                '客户用量分布',
                '操作',
              ].map((t) => (
                <th scope="col" key={t}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.customerTokens.map((row, index) => (
              <CustomerRows
                key={row.name}
                row={row}
                index={index}
                max={max}
                open={expanded.has(row.name)}
                toggle={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (next.has(row.name)) next.delete(row.name);
                    else next.add(row.name);
                    return next;
                  })
                }
              />
            ))}
            {!data.customerTokens.length && (
              <tr>
                <td colSpan={6}>暂无可见的已上线智能体记录</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="ww-note">
        仅汇总已登记月份，不代表完整实际消耗。尚无 Token 登记的已上线记录{' '}
        {data.quality.agentsWithoutTokens} 条；客户未填记录 {data.quality.missingCustomer}{' '}
        条仍保留在智能体总数中。
      </p>
    </section>
  );
}
function CustomerRows({
  row,
  index,
  max,
  open,
  toggle,
}: {
  row: WangwuOverview['customerTokens'][number];
  index: number;
  max: number;
  open: boolean;
  toggle: () => void;
}) {
  return (
    <>
      <tr>
        <td>
          <span className="ww-rank">{String(index + 1).padStart(2, '0')}</span>
        </td>
        <th scope="row">
          <span className="ww-ellipsis" tabIndex={0} title={row.name}>
            {row.name}
          </span>
        </th>
        <td>{row.count} 个</td>
        <td className="ww-amount">{number(row.amount)}</td>
        <td>
          <div className="ww-track">
            <i style={{ width: `${(Number(row.amount) / max) * 100}%` }} />
          </div>
        </td>
        <td>
          <button
            aria-expanded={open}
            aria-label={(open ? '收起' : '展开') + row.name}
            onClick={toggle}
          >
            {open ? '收起' : '展开智能体'}
          </button>
        </td>
      </tr>
      {open &&
        row.agents.map((agent) => (
          <tr className="ww-agent-row" key={agent.id}>
            <td />
            <th scope="row">
              <span className="ww-ellipsis" title={agent.name} tabIndex={0}>
                {agent.name}
              </span>
              <small>{agent.stage}</small>
            </th>
            <td>1 个</td>
            <td className="ww-amount">
              {number(agent.amount)}
              {!agent.tokenRecords && <small>尚无登记</small>}
            </td>
            <td />
            <td>
              <Link
                to={'/capability/agents-live/' + agent.id}
                target="_blank"
                rel="noopener noreferrer"
              >
                查看记录
              </Link>
            </td>
          </tr>
        ))}
    </>
  );
}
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
          icon: brain,
        },
        { label: '组件总数', value: '0', unit: '个', hint: '暂未接入', icon: layers },
        {
          label: '累计 Token 总量',
          value: number(
            Number(data.tokenAmount) >= 10000 ? Number(data.tokenAmount) / 10000 : data.tokenAmount,
          ),
          unit: Number(data.tokenAmount) >= 10000 ? '亿' : '万',
          hint: number(data.tokenAmount) + ' 万 Token',
          icon: gauge,
        },
        {
          label: '服务客户数',
          value: number(data.customers),
          unit: '家',
          hint: '按最终客户名称去重',
          icon: database,
        },
        {
          label: '参与省份数',
          value: number(data.provinces),
          unit: '个',
          hint: '智能体覆盖 + 万悟已部署',
          icon: radio,
        },
      ]
    : [];
  return (
    <CockpitBoard
      label="万悟能力指标驾驶舱"
      testId="wangwu-board"
      height={960}
      className="ww-board"
    >
      <a className="ww-skip" href="#ww-customer-tokens">
        跳至客户用量分析
      </a>
      <header className="ww-header">
        <Link to="/workbench/capability" className="ww-brand">
          联通格物
        </Link>
        <h1>万悟工业智能体平台</h1>
        <div className="ww-controls">
          <span>{data ? scopeNames[data.scope] : '当前可见范围'}</span>
          <button disabled={busy} onClick={() => void refresh()}>
            {busy ? '刷新中…' : '刷新数据'}
          </button>
          <button
            onClick={() => {
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              ).catch(() => {});
            }}
          >
            全屏
          </button>
        </div>
      </header>
      {data ? (
        <>
          <section className="ww-metrics" aria-label="能力核心指标">
            {metrics.map((m) => (
              <article key={m.label}>
                <img src={m.icon} alt="" width={34} height={34} />
                <div>
                  <h2>{m.label}</h2>
                  <strong>{m.value}</strong>
                  <span>{m.unit}</span>
                  <p title={m.hint}>{m.hint}</p>
                </div>
              </article>
            ))}
          </section>
          <div className="ww-middle">
            <States data={data} />
            <section className="ww-panel ww-map-panel" aria-label="省分 Token 分布">
              <header>
                <h2>省分累计 Token 分布</h2>
                <span>{scopeNames[data.scope]}可见范围</span>
              </header>
              <WangwuMap regions={data.regions} />
            </section>
            <section className="ww-panel ww-ranking" aria-label="客户已上线智能体排行">
              <h2>客户维度 · 已上线智能体</h2>
              <p className="ww-note">按最终客户分组 · 单位：个</p>
              <ol>
                {data.customerRanking.slice(0, 10).map((r, i) => (
                  <li key={r.name}>
                    <span className="ww-rank">{String(i + 1).padStart(2, '0')}</span>
                    <span title={r.name} tabIndex={0} className="ww-ellipsis">
                      {r.name}
                    </span>
                    <strong>{r.count}</strong>
                    <div className="ww-track">
                      <i
                        style={{
                          width: `${(r.count / Math.max(1, data.customerRanking[0]?.count ?? 0)) * 100}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
              {!data.customerRanking.length && <p className="ww-empty">暂无已填写客户的上线记录</p>}
            </section>
          </div>
          <CustomerTokens data={data} />
          <footer className="ww-footer">
            <span>当前台账状态 · Token 为全部已登记月份累计 · 组件暂未接入 · 评审不参与统计</span>
            <span>
              {error ? (
                <span role="alert">{error}（暂显示上次成功数据）</span>
              ) : (
                '更新于 ' +
                new Date(data.generatedAt).toLocaleString('zh-CN', {
                  timeZone: 'Asia/Shanghai',
                  hour12: false,
                })
              )}
            </span>
          </footer>
        </>
      ) : (
        <div className="ww-loading" role={error ? 'alert' : 'status'}>
          <p>{error || '正在加载万悟能力指标…'}</p>
          {error && <button onClick={() => void refresh()}>重新加载</button>}
        </div>
      )}
    </CockpitBoard>
  );
}
