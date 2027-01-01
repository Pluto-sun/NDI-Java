import { ImageInput } from '../../shared/ui/ImageInput';
import { photoRule } from '../../shared/ui/imageBatch';
import { useFeedback, confirmDanger } from '../../shared/ui/feedbackService';
import { Button, Empty, Upload } from 'antd';
import { useState } from 'react';
import { jsonBody, requestAt } from '../../shared/api/http';
import { uploadToPresignedUrl } from '../../shared/api/uploadToPresignedUrl';
import { AppModal } from '../../shared/ui/AppModal';

import { Feedback } from '../../shared/ui/Feedback';
import { sha256Hex } from '../../shared/util/crypto';
import { downloadAttachment } from '../../shared/util/downloadAttachment';
export interface CapabilityFile {
  id: string;
  originalName: string;
  mediaType: string;
  byteSize: number;
}
/** 同一附件闭环用于明细图片、资料及申请材料，服务端始终复核业务权限。 */
export function CapabilityAttachments({
  endpoint,
  files,
  editable,
  refresh,
  label,
  maxMB = 20,
  images = false,
}: {
  endpoint: string;
  files: CapabilityFile[];
  editable: boolean;
  refresh: () => Promise<unknown> | void;
  label: string;
  maxMB?: number;
  images?: boolean;
}) {
  const { success } = useFeedback();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState<{ url: string; type: string; name: string } | null>(null),
    [remove, setRemove] = useState<CapabilityFile | null>(null);
  async function upload(files: File[]) {
    if (!files) return;
    setBusy(true);
    setError('');
    try {
      for (const file of Array.from(files)) {
        if (file.size > maxMB * 1024 * 1024) throw new Error(`单文件最多 ${maxMB} MB`);
        const intent = await requestAt<{
          documentId: string;
          uploadUrl: string;
          method: string;
          requiredHeaders: Record<string, string>;
        }>(endpoint, '', {
          method: 'POST',
          ...jsonBody({
            originalName: file.name,
            mediaType: file.type,
            byteSize: file.size,
            sha256Hex: await sha256Hex(await file.arrayBuffer()),
          }),
        });
        try {
          await uploadToPresignedUrl(intent, file);
          await requestAt(endpoint, '/' + intent.documentId, { method: 'POST' });
        } catch (cause) {
          // 中断或校验失败时废弃上传意图，不能成为可下载的孤立附件。
          await requestAt(endpoint, '/' + intent.documentId, { method: 'DELETE' }).catch(
            () => undefined,
          );
          throw cause;
        }
      }
      success('附件已上传');
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传失败');
    } finally {
      await Promise.resolve(refresh()).catch(() => undefined);
      setBusy(false);
    }
  }
  async function open(file: CapabilityFile, download: boolean) {
    setError('');
    try {
      const intent = await requestAt<{ downloadUrl: string; attachmentUrl: string }>(
        endpoint,
        '/' + file.id,
      );
      if (download) downloadAttachment(intent.attachmentUrl, file.originalName);
      else setPreview({ url: intent.downloadUrl, type: file.mediaType, name: file.originalName });
    } catch (e) {
      setError(e instanceof Error ? e.message : '读取失败');
    }
  }
  return (
    <section className="capability-files" aria-busy={busy}>
      <h3>{label}</h3>
      {error && <Feedback tone="error">{error}</Feedback>}
      {editable && images && (
        <ImageInput
          prefix="device-photo"
          label={'上传' + label}
          hint={`PNG / JPEG，每张 ≤ ${maxMB} MB，可多选`}
          disabled={busy}
          count={files.length}
          validate={photoRule(maxMB)}
          onFiles={upload}
        />
      )}
      {editable && !images && (
        <Upload
          multiple
          showUploadList={false}
          aria-label={'上传' + label}
          disabled={busy}
          accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg"
          beforeUpload={(file, files) => {
            if (file === files[0]) void upload(files);
            return Upload.LIST_IGNORE;
          }}
        >
          <Button loading={busy}>
            上传{label}（单文件 {maxMB} MB，可多选）
          </Button>
        </Upload>
      )}
      {busy && <p role="status">正在上传，请稍候…</p>}
      <ul className="capability-file-list">
        {files.map((f) => (
          <li key={f.id}>
            <span title={f.originalName}>{f.originalName}</span>
            <div className="inline-actions">
              <Button htmlType="button" type="link" onClick={() => void open(f, false)}>
                预览
              </Button>
              <Button htmlType="button" type="link" onClick={() => void open(f, true)}>
                下载
              </Button>
              {editable && (
                <Button
                  htmlType="button"
                  danger
                  type="link"
                  disabled={busy}
                  onClick={() => setRemove(f)}
                >
                  删除
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!files.length && <Empty description={'暂无' + label} />}
      {preview && (
        <AppModal
          open
          footer={null}
          width={960}
          title={preview.name}
          closeLabel={'关闭' + preview.name}
          onCancel={() => setPreview(null)}
        >
          {preview.type.startsWith('image/') ? (
            <img
              width={900}
              height={600}
              style={{ objectFit: 'contain', width: '100%', maxHeight: '60vh' }}
              src={preview.url}
              alt={preview.name}
            />
          ) : preview.type === 'application/pdf' ? (
            <iframe
              title={preview.name}
              src={preview.url}
              style={{ width: '100%', height: '60vh', border: 0 }}
            />
          ) : (
            <p>该类型请下载后查看。</p>
          )}
        </AppModal>
      )}
      {remove && (
        <AppModal
          open
          {...confirmDanger('确认删除附件')}
          submitting={busy}
          onCancel={() => setRemove(null)}
          onOk={async () => {
            setBusy(true);
            setError('');
            try {
              await requestAt(endpoint, '/' + remove.id, { method: 'DELETE' });
              setRemove(null);
              success('附件已删除');
              await refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : '删除失败');
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>确认删除 {remove.originalName}？</p>
          {error && <Feedback tone="error">{error}</Feedback>}
        </AppModal>
      )}
    </section>
  );
}
