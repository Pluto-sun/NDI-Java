import { Alert, Button, Divider, Empty, Flex, Space, Spin, Tag, Typography } from 'antd';
import { usePagedList } from '../../shared/api/usePagedList';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { Gallery } from './Gallery';
import { mine, myDetail } from './api';
import { useEffect, useState } from 'react';
import type { Feedback } from './types';
import { categories, time, statuses, errorText } from './rules';
export function Mine() {
  const { rows, pagination, loading, refresh, result } = usePagedList(mine);
  return (
    <div data-testid="feedback-mine-list">
      <Button data-testid="feedback-mine-refresh" disabled={loading} onClick={refresh}>
        刷新
      </Button>
      {loading ? (
        <Spin />
      ) : !result ? (
        <Alert type="error" title="加载失败，请刷新重试" />
      ) : !rows.length ? (
        <Empty description="暂无意见，切换到「提交意见」告诉我们您的想法" />
      ) : (
        rows.map((row) => <MineItem key={row.id} initial={row} refresh={refresh} />)
      )}
      {result && result.totalElements > 0 && (
        <LedgerPagination testIdPrefix="feedback-mine" label="我的意见" {...pagination} />
      )}
    </div>
  );
}

function MineItem({ initial, refresh }: { initial: Feedback; refresh: () => void }) {
  const [row, setRow] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    myDetail(row.id, controller.signal)
      .then((latest) => {
        if (!controller.signal.aborted) {
          setRow(latest);
          setError('');
        }
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        if (e.status === 404 || e.status === 403) refresh();
        else setError(errorText(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loading, row.id, refresh]);
  return (
    <article data-testid="feedback-mine-item" style={{ overflowWrap: 'anywhere' }}>
      <Divider />
      {error && <Alert type="error" title={error} />}
      <Flex justify="space-between">
        <Space>
          {time(row.submittedAt)}
          <Tag>{categories[row.category]}</Tag>
          <Button
            type="link"
            size="small"
            loading={loading}
            disabled={loading}
            data-testid="feedback-item-refresh"
            onClick={() => setLoading(true)}
          >
            刷新处理结果
          </Button>
        </Space>
        <Tag>{statuses.find((item) => item.value === row.status)?.label ?? '待处理'}</Tag>
      </Flex>
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{row.content}</Typography.Paragraph>
      <Gallery row={row} />
      {row.adminReply && (
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>
          管理员回复：{row.adminReply}
        </Typography.Paragraph>
      )}
    </article>
  );
}
