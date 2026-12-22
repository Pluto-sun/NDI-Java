import { FormSection } from '../../shared/ui/FormSection';
import { FormModalShell } from '../../shared/ui/OverlayShell';
import { ActionButton } from '../../shared/ui/ActionButton';
import { Button } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { jsonBody, requestAt } from '../../shared/api/http';
import { uploadToPresignedUrl } from '../../shared/api/uploadToPresignedUrl';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { AppModal } from '../../shared/ui/AppModal';
import { ArchiveQueue, extensions, limit, Pending } from './ArchiveQueue';
import { ArchiveTable } from './ArchiveTable';

import { Feedback, Loading } from '../../shared/ui/Feedback';
import { ListPagination } from '../../shared/ui/ListPagination';
import { requestUuid, sha256Hex } from '../../shared/util/crypto';
import { downloadAttachment } from '../../shared/util/downloadAttachment';

const root = '/api/v1/capability/gewu-archives';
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
/** 待上传文件仅保存在当前页面内存，切换账号、退出或刷新后不恢复。 */
export function GewuArchiveUpload() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  return (
    <>
      <ActionButton kind="import" htmlType="button" onClick={() => setOpen(true)}>
        上传压缩包{pending.length > 0 ? `（待上传 ${pending.length}）` : ''}
      </ActionButton>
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
  function choose(files: File[]) {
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
          await uploadToPresignedUrl(intent, item.file, { signal: abort.current.signal });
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
    <FormModalShell
      open
      footer={null}
      width={960}
      title="待解密压缩包上传（不解析 Excel 条目）"
      closeLabel="关闭待解密压缩包上传（不解析 Excel 条目）"
      submitting={busy}
      onCancel={onClose}
    >
      <p className="subtle">
        此处仅保存待解密压缩包，不解压、不解析项目数据。单文件最多 100 MB，支持多选。
      </p>
      <p>支持 ZIP、7Z、RAR、TAR、GZ、BZ2、XZ、ZST、CAB、LZ4、Z 及相应组合后缀。</p>
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <ArchiveQueue
        busy={busy}
        pending={pending}
        setPending={setPending}
        choose={choose}
        upload={upload}
        progress={progress}
      />
      <FormSection
        title={`已上传文件（${items?.total ?? '—'}）`}
        extra={
          <Button
            htmlType="button"
            type="link"
            disabled={busy || listing.busy}
            onClick={() => void listing.refresh()}
          >
            刷新列表
          </Button>
        }
        description={
          <>
            {' '}
            {items?.canReadAll
              ? '当前账号可查看所有人的上传文件；删除按钮按权限显示。'
              : '仅显示你上传的文件。'}
            下载文件名自动添加上传时间前缀（北京时间）。{' '}
          </>
        }
      >
        {listing.error && <Feedback tone="error">{listing.error}</Feedback>}
        {listing.busy && <Loading />}
        {items && (
          <ArchiveTable files={items.items} busy={busy} download={download} remove={setRemove} />
        )}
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
      </FormSection>
      {remove && (
        <AppModal
          open
          footer={null}
          width={960}
          title="确认删除压缩包"
          submitting={busy}
          onCancel={() => setRemove(null)}
        >
          <p style={{ overflowWrap: 'anywhere' }}>
            确认删除「{remove.originalName}」？删除后将无法再下载。
          </p>
          <div className="inline-actions">
            <Button
              htmlType="button"

              disabled={busy}
              onClick={() => setRemove(null)}
            >
              取消
            </Button>
            <Button
              htmlType="button"
              type="primary"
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
            </Button>
          </div>
        </AppModal>
      )}
    </FormModalShell>
  );
}
