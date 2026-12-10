import { useCallback, useEffect, useRef, useState } from 'react';
import { requestAt, jsonBody } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Modal } from '../../shared/ui/Modal';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { ListPagination } from '../../shared/ui/ListPagination';
import { sha256Hex, requestUuid } from '../../shared/util/crypto';
import { downloadAttachment } from '../../shared/util/downloadAttachment';
import './gewu-archives.css';

const root = '/api/v1/capability/gewu-archives';
const extensions = '.zip,.7z,.rar,.tar,.gz,.tgz,.bz2,.tbz,.tbz2,.xz,.txz,.zst,.tzst,.cab,.lz4,.z';
const limit = 100 * 1024 * 1024;
type Pending = { id: string; file: File; error?: string };
type Archive = {
  id: string;
  originalName: string;
  byteSize: number;
  ownerName: string;
  uploadedAt: string;
  canDelete: boolean;
};
type Listing = { items: Archive[]; total: number; page: number; size: number; canReadAll: boolean };
type Intent = {
  documentId: string;
  uploadUrl: string;
  method: string;
  requiredHeaders: Record<string, string>;
};
const size = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const time = (value: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(value));

/** 待上传文件仅保存在当前页面内存，切换账号、退出或刷新后不恢复。 */
export function GewuArchiveUpload() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  return (
    <>
      <button type="button" className="secondary-button" onClick={() => setOpen(true)}>
        上传压缩包{pending.length > 0 ? `（待上传 ${pending.length}）` : ''}
      </button>
      {open && (
        <ArchiveDialog pending={pending} setPending={setPending} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
function ArchiveDialog({
  pending,
  setPending,
  onClose,
}: {
  pending: Pending[];
  setPending: React.Dispatch<React.SetStateAction<Pending[]>>;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [progress, setProgress] = useState('');
  const [remove, setRemove] = useState<Archive | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef(new AbortController());
  useEffect(() => {
    const current = new AbortController();
    abort.current = current;
    return () => current.abort();
  }, []);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Listing>(root, `?page=${page}&size=10`, { signal }),
    [page],
  );
  const listing = useLiveQuery(load, '压缩包列表加载失败');
  const items = listing.data;
  function choose(files: FileList | null) {
    const accepted: Pending[] = [],
      problems: string[] = [];
    for (const file of Array.from(files ?? [])) {
      if (!extensions.split(',').some((ext) => file.name.toLowerCase().endsWith(ext)))
        problems.push(`${file.name}：仅支持列出的压缩包格式`);
      else if (!file.size || file.size > limit)
        problems.push(`${file.name}：文件不能为空，单文件最多 100 MB`);
      else accepted.push({ id: requestUuid(), file });
    }
    setPending((old) => [...old, ...accepted]);
    setError(problems.join('；'));
    setNotice('');
  }
  async function upload() {
    if (busy || !pending.length) return;
    setBusy(true);
    setError('');
    setNotice('');
    let succeeded = 0;
    try {
      for (const [index, item] of pending.entries()) {
        if (abort.current.signal.aborted) break;
        let intent: Intent | undefined;
        try {
          setProgress(`正在校验并上传 ${index + 1}/${pending.length}：${item.file.name}`);
          intent = await requestAt<Intent>(root, '', {
            method: 'POST',
            signal: abort.current.signal,
            ...jsonBody({
              originalName: item.file.name,
              mediaType: 'application/octet-stream',
              byteSize: item.file.size,
              sha256Hex: sha256Hex(await item.file.arrayBuffer()),
            }),
          });
          const uploaded = await fetch(intent.uploadUrl, {
            method: intent.method,
            headers: intent.requiredHeaders,
            body: item.file,
            signal: abort.current.signal,
          });
          if (!uploaded.ok) throw new Error('文件传输失败，请重试');
          await requestAt(root, `/${intent.documentId}/complete`, {
            method: 'POST',
            signal: abort.current.signal,
          });
          succeeded++;
          setPending((old) => old.filter((f) => f.id !== item.id));
        } catch (cause) {
          if (intent)
            await requestAt(root, '/' + intent.documentId, { method: 'DELETE' }).catch(
              () => undefined,
            );
          if (abort.current.signal.aborted) break;
          setPending((old) =>
            old.map((f) =>
              f.id === item.id
                ? { ...f, error: cause instanceof Error ? cause.message : '上传失败，请重试' }
                : f,
            ),
          );
        }
      }
      if (succeeded) setNotice(`成功上传 ${succeeded} 个压缩包`);
      await listing.refresh();
    } finally {
      setBusy(false);
      setProgress('');
    }
  }
  async function download(file: Archive) {
    setError('');
    try {
      const result = await requestAt<{ attachmentUrl: string; fileName: string }>(
        root,
        `/${file.id}/download`,
      );
      downloadAttachment(result.attachmentUrl, result.fileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : '下载失败');
    }
  }
  return (
    <Modal
      title="待解密压缩包上传（不解析 Excel 条目）"
      className="gewu-archive-modal"
      busy={busy}
      onClose={onClose}
    >
      <p className="subtle">
        此处仅保存待解密压缩包，不解压、不解析项目数据。单文件最多 100 MB，支持多选。
      </p>
      <p className="archive-formats">
        支持 ZIP、7Z、RAR、TAR、GZ、BZ2、XZ、ZST、CAB、LZ4、Z 及相应组合后缀。
      </p>
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <section className="archive-section" aria-label="待上传文件">
        <div className="archive-section-heading">
          <h2>
            待上传 <span>{pending.length}</span>
          </h2>
          <div className="inline-actions">
            <input
              ref={input}
              type="file"
              hidden
              multiple
              accept={extensions}
              aria-label="选择待解密压缩包"
              disabled={busy}
              onChange={(e) => {
                choose(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              选择文件
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy || !pending.length}
              onClick={() => void upload()}
            >
              {busy ? '正在上传…' : '正式上传'}
            </button>
          </div>
        </div>
        <p className="subtle">
          选择后不会自动上传；正式上传前可删除。待上传文件在退出登录、刷新或离开清单页面后清空。
        </p>
        {pending.length ? (
          <ul className="archive-pending-list">
            {pending.map((item) => (
              <li key={item.id}>
                <div className="archive-file-name">
                  <span title={item.file.name} tabIndex={0}>
                    {item.file.name}
                  </span>
                  <small>{size(item.file.size)}</small>
                  {item.error && (
                    <span className="archive-file-error" role="alert">
                      {item.error}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="text-button danger"
                  disabled={busy}
                  aria-label={`移除待上传文件 ${item.file.name}`}
                  onClick={() => setPending((old) => old.filter((f) => f.id !== item.id))}
                >
                  删除
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="archive-empty">尚未选择文件</p>
        )}
        <p className="archive-progress" role="status" aria-live="polite">
          {progress}
        </p>
      </section>
      <section className="archive-section" aria-label="已上传文件">
        <div className="archive-section-heading">
          <h2>
            已上传 <span>{items?.total ?? '—'}</span>
          </h2>
          <button
            type="button"
            className="text-button"
            disabled={busy || listing.busy}
            onClick={() => void listing.refresh()}
          >
            刷新列表
          </button>
        </div>
        <p className="subtle">
          {items?.canReadAll
            ? '当前账号可查看所有人的上传文件；删除按钮按权限显示。'
            : '仅显示你上传的文件。'}
          下载文件名自动添加上传时间前缀（北京时间）。
        </p>
        {listing.error && <Feedback tone="error">{listing.error}</Feedback>}
        {listing.busy && <Loading />}
        <div className="archive-table-scroll">
          <table className="archive-table" aria-label="已上传待解密压缩包">
            <colgroup>
              <col />
              <col style={{ width: '90px' }} />
              <col style={{ width: '110px' }} />
              <col style={{ width: '170px' }} />
              <col style={{ width: '128px' }} />
            </colgroup>
            <thead>
              <tr>
                <th>文件名</th>
                <th>大小</th>
                <th>上传人</th>
                <th>上传时间（北京时间）</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items?.items.map((file) => (
                <tr key={file.id}>
                  <td>
                    <span className="archive-file-label" title={file.originalName} tabIndex={0}>
                      {file.originalName}
                    </span>
                  </td>
                  <td>{size(file.byteSize)}</td>
                  <td>{file.ownerName || '—'}</td>
                  <td>{time(file.uploadedAt)}</td>
                  <td>
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() => void download(file)}
                      >
                        下载
                      </button>
                      {file.canDelete && (
                        <button
                          type="button"
                          className="text-button danger"
                          disabled={busy}
                          onClick={() => setRemove(file)}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!listing.busy && items?.total === 0 && <p className="archive-empty">暂无已上传压缩包</p>}
        {items && (
          <ListPagination
            label="压缩包"
            disabled={busy || listing.busy}
            page={page}
            totalElements={items.total}
            totalPages={Math.ceil(items.total / items.size)}
            onPageChange={setPage}
          />
        )}
      </section>
      {remove && (
        <Modal title="确认删除压缩包" busy={busy} onClose={() => setRemove(null)}>
          <p className="archive-delete-name">
            确认删除「{remove.originalName}」？删除后将无法再下载。
          </p>
          <div className="inline-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => setRemove(null)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  await requestAt(root, '/' + remove.id, { method: 'DELETE' });
                  setRemove(null);
                  if (page && items?.items.length === 1) setPage(page - 1);
                  else await listing.refresh();
                  setNotice('压缩包已删除');
                } catch (e) {
                  setError(e instanceof Error ? e.message : '删除失败');
                  setRemove(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              确认删除
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
