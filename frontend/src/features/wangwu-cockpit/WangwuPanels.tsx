import { Link } from 'react-router-dom';
import { Button, Empty, Progress } from 'antd';
import { Details, Indicators } from '../../shared/cockpit/Cockpit';
import { Panel } from '../../shared/cockpit/Panels';
import { Chart } from '../../shared/cockpit/Chart';
import { number, type WangwuOverview } from './api';
export function States({ data }: { data: WangwuOverview }) {
  return (
    <Panel id="ww-states" title="智能体状态概览">
      <Indicators
        items={data.statuses.map((r) => ({
          label: r.name,
          values: [{ title: '', value: r.count }],
        }))}
      />
      <Chart
        label="智能体环节状态分布"
        option={{
          legend: {},
          tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
          xAxis: { type: 'category', data: data.stages.map((r) => r.name) },
          yAxis: { type: 'value' },
          series: (
            [
              ['已上线', 'live'],
              ['已完成', 'completed'],
              ['开发中', 'developing'],
              ['未填写', 'unspecified'],
            ] as const
          ).map(([name, key]) => ({ name, type: 'bar', data: data.stages.map((r) => r[key]) })),
        }}
      />
      <p>
        待开发 {data.quality.pending} 条已并入开发中；状态未填 {data.quality.missingStatus}{' '}
        条，环节未分类 {data.quality.missingStage} 条。
      </p>
    </Panel>
  );
}
export function CustomerTokens({ data }: { data: WangwuOverview }) {
  return (
    <section id="ww-customer-tokens" tabIndex={-1} aria-label="客户累计 Token 使用分析">
      <Panel title="客户维度 · 累计 Token 使用分析" note="单位：万 Token">
        <Details
          rowKey="name"
          dataSource={data.customerTokens}
          locale={{ emptyText: <Empty description="暂无可见的已上线智能体记录" /> }}
          columns={[
            { title: '最终客户 / 智能体', dataIndex: 'name', rowScope: 'row' },
            { title: '排名', render: (_, r, i) => i + 1 },
            { title: '已上线智能体', dataIndex: 'count' },
            { title: '累计 Token（万）', dataIndex: 'amount', render: number },
            {
              title: '客户用量分布',
              render: (_, r) => (
                <Progress
                  showInfo={false}
                  percent={
                    (Number(r.amount) /
                      Math.max(1, ...data.customerTokens.map((r) => Number(r.amount)))) *
                    100
                  }
                />
              ),
            },
          ]}
          components={{
            ExpandIcon: ({ expanded, onClick, record, type, expandable }) =>
              type === 'row' && expandable ? (
                <Button
                  size="small"
                  aria-expanded={expanded}
                  aria-label={(expanded ? '收起' : '展开') + record.name}
                  onClick={onClick}
                >
                  {expanded ? '收起' : '展开智能体'}
                </Button>
              ) : null,
          }}
          expandable={{
            expandedRowRender: (r) => (
              <Details
                rowKey="id"
                dataSource={r.agents}
                columns={[
                  { title: '智能体', dataIndex: 'name', rowScope: 'row' },
                  { title: '环节', dataIndex: 'stage' },
                  {
                    title: '累计 Token（万）',
                    render: (_, a) => (
                      <>
                        {number(a.amount)}
                        {!a.tokenRecords && ' 尚无登记'}
                      </>
                    ),
                  },
                  {
                    title: '操作',
                    render: (_, a) => (
                      <Link
                        target="_blank"
                        rel="noopener noreferrer"
                        to={'/capability/agents-live/' + a.id}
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
        <p>
          仅汇总已登记月份，不代表完整实际消耗。尚无 Token 登记的已上线记录{' '}
          {data.quality.agentsWithoutTokens} 条；客户未填记录 {data.quality.missingCustomer}{' '}
          条仍保留在智能体总数中。
        </p>
      </Panel>
    </section>
  );
}
