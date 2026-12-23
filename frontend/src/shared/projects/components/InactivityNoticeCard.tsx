import { FormModalShell } from '../../ui/OverlayShell';
import { Alert, Button, Card, Form, Input, Select, Space, Tag, Timeline, Typography } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { dateTime } from '../../ui/format';
import { inactivityApi, type InactivityCase } from '../inactivityApi';
import type { ProjectUser } from '../types';

const STATUS_META: Record<InactivityCase['status'], { label: string; color: string }> = {
  OPEN: { label: '待处理', color: 'warning' },
  FORWARDED: { label: '已转发', color: 'processing' },
  RESOLVED: { label: '已闭环', color: 'success' },
};

export function InactivityNoticeCard({
  item,
  onForwarded,
  onRead,
}: {
  item: InactivityCase;
  onForwarded: () => void;
  onRead: () => void;
}) {
  const [recipients, setRecipients] = useState<ProjectUser[] | null>(null);
  const [recipientId, setRecipientId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function markRead() {
    setBusy(true);
    setError('');
    try {
      await inactivityApi.markRead(item.id);
      onRead();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '标记已读失败');
    } finally {
      setBusy(false);
    }
  }

  async function openForward() {
    setRecipientId('');
    setNote('');
    setBusy(true);
    setError('');
    try {
      setRecipients(await inactivityApi.recipients(item.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '接收人加载失败');
    } finally {
      setBusy(false);
    }
  }

  async function submitForward() {
    if (!recipientId || !note.trim()) return;
    setBusy(true);
    setError('');
    try {
      await inactivityApi.forward(item.id, recipientId, note.trim());
      setRecipients(null);
      onForwarded();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '督办转发失败');
    } finally {
      setBusy(false);
    }
  }

  const meta = STATUS_META[item.status];

  return (
    <Card
      size="small"
      variant="outlined"
      title={
        <Link to={`/opportunities/${item.projectId}`}>
          {item.projectCode} · {item.projectName}
        </Link>
      }
      extra={
        <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
          {meta.label}
        </Tag>
      }
      style={{ borderColor: '#EAECEF' }}
    >
      <Space orientation="vertical" size={8} style={{ width: '100%' }}>
        <Space orientation="horizontal" size={10} wrap>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            上次项目变动：{dateTime(item.lastActivityAt)}
          </Typography.Text>
          {item.unread ? (
            <Button size="small" loading={busy} onClick={() => void markRead()}>
              {busy ? '处理中…' : '标记督办已读'}
            </Button>
          ) : (
            item.status === 'OPEN' && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                已读，仍待处理
              </Typography.Text>
            )
          )}
          {item.canForward && recipients === null && (
            <Button size="small" loading={busy} onClick={() => void openForward()}>
              {busy ? '加载接收人…' : '转发督办'}
            </Button>
          )}
        </Space>

        <div aria-label="督办处理记录">
          <Timeline
            items={item.events.map((event, index) => ({
              key: `${event.kind}-${index}`,
              content: (
                <Space orientation="vertical" size={0}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {dateTime(event.occurredAt)}
                  </Typography.Text>
                  <Typography.Text>{event.summary}</Typography.Text>
                </Space>
              ),
            }))}
          />
        </div>

        {error && recipients === null && <Alert type="error" showIcon title={error} />}

        {!item.canForward && item.status === 'OPEN' && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            请进入商机追加进展或维护商机资料，督办将随有效更新自动闭环。
          </Typography.Text>
        )}

        <FormModalShell
          values={[recipientId, note]}
          open={item.canForward && recipients !== null}
          title="转发督办"
          width={520}
          okText={busy ? '发送中…' : '发送督办'}
          cancelText="取消"
          submitting={busy}
          okDisabled={!recipientId || !note.trim()}
          onOk={() => void submitForward()}
          onCancel={() => {
            setRecipients(null);
            setError('');
            setRecipientId('');
            setNote('');
          }}
        >
          <Form layout="vertical" size="small">
            {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 10 }} />}
            {recipients && recipients.length === 0 && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 10 }}
                title="暂无符合职责和属地的启用接收人，请联系管理员维护账号后重试。"
              />
            )}
            <Form.Item label="接收人" required>
              <Select
                showSearch
                optionFilterProp="label"
                disabled={busy}
                placeholder="请选择接收人"
                value={recipientId || undefined}
                options={(recipients ?? []).map((user) => ({
                  value: user.id,
                  label: user.displayName,
                }))}
                onChange={(val) => setRecipientId(val ?? '')}
              />
            </Form.Item>
            <Form.Item label="督办备注" required style={{ marginBottom: 0 }}>
              <Input.TextArea
                maxLength={2000}
                rows={3}
                disabled={busy}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Form.Item>
          </Form>
        </FormModalShell>
      </Space>
    </Card>
  );
}
