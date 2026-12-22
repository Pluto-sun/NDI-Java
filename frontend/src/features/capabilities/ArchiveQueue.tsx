import { FormSection } from '../../shared/ui/FormSection';
import { OverlayActions } from '../../shared/ui/OverlayShell';
import { Button, Empty, Upload } from 'antd';
export const extensions =
  '.zip,.7z,.rar,.tar,.gz,.tgz,.bz2,.tbz,.tbz2,.xz,.txz,.zst,.tzst,.cab,.lz4,.z';
export const limit = 100 * 1024 * 1024;
export type Pending = { id: string; file: File; error?: string };
const size = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
export function ArchiveQueue({
  busy,
  pending,
  setPending,
  choose,
  upload,
  progress,
}: {
  busy: boolean;
  pending: Pending[];
  setPending: React.Dispatch<React.SetStateAction<Pending[]>>;
  choose: (files: File[]) => void;
  upload: () => Promise<void>;
  progress: string;
}) {
  return (
    <FormSection
      title={`待上传文件（${pending.length}）`}
      extra={
        <div className="inline-actions">
          <Upload
            multiple
            disabled={busy}
            showUploadList={false}
            accept={extensions}
            aria-label="选择待解密压缩包"
            beforeUpload={(file, files) => {
              if (file === files[0]) choose(files);
              return Upload.LIST_IGNORE;
            }}
          >
            <Button disabled={busy}>选择文件</Button>
          </Upload>
          <OverlayActions dirty={pending.length > 0} busy={busy}>
            <Button
              htmlType="button"
              type="primary"
              disabled={busy || !pending.length}
              onClick={() => void upload()}
            >
              {busy ? '正在上传…' : '正式上传'}
            </Button>
          </OverlayActions>
        </div>
      }
      description={
        <>
          {' '}
          选择后不会自动上传；正式上传前可删除。待上传文件在退出登录、刷新或离开清单页面后清空。{' '}
        </>
      }
    >
      {pending.length ? (
        <ul style={{ padding: 0 }}>
          {pending.map((item) => (
            <li
              key={item.id}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div style={{ display: 'grid', overflowWrap: 'anywhere' }}>
                <span title={item.file.name} tabIndex={0}>
                  {item.file.name}
                </span>
                <small>{size(item.file.size)}</small>
                {item.error && (
                  <span style={{ color: '#D61F26' }} role="alert">
                    {item.error}
                  </span>
                )}
              </div>
              <Button
                htmlType="button"
                danger
                type="link"
                disabled={busy}
                aria-label={`移除待上传文件 ${item.file.name}`}
                onClick={() => setPending((old) => old.filter((f) => f.id !== item.id))}
              >
                删除
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="尚未选择文件" />
      )}
      <p style={{ overflowWrap: 'anywhere' }} role="status" aria-live="polite">
        {progress}
      </p>
    </FormSection>
  );
}
