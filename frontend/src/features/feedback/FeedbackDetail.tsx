import { Alert, App, Button, Descriptions, Form, Input, Select } from 'antd';
import { useState } from 'react';
import { ApiError } from '../../shared/api/http';
import { DetailDrawerShell, OverlayActions } from '../../shared/ui/OverlayShell';
import * as api from './api';
import { categories, errorText, statuses, time } from './rules';
import type { AdminFeedback, Status } from './types';
import { Gallery } from './Gallery';

export function FeedbackDetail({
  initial,
  close,
  refresh,
}: {
  initial: AdminFeedback;
  close: () => void;
  refresh: () => void;
}) {
  const { message } = App.useApp();
  const [row, setRow] = useState(initial);
  const [status, setStatus] = useState<Status>(row.status);
  const [reply, setReply] = useState(row.adminReply ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = status !== row.status || reply !== (row.adminReply ?? '');
  async function save() {
    if (busy) return;
    if ([...reply].length > 1000) {
      setError('回复不能超过 1000 字');
      return;
    }
    setBusy(true);
    try {
      await api.handle(row, status, reply);
      message.success('处理结果已保存');
      refresh();
      close();
    } catch (e) {
      setError(errorText(e));
      if (e instanceof ApiError && e.status === 409) {
        refresh();
        try {
          const latest = await api.detail(row.id);
          setRow(latest);
          if (status === row.status) setStatus(latest.status);
          if (reply === (row.adminReply ?? '')) setReply(latest.adminReply ?? '');
          setError('意见已更新，请核对最新状态和回复后再保存。已保留您的修改。');
        } catch (failure) {
          setError(errorText(failure));
        }
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <DetailDrawerShell open title="意见详情" testIdPrefix="feedback-detail" onClose={close}>
      <Descriptions
        column={1}
        size="small"
        style={{ overflowWrap: 'anywhere' }}
        items={[
          {
            key: 'person',
            label: '提交人',
            children: `${row.displayName}（${row.loginName}） · ${row.roleLabels.join('、')} · ${row.organizationScopeLabel}`,
          },
          { key: 'time', label: '提交时间', children: time(row.submittedAt) },
          { key: 'type', label: '类型', children: categories[row.category] },
          {
            key: 'content',
            label: '意见描述',
            children: <span style={{ whiteSpace: 'pre-wrap' }}>{row.content}</span>,
          },
          {
            key: 'images',
            label: '截图',
            children: row.images.length ? <Gallery row={row} management /> : '无',
          },
          { key: 'path', label: '来源页面', children: row.pagePath || '—' },
          { key: 'ua', label: '浏览器环境', children: row.userAgent || '—' },
        ]}
      />
      {error && (
        <Alert
          type="error"
          title={error}
          description={
            row.versionNo !== initial.versionNo && (
              <>
                最新状态：{statuses.find((item) => item.value === row.status)?.label ?? '待处理'}
                。最新回复：{row.adminReply || '无'}
              </>
            )
          }
        />
      )}
      <Form layout="vertical" disabled={busy}>
        <Form.Item label="处理状态">
          <Select<Status>
            data-testid="feedback-detail-status"
            allowClear
            placeholder="待处理"
            options={statuses}
            value={status}
            onChange={(v) => setStatus(v ?? null)}
          />
        </Form.Item>
        <Form.Item label="处理回复（选填）">
          <Input.TextArea
            data-testid="feedback-reply-input"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={5}
            count={{ show: true, max: 1000, strategy: (text) => [...text].length }}
          />
        </Form.Item>
      </Form>
      <OverlayActions dirty={dirty} busy={busy}>
        <Button data-testid="feedback-reply-save" disabled={busy} loading={busy} onClick={save}>
          保存
        </Button>
      </OverlayActions>
    </DetailDrawerShell>
  );
}
