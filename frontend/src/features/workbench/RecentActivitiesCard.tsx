import { Button } from 'antd';
import { Details } from '../../shared/cockpit/Cockpit';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { projectsApi } from '../../shared/cockpit/api';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { dateTime } from '../../shared/ui/format';

const PAGE_SIZE = 20;

export function RecentActivitiesCard() {
  const {
    data: items,
    busy,
    error,
    refresh,
  } = useLiveQuery(projectsApi.recentActivities, '近期项目变动加载失败');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  return (
    <section aria-labelledby="recent-activities-title" aria-busy={busy}>
      <div>
        <div>
          <h2 id="recent-activities-title">近期项目变动</h2>
          <p>近 30 天已生效的项目操作，按当前数据权限展示，每 30 秒自动刷新。</p>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setVisibleCount(PAGE_SIZE);
            void refresh();
          }}
        >
          {busy ? '刷新中…' : '刷新动态'}
        </Button>
      </div>
      {error && (
        <Feedback tone="error">
          {error}
          {items && ' 当前保留上次成功结果，数据未更新。'}
        </Feedback>
      )}
      {items === null ? (
        !error && <Loading />
      ) : items.length === 0 ? (
        <p>近 30 天暂无项目变动。</p>
      ) : (
        <>
          <Details
            dataSource={items.slice(0, visibleCount)}
            rowKey={(r) => [r.projectId, r.occurredAt, r.summary, r.operatorName].join('-')}
            columns={[
              {
                title: '项目',
                render: (_, r) => (
                  <Link to={'/projects/' + r.projectId}>
                    {r.projectName} · {r.projectCode}
                  </Link>
                ),
              },
              { title: '时间', render: (_, r) => dateTime(r.occurredAt) },
              { title: '属地', render: (_, r) => r.province + ' · ' + r.city },
              { title: '变动', dataIndex: 'summary' },
              { title: '操作人', dataIndex: 'operatorName' },
            ]}
          />
          {items.length > visibleCount && (
            <Button onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
              加载更多（剩余 {items.length - visibleCount} 条）
            </Button>
          )}
        </>
      )}
    </section>
  );
}
