import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Details } from '../../shared/cockpit/Cockpit';
import { Button, Card, Tag, Tooltip, Empty } from 'antd';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { amount, dateTime } from '../../shared/ui/format';
import { PROJECT_STAGE_TABS } from '../../shared/ui/ProjectStageTabs';
import { dashboardApi, dashboardProducts, type DashboardFilter } from './dashboardApi';

const eventLabels: Record<string, string> = {
  PROJECT_CREATED: '新增',
  PROJECT_PROFILE_UPDATED: '资料变更',
  STAGE_ADVANCEMENT_APPROVED: '阶段推进',
  MAJOR_CHANGE_APPROVED: '重大变更',
  PROJECT_PEOPLE_UPDATED: '人员配置',
};
const stageName = (code: string | null) =>
  code === 'TERMINATED'
    ? '已终止'
    : (PROJECT_STAGE_TABS.find((item) => item.code === code)?.label ?? '—');
export function DashboardActivities({
  filter,
  stageLabel,
}: {
  filter: DashboardFilter;
  stageLabel: string;
}) {
  const [from, setFrom] = useState(filter.from),
    [to, setTo] = useState(filter.to);
  const [range, setRange] = useState({ from, to });
  const load = useCallback(
    (signal: AbortSignal) => dashboardApi.activities({ ...filter, ...range }, signal),
    [filter, range],
  );
  const { data, busy, error } = useLiveQuery(load, '近期变动加载失败');
  return (
    <Card size="small" data-testid="dashboard-activities">
      <div>
        <h2>近期项目变动情况{stageLabel}</h2>
        <form
          style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}
          aria-label="近期变动时间筛选"
          onSubmit={(event) => {
            event.preventDefault();
            if (from && to && from <= to) setRange({ from, to });
          }}
        >
          <div style={{ width: 165 }}>
            变动月份起始
            <MonthPicker
              aria-label="变动月份起始"
              value={from}
              max={to}
              required
              onChange={(selectedMonth) => setFrom(selectedMonth)}
            />
          </div>
          <div style={{ width: 165 }}>
            变动月份结束
            <MonthPicker
              aria-label="变动月份结束"
              value={to}
              min={from}
              required
              onChange={(selectedMonth) => setTo(selectedMonth)}
            />
          </div>
          <Button type="primary" htmlType="submit" disabled={busy}>
            查询变动
          </Button>
        </form>
      </div>
      <p>
        按变动发生月份查询最近 100
        条已生效事件；待审批申请不计入。省份、行业、分类、责任人是当前主档信息，前后阶段与金额取生效事件；旧事件缺失值以“—”显示。
      </p>
      {error && <Feedback tone="error">{error}</Feedback>}
      {busy && !data && <Loading />}
      <Details
        aria-label="近期项目变动"
        locale={{ emptyText: <Empty description="所选月份及阶段暂无已生效变动" /> }}
        rowKey="id"
        dataSource={data?.map((row) => {
          const products = dashboardProducts.filter((item) =>
            row.products?.split(',').includes(item.code),
          );
          const categories = [
            ...new Set(
              products.map((item) =>
                item.code === 'NETWORK'
                  ? '网络化'
                  : ['BIG_DATA', 'WANGWU'].includes(item.code)
                    ? '智能化'
                    : '数字化',
              ),
            ),
          ];
          const delta =
            row.afterAmount === null
              ? null
              : row.beforeAmount === null
                ? row.eventType === 'PROJECT_CREATED'
                  ? row.afterAmount
                  : null
                : row.afterAmount - row.beforeAmount;
          return {
            ...row,
            categories: categories.join('、') || '—',
            productNames: products.map((i) => i.label).join('、') || '—',
            delta: delta === null ? '—' : (delta > 0 ? '+' : '') + amount(delta),
          };
        })}
        columns={[
          {
            title: '项目名称',
            width: 235,
            ellipsis: true,
            render: (_, row) => (
              <Tooltip title={row.projectName} trigger={['hover', 'focus']}>
                <Link
                  style={{
                    display: 'block',
                    maxWidth: 215,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  to={'/projects/' + row.projectId}
                >
                  {row.projectName}
                </Link>
              </Tooltip>
            ),
          },
          { title: '变动时间', render: (_, row) => dateTime(row.occurredAt) },
          {
            title: '变动类型',
            render: (_, row) => <Tag>{eventLabels[row.eventType] ?? '项目变更'}</Tag>,
          },
          { title: '省份', dataIndex: 'province' },
          { title: '所属行业', dataIndex: 'industry' },
          { title: '三化类别', dataIndex: 'categories' },
          { title: '产品', dataIndex: 'productNames' },
          { title: '变动金额（万元）', dataIndex: 'delta' },
          {
            title: '变动前状态',
            render: (_, r) =>
              stageName(r.beforeStage) +
              (r.beforeAmount === null ? '' : ' / ' + amount(r.beforeAmount) + ' 万元'),
          },
          {
            title: '变动后状态',
            render: (_, r) =>
              stageName(r.afterStage) +
              (r.afterAmount === null ? '' : ' / ' + amount(r.afterAmount) + ' 万元'),
          },
          { title: '项目负责人', dataIndex: 'leaderName' },
        ]}
      />
    </Card>
  );
}
