import { STAGE_ACTIVITY_COLORS, STAGE_LABELS } from '../../shared/projects/stageMeta';
import { Button, Descriptions, Drawer, Empty, Tag } from 'antd';
import { ThunderboltOutlined } from '@ant-design/icons';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { formatWan as amount } from '../../shared/cockpit/moneyFormat';
import { dateTime } from '../../shared/ui/format';
import { TechPanel } from '../../shared/cockpit/CockpitShell';
import {
  dashboardApi,
  dashboardProducts,
  type DashboardActivity,
  type DashboardFilter,
} from './dashboardApi';

const eventLabels: Record<string, string> = {
  PROJECT_CREATED: '新增',
  PROJECT_PROFILE_UPDATED: '资料变更',
  STAGE_ADVANCEMENT_APPROVED: '阶段推进',
  MAJOR_CHANGE_APPROVED: '重大变更',
  PROJECT_PEOPLE_UPDATED: '人员配置',
};

const stageName = (code: string | null) => STAGE_LABELS[code ?? ''] ?? '—';

import { useImperativeHandle, type Ref } from 'react';
export function DashboardActivities({
  refreshRef,
  filter,
  stageLabel,
}: {
  refreshRef: Ref<() => void>;
  filter: DashboardFilter;
  stageLabel: string;
}) {
  const [selected, setSelected] = useState<DashboardActivity | null>(null);

  const load = useCallback(
    (signal: AbortSignal) => dashboardApi.activities(filter, signal),
    [filter],
  );
  const { data, busy, error, refresh } = useLiveQuery(load, '近期变动加载失败');
  useImperativeHandle(
    refreshRef,
    () => () => {
      if (!busy) void refresh();
    },
    [refresh, busy],
  );

  const rows = (data ?? []).map((row) => {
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
    const displayAmount =
      row.afterAmount !== null
        ? `${amount(row.afterAmount)}万元`
        : delta !== null
          ? `${delta > 0 ? '+' : ''}${amount(delta)}万元`
          : '—';
    return {
      ...row,
      categories: categories.join('、') || '—',
      productNames: products.map((i) => i.label).join('、') || '—',
      deltaText: delta === null ? '—' : `${delta > 0 ? '+' : ''}${amount(delta)} 万元`,
      displayAmount,
    };
  });

  return (
    <TechPanel
      title={`近期商机变动情况${stageLabel}`}
      icon={<ThunderboltOutlined />}
      testId="dashboard-activities"
      note={`共 ${rows.length} 条`}
    >
      {error && <Feedback tone="error">{error}</Feedback>}
      {busy && !data ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="所选月份及阶段暂无已生效变动" />
      ) : (
        <div className="ndi-ck-activity-list" role="list" aria-label="近期商机变动">
          {rows.slice(0, 50).map((row) => {
            const badgeStage = row.afterStage ?? row.beforeStage;
            const badgeText = badgeStage
              ? stageName(badgeStage)
              : (eventLabels[row.eventType] ?? '变更');
            const badgeColor = (badgeStage && STAGE_ACTIVITY_COLORS[badgeStage]) || '#38BDF8';
            return (
              <button
                key={row.id}
                type="button"
                role="listitem"
                className="ndi-ck-activity-row"
                onClick={() => setSelected(row)}
              >
                <span
                  className="ndi-ck-stage-badge"
                  style={{ color: badgeColor, background: `${badgeColor}1A` }}
                >
                  {badgeText}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="ndi-ck-activity-name" title={row.projectName}>
                    {row.projectName}
                  </div>
                  <div className="ndi-ck-activity-meta">
                    {row.province} · {eventLabels[row.eventType] ?? '商机变更'} ·{' '}
                    {dateTime(row.occurredAt).slice(5, 16)}
                  </div>
                </div>
                <span className="ndi-ck-activity-amount ndi-ck-num">{row.displayAmount}</span>
              </button>
            );
          })}
        </div>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.projectName ?? '商机变动详情'}
        size={460}
        extra={
          selected && (
            <Link to={`/opportunities/${selected.projectId}`}>
              <Button type="primary" size="small">
                查看商机台账
              </Button>
            </Link>
          )
        }
      >
        {selected && (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="变动类型">
              <Tag color="cyan">{eventLabels[selected.eventType] ?? '商机变更'}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="变动时间">{dateTime(selected.occurredAt)}</Descriptions.Item>
            <Descriptions.Item label="所属省份">{selected.province || '—'}</Descriptions.Item>
            <Descriptions.Item label="所属行业">{selected.industry || '—'}</Descriptions.Item>
            <Descriptions.Item label="商机负责人">{selected.leaderName || '—'}</Descriptions.Item>
            <Descriptions.Item label="变动前状态">
              {stageName(selected.beforeStage)}
              {selected.beforeAmount === null ? '' : ` / ${amount(selected.beforeAmount)} 万元`}
            </Descriptions.Item>
            <Descriptions.Item label="变动后状态">
              {stageName(selected.afterStage)}
              {selected.afterAmount === null ? '' : ` / ${amount(selected.afterAmount)} 万元`}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </TechPanel>
  );
}
