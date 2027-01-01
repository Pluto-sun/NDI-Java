import { usePermissions } from '../../shared/auth/PermissionContext';
import { Link } from 'react-router-dom';
import { Button, Empty, Table } from 'antd';
import { DeploymentUnitOutlined, TableOutlined } from '@ant-design/icons';
import { Details } from '../../shared/cockpit/Cockpit';
import { DARK_AXIS_COMMON, DARK_TOOLTIP_STYLE, TechPanel } from '../../shared/cockpit/CockpitShell';
import { Chart } from '../../shared/cockpit/Chart';
import { number, type WangwuOverview } from './api';

const STATUS_COLORS = ['#00E5FF', '#2DD4BF', '#38BDF8', '#A78BFA'];

export function States({ data, className = '' }: { data: WangwuOverview; className?: string }) {
  return (
    <TechPanel
      id="ww-states"
      title="年度新增智能体状态"
      icon={<DeploymentUnitOutlined />}
      className={className}
    >
      {/* 顶部 4 项紧凑状态指标（无嵌套 Card） */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 6,
          marginBottom: 8,
          flex: '0 0 auto',
        }}
      >
        {data.statuses.map((r, idx) => {
          const color = STATUS_COLORS[idx % STATUS_COLORS.length];
          return (
            <div
              key={r.name}
              style={{
                padding: '6px 8px',
                borderRadius: 4,
                background: 'rgba(8, 25, 58, 0.76)',
                border: `1px solid ${color}44`,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 12, color: '#CBD5E1', marginBottom: 2 }}>
                {r.name === '已上线' ? '新增上线' : r.name}
              </div>
              <strong className="ndi-ck-num" style={{ fontSize: 19, color }}>
                {r.count}
              </strong>
            </div>
          );
        })}
      </div>

      {/* 分环节状态分组柱图：flex: 1 撑满容器紧贴底部说明，零留白 */}
      <div style={{ flex: '1 1 auto', minHeight: 160, display: 'flex', flexDirection: 'column' }}>
        <Chart
          label="智能体环节状态分布"
          height="100%"
          option={{
            color: STATUS_COLORS,
            legend: {
              top: 2,
              right: 4,
              itemGap: 14,
              textStyle: { color: '#CBD5E1', fontSize: 12 },
              itemWidth: 10,
              itemHeight: 8,
            },
            grid: { top: 30, left: 38, right: 12, bottom: 26 },
            tooltip: { trigger: 'axis', confine: true, ...DARK_TOOLTIP_STYLE },
            xAxis: {
              type: 'category',
              data: data.stages.map((r) => r.name),
              ...DARK_AXIS_COMMON,
              axisLabel: { color: '#CBD5E1', fontSize: 12, interval: 0 },
            },
            yAxis: {
              type: 'value',
              minInterval: 1,
              ...DARK_AXIS_COMMON,
            },
            series: (
              [
                ['新增上线', 'live'],
                ['已完成', 'completed'],
                ['开发中', 'developing'],
                ['未填写', 'unspecified'],
              ] as const
            ).map(([name, key]) => ({
              name,
              type: 'bar',
              barMaxWidth: 14,
              itemStyle: { borderRadius: [3, 3, 0, 0] },
              data: data.stages.map((r) => r[key]),
            })),
          }}
        />
      </div>

      <div style={{ fontSize: 12, color: '#94A3B8', paddingTop: 4, flex: '0 0 auto' }}>
        待开发 {data.quality.pending} 条已并入开发中；状态未填 {data.quality.missingStatus}{' '}
        条，环节未分类 {data.quality.missingStage} 条。
      </div>
    </TechPanel>
  );
}

export function CustomerTokens({
  data,
  className = '',
}: {
  data: WangwuOverview;
  className?: string;
}) {
  const { hasPermission } = usePermissions();
  const maxToken = Math.max(1e-6, ...data.customerTokens.map((r) => Number(r.amount)));

  return (
    <TechPanel
      id="ww-customer-tokens"
      title="客户维度 · 年度 Token 使用分析"
      icon={<TableOutlined />}
      note="单位：万 Token"
      className={className}
    >
      <div className="ndi-ck-table-fill">
        <Details
          rowKey="name"
          dataSource={data.customerTokens}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty description="暂无可见的已上线智能体记录" /> }}
          columns={[
            {
              title: '排名',
              width: 58,
              fixed: 'left',
              render: (_, _r, i) => {
                const rank = i + 1;
                const cls = rank <= 3 ? `rank-${rank}` : 'rank-other';
                return (
                  <span
                    className={`ndi-ck-medal ndi-ck-num ${cls}`}
                    style={{ width: 22, height: 24, fontSize: 12 }}
                  >
                    {rank}
                  </span>
                );
              },
            },
            { title: '最终客户 / 智能体', dataIndex: 'name', rowScope: 'row', width: 230 },
            { title: '已上线智能体', dataIndex: 'count', width: 112, align: 'right' },
            {
              title: '年度 Token（万）',
              dataIndex: 'amount',
              width: 148,
              align: 'right',
              render: (v: string) => (
                <strong className="ndi-ck-num" style={{ color: '#00E5FF' }}>
                  {number(v)}
                </strong>
              ),
            },
            {
              title: '客户用量分布',
              width: 200,
              render: (_, r) => {
                const pct = Math.max(2, Math.min(100, (Number(r.amount) / maxToken) * 100));
                return (
                  <div className="ndi-ck-bar-track" style={{ height: 7 }}>
                    <div className="ndi-ck-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                );
              },
            },
            // 将展开操作列显式放置在最右侧，恢复第1列排名、第2列最终客户标准顺序
            Table.EXPAND_COLUMN,
          ]}
          components={{
            ExpandIcon: ({ expanded, onClick, record, expandable, type }) =>
              expandable && type === 'row' ? (
                <Button
                  size="small"
                  type="link"
                  style={{ color: '#38BDF8', padding: '0 4px', fontSize: 12.5 }}
                  aria-expanded={expanded}
                  aria-label={(expanded ? '收起' : '展开') + record.name}
                  onClick={onClick}
                >
                  {expanded ? '收起' : '展开智能体'}
                </Button>
              ) : null,
          }}
          expandable={{
            columnTitle: '操作',
            columnWidth: 96,
            expandedRowRender: (r) => (
              <Details
                rowKey="id"
                dataSource={r.agents}
                columns={[
                  { title: '智能体', dataIndex: 'name', rowScope: 'row' },
                  { title: '环节', dataIndex: 'stage' },
                  {
                    title: '年度 Token（万）',
                    align: 'right',
                    render: (_, a) => (
                      <span className="ndi-ck-num">
                        {number(a.amount)}
                        {!a.tokenRecords && ' 尚无登记'}
                      </span>
                    ),
                  },
                  {
                    title: '操作',
                    render: (_, a) =>
                      hasPermission('capability.agents_live:view') && (
                        <Link
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#00E5FF' }}
                          to={`/capability/agents-live/${a.id}?year=${data.year}&yearBasis=${a.tokenRecords ? 'token' : 'live'}`}
                        >
                          查看记录
                        </Link>
                      ),
                  },
                ]}
              />
            ),
          }}
        />
      </div>
      <div style={{ fontSize: 12, color: '#94A3B8', paddingTop: 5, flex: '0 0 auto' }}>
        仅汇总已登记月份，不代表完整实际消耗。尚无年度 Token 登记的新增上线记录{' '}
        {data.quality.agentsWithoutTokens} 条；客户未填记录 {data.quality.missingCustomer}{' '}
        条仍计入年度新增。
      </div>
    </TechPanel>
  );
}
