import { Button, Result } from 'antd';
import { downloadWorkbook } from './importWizard';
import { emptyConfiguration, type ImportState } from './useImportTask';
export function ImportResult({
  completed,
  projectsApi,
  action,
  config,
  close,
  setCompleted,
  setConfiguration,
  setSelected,
  busy,
}: ImportState) {
  if (!completed) return null;
  return (
    <section aria-label="导入完成">
      <Result
        status={completed.failedRows ? 'warning' : 'success'}
        title={<h2 tabIndex={-1}>导入任务已完成</h2>}
        subTitle={
          <>
            {' '}
            <p>
              成功导入 {completed.importedRows} 行；放弃 {completed.skippedRows} 行；失败{' '}
              {completed.failedRows} 行。
            </p>
            <p className="subtle">本次任务已结束，不再续导。下一次导入请重新选择文件。</p>
          </>
        }
        extra={
          <>
            {' '}
            {completed.failedRows > 0 && !!projectsApi.failedImportRows && (
              <Button
                disabled={busy}
                onClick={() =>
                  void action(async () =>
                    downloadWorkbook(
                      await projectsApi.failedImportRows!(completed.batchId),
                      `${config.title}导入失败行.xlsx`,
                    ),
                  )
                }
              >
                下载失败行
              </Button>
            )}
            <div
              style={{
                display: 'flex',
                gap: 8,
                justifyContent: 'flex-end',
                marginTop: 16,
              }}
            >
              <Button disabled={busy} onClick={() => void close()}>
                {config.backLabel ?? `返回${config.title}创建`}
              </Button>
              <Button
                disabled={busy}
                type="primary"
                onClick={() => {
                  setCompleted(null);
                  setConfiguration(emptyConfiguration);
                  setSelected(new Set());
                }}
              >
                开始新的导入
              </Button>
            </div>
          </>
        }
      />{' '}
    </section>
  );
}
