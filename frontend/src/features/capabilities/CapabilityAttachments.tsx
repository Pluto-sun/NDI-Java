import { useState } from 'react';
import { requestAt, jsonBody } from '../../shared/api/http';
import { Modal } from '../../shared/ui/Modal';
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
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState<{ url: string; type: string; name: string } | null>(null),
    [remove, setRemove] = useState<CapabilityFile | null>(null);
  async function upload(files: FileList | null) {
    if (!files) return;
    setBusy(true);
    setError('');
    try {
      for (const file of Array.from(files)) {
        if (file.size > maxMB * 1024 * 1024) throw new Error(`单文件最多 ${maxMB} MB`);
        if (images && !['image/png', 'image/jpeg'].includes(file.type))
          throw new Error('照片仅支持 PNG 或 JPEG');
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
          const put = await fetch(intent.uploadUrl, {
            method: intent.method,
            headers: intent.requiredHeaders,
            body: file,
          });
          if (!put.ok) throw new Error('上传失败，请重新选择文件');
          await requestAt(endpoint, '/' + intent.documentId, { method: 'POST' });
        } catch (cause) {
          // 中断或校验失败时废弃上传意图，不能成为可下载的孤立附件。
          await requestAt(endpoint, '/' + intent.documentId, { method: 'DELETE' }).catch(
            () => undefined,
          );
          throw cause;
        }
      }
      await refresh();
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
      {editable && (
        <label className="file-upload-label">
          上传{label}（单文件 {maxMB} MB，可多选）
          <input
            aria-label={'上传' + label}
            disabled={busy}
            type="file"
            multiple
            accept={images ? 'image/png,image/jpeg' : '.pdf,.docx,.pptx,.png,.jpg,.jpeg'}
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      )}
      {busy && <p role="status">正在上传，请稍候…</p>}
      <ul className="capability-file-list">
        {files.map((f) => (
          <li key={f.id}>
            <span title={f.originalName}>{f.originalName}</span>
            <div className="inline-actions">
              <button type="button" className="text-button" onClick={() => void open(f, false)}>
                预览
              </button>
              <button type="button" className="text-button" onClick={() => void open(f, true)}>
                下载
              </button>
              {editable && (
                <button
                  type="button"
                  className="text-button danger"
                  disabled={busy}
                  onClick={() => setRemove(f)}
                >
                  删除
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!files.length && <p className="subtle">暂无{label}</p>}
      {preview && (
        <Modal title={preview.name} onClose={() => setPreview(null)}>
          {preview.type.startsWith('image/') ? (
            <img
              width={900}
              height={600}
              className="capability-preview"
              src={preview.url}
              alt={preview.name}
            />
          ) : preview.type === 'application/pdf' ? (
            <iframe
              title={preview.name}
              src={preview.url}
              className="capability-document-preview"
            />
          ) : (
            <p>该类型请下载后查看。</p>
          )}
        </Modal>
      )}
      {remove && (
        <Modal title="确认删除附件" busy={busy} onClose={() => setRemove(null)}>
          <p>确认删除 {remove.originalName}？</p>
          <button
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await requestAt(endpoint, '/' + remove.id, { method: 'DELETE' });
                setRemove(null);
                await refresh();
              } catch (e) {
                setError(e instanceof Error ? e.message : '删除失败');
              } finally {
                setBusy(false);
              }
            }}
          >
            确认删除
          </button>
        </Modal>
      )}
    </section>
  );
}
