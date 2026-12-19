import { Alert, Button, Card, Empty, Space, Spin, Timeline, Typography } from 'antd';
import { useEffect, useState } from 'react';
import type { Page } from '../../shared/api/http';
import { dateTime } from '../../shared/ui/format';
import { ListPagination } from '../../shared/ui/ListPagination';
import { inactivityApi, type InactivityAudit } from './inactivityApi';

const ACTION_LABELS: Record<string, string> = {
  INACTIVITY_MANUAL_TRIGGER: '管理员手动演练',
  INACTIVITY_REMINDER_PROVINCE: '通知省分负责人',
  INACTIVITY_REMINDER_INTERFACE: '通知接口人',
  INACTIVITY_REMINDER_GROUP: '通知集团',
  INACTIVITY_FORWARD: '转发督办',
  INACTIVITY_RESOLVED: '督办闭环',
};

export function ProjectInactivityAuditPanel({
  projectId,
  revision = 0,
}: {
  projectId: string;
  revision?: number;
}) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Page<InactivityAudit> | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    inactivityApi
      .audit(projectId, page)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '督办审计加载失败');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, revision, page, retry]);

  return (
    <Card
      size="small"
      variant="outlined"
      aria-label="督办审计记录"
      title={<span style={{ fontSize: 14, fontWeight: 600 }}>督办审计记录</span>}
      style={{ borderColor: '#EAECEF' }}
    >
      <Space orientation="vertical" size={10} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          按时间倒序展示发送、转发、闭环和管理员演练记录。手动演练不改变项目实际最近变动时间。
        </Typography.Text>
        {error ? (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button size="small" onClick={() => setRetry((value) => value + 1)}>
                重新加载督办审计
              </Button>
            }
          />
        ) : busy ? (
          <div style={{ padding: '16px 0', textAlign: 'center' }}>
            <Spin />
          </div>
        ) : (
          result && (
            <>
              {result.items.length > 0 ? (
                <Timeline
                  items={result.items.map((item) => ({
                    key: item.id,
                    content: (
                      <Space orientation="vertical" size={2}>
                        <Space orientation="horizontal" size={8}>
                          <Typography.Text strong>
                            {ACTION_LABELS[item.action] ?? item.action}
                          </Typography.Text>
                          <Typography.Text type="secondary">{item.actorName}</Typography.Text>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {dateTime(item.occurredAt)}
                          </Typography.Text>
                        </Space>
                        <Typography.Text type="secondary">
                          {item.note || '未填写说明'}
                        </Typography.Text>
                      </Space>
                    ),
                  }))}
                />
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无督办审计记录" />
              )}
              {(result.totalPages ?? 0) > 1 && (
                <ListPagination
                  label="督办审计"
                  page={page}
                  totalPages={result.totalPages}
                  totalElements={result.totalElements}
                  onPageChange={setPage}
                />
              )}
            </>
          )
        )}
      </Space>
    </Card>
  );
}
