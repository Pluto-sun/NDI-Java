import { DeleteTokenScreenshot } from './DeleteTokenScreenshot';
import { useFeedback } from '../../shared/ui/feedbackService';
import { OverlayActions, FormModalShell, EmptyState } from '../../shared/ui/OverlayShell';
import { Input as AntInput, Form, Button, DatePicker, Table } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useState } from 'react';
import { jsonBody, requestAt } from '../../shared/api/http';
import { uploadToPresignedUrl } from '../../shared/api/uploadToPresignedUrl';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { AppModal } from '../../shared/ui/AppModal';
import { Feedback } from '../../shared/ui/Feedback';
import { downloadAttachment } from '../../shared/util/downloadAttachment';

import { ScreenshotUpload } from './ScreenshotUpload';

import { usePermissions } from '../../shared/auth/PermissionContext';
import { sha256Hex } from '../../shared/util/crypto';

import { errorText, root, Token } from './intelligenceModel';
export function TokenPanel({
  agent,
  onUpdated,
}: {
  agent: string;
  onUpdated: () => Promise<void>;
}) {
  const endpoint = '/' + agent + '/tokens';
  const { success } = useFeedback();
  const [editor, setEditor] = useState<Token | 'new' | null>(null);
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.agents_live:edit');
  const [uploadTarget, setUploadTarget] = useState<Token | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState<File>();
  const [preview, setPreview] = useState<string | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Token[]>(root('agents-live'), endpoint, { signal }),
    [endpoint],
  );
  const result = useLiveQuery(load, '月度 Token 读取失败');
  const request = <T,>(path: string, init?: RequestInit) =>
    requestAt<T>(root('agents-live'), endpoint + path, init);
  function refresh() {
    void result.refresh();
    void onUpdated();
    success('月度 Token 信息已更新');
  }
  function close() {
    setError('');
    setImage(undefined);
    setEditor(null);
    setUploadTarget(null);
  }
  const token = editor === 'new' ? null : editor;
  const screenshot = (id: string) => '/' + id + '/screenshot';
  async function uploadScreenshot(file: File, target: string) {
    const bytes = await file.arrayBuffer();
    const intent = await request<{
      documentId: string;
      uploadUrl: string;
      method: string;
      requiredHeaders: Record<string, string>;
    }>(screenshot(target), {
      method: 'POST',
      ...jsonBody({
        originalName: file.name,
        mediaType: file.type,
        byteSize: file.size,
        sha256Hex: sha256Hex(bytes),
      }),
    });
    await uploadToPresignedUrl(intent, bytes);
    await request(screenshot(target) + '/' + intent.documentId, { method: 'POST' });
  }

  return (
    <section className="panel" style={{ marginTop: 16 }}>
      <div className="page-heading">
        <h2>月度 Token 记录</h2>
        {canEdit && (
          <Button
            data-testid="token-month-create"
            onClick={() => {
              setError('');
              setEditor('new');
            }}
          >
            新增月度记录
          </Button>
        )}
      </div>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {error && !editor && !uploadTarget && <Feedback tone="error">{error}</Feedback>}
      <Table<Token>
        size="small"
        pagination={false}
        aria-label="月度 Token 记录"
        rowKey="id"
        dataSource={result.data ?? []}
        scroll={{ x: 620 }}
        locale={{ emptyText: <EmptyState /> }}
        columns={[
          { title: '统计月份', dataIndex: 'month' },
          { title: 'Token 量（万）', dataIndex: 'amount' },
          {
            title: '截图',
            key: 'screenshot',
            render: (_, item) => (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {item.screenshotId &&
                  ['查看', '下载'].map((action) => (
                    <Button
                      key={action}
                      type="link"
                      onClick={async () => {
                        setError('');
                        try {
                          const { downloadUrl, attachmentUrl } = await request<{
                            downloadUrl: string;
                            attachmentUrl: string;
                          }>(screenshot(item.id));
                          if (action === '查看') setPreview(downloadUrl);
                          else downloadAttachment(attachmentUrl);
                        } catch (cause) {
                          setError(errorText(cause));
                        }
                      }}
                    >
                      {action}截图
                    </Button>
                  ))}
                {canEdit && (
                  <Button
                    type="link"
                    data-testid="token-image-open"
                    onClick={() => {
                      setError('');
                      setUploadTarget(item);
                    }}
                  >
                    {item.screenshotId ? '替换截图' : '上传截图'}
                  </Button>
                )}
                {canEdit && (
                  <DeleteTokenScreenshot
                    key={agent}
                    agent={agent}
                    item={item}
                    onOpen={() => setError('')}
                    onDelete={refresh}
                    onConflict={(message) => {
                      setError(message);
                      void result.refresh();
                    }}
                  />
                )}
              </div>
            ),
          },
          {
            title: '操作',
            fixed: 'end',
            key: 'edit',
            render: (_, item) =>
              canEdit && (
                <Button
                  type="link"
                  onClick={() => {
                    setError('');
                    setEditor(item);
                  }}
                >
                  编辑
                </Button>
              ),
          },
        ]}
      />
      {editor && (
        <FormModalShell
          open
          footer={null}
          width={960}
          title={token ? '编辑月度记录' : '新增月度记录'}
          submitting={busy}
          onCancel={close}
        >
          <form
            id="token-panel"
            onSubmit={async (event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              if (!values.get('month')) {
                setError('请选择统计月份');
                return;
              }
              setBusy(true);
              setError('');
              try {
                const saved = await request<string>('', {
                  method: 'POST',
                  ...jsonBody({
                    id: token?.id,
                    month: values.get('month'),
                    amount: values.get('amount'),
                  }),
                });
                setEditor({
                  id: saved,
                  month: String(values.get('month')),
                  amount: String(values.get('amount')),
                  screenshotId: token?.screenshotId ?? null,
                });
                const file = image;
                if (file instanceof File && file.size) await uploadScreenshot(file, saved);

                close();
                refresh();
              } catch (cause) {
                setError(errorText(cause));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="overlay-pair">
              <Form.Item layout="vertical" label="统计月份" required>
                <DatePicker
                  placeholder="请选择统计月份"
                  name="month"
                  aria-label="统计月份"
                  picker="month"
                  format="YYYY-MM"
                  defaultValue={token ? dayjs(token.month + '-01') : null}
                  allowClear={false}
                />
              </Form.Item>
              <Form.Item layout="vertical" label="Token 量（万）" required>
                <AntInput
                  aria-label="Token 量（万）"
                  placeholder="请输入 Token 量"
                  type="number"
                  min="0"
                  step="0.0001"
                  name="amount"
                  required
                  defaultValue={token?.amount}
                />
              </Form.Item>
            </div>
            <Form.Item layout="vertical" label="截图">
              <ScreenshotUpload image={image} busy={busy} onChange={setImage} />
            </Form.Item>
            {error && <Feedback tone="error">{error}</Feedback>}
            <OverlayActions
              dirty={image ? true : undefined}
              formId="token-panel"
              busy={busy}
              onCancel={close}
            >
              <Button form="token-panel" htmlType="submit" type="primary" disabled={busy}>
                保存月度记录
              </Button>
            </OverlayActions>
          </form>
        </FormModalShell>
      )}
      {uploadTarget && (
        <FormModalShell
          open
          footer={null}
          width={960}
          title="上传月度截图"
          submitting={busy}
          onCancel={close}
        >
          <form
            id="token-panel-upload"
            onSubmit={async (event) => {
              event.preventDefault();
              const file = image;
              if (!(file instanceof File) || !file.size) {
                setError('请选择截图');
                return;
              }
              setBusy(true);
              setError('');
              try {
                await uploadScreenshot(file, uploadTarget.id);
                close();
                refresh();
              } catch (cause) {
                setError(errorText(cause));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Form.Item layout="vertical" label="截图" required>
              <ScreenshotUpload image={image} busy={busy} onChange={setImage} />
            </Form.Item>
            {error && <Feedback tone="error">{error}</Feedback>}
            <OverlayActions dirty={!!image} busy={busy} onCancel={close}>
              <Button form="token-panel-upload" htmlType="submit" type="primary" disabled={busy}>
                保存截图
              </Button>
            </OverlayActions>
          </form>
        </FormModalShell>
      )}
      {preview && (
        <AppModal open footer={null} width={960} title="月度截图" onCancel={() => setPreview(null)}>
          <img src={preview} alt="月度 Token 截图" style={{ maxWidth: '100%' }} />
        </AppModal>
      )}
    </section>
  );
}
