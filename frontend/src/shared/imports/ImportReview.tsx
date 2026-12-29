import { Alert, Button } from 'antd';
import { downloadWorkbook, canImportRow } from './importWizard';
import { ImportPreviewTable } from './ImportPreviewTable';
import type { ImportState } from './useImportTask';
export function ImportReview({
  batch,
  selected,
  config,
  hasPreviewFailures,
  projectsApi,
  busy,
  action,
  changeSelection,
  setEditor,
  setCompleted,
  setTask,
  current,
  batchUpdated,
}: ImportState) {
  if (!batch) return null;
  const warningCount = batch.rows.filter((row) => row.warnings?.length).length;
  return (
    <section aria-label="预检与导入">
      <h2 tabIndex={-1}>第三步：预检与导入</h2>
      <Alert
        showIcon
        type={batch.failedRows || warningCount ? 'warning' : 'success'}
        title={
          <>
            {' '}
            <strong>
              总计 {batch.totalRows} 行 · 字段通过 {batch.validRows} 行 · 失败 {batch.failedRows} 行
            </strong>
            {warningCount > 0 && (
              <span data-testid="import-preview-warnings"> · 警告 {warningCount} 行</span>
            )}
            <span> · 已选 {selected.size} 行</span>
          </>
        }
        description={
          <details className="import-rules-collapse">
            <summary>预检与入库规则说明</summary>
            <p>{config.previewHint} 确认导入后本次任务结束，其余行放弃。</p>
          </details>
        }
      />{' '}
      {config.beforeConfirm}
      {config.renderBeforeConfirm?.(batch, selected)}
      {batch.status === 'PREVIEWED' ? (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBlock: 6 }}>
            {hasPreviewFailures && projectsApi.originalFailedImportRows && (
              <Button
                disabled={busy}
                onClick={() =>
                  void action(async () =>
                    downloadWorkbook(
                      await projectsApi.originalFailedImportRows!(batch.batchId),
                      `${config.title}导入预检失败原始数据.xlsx`,
                    ),
                  )
                }
              >
                导出预检失败原始数据
              </Button>
            )}
            <Button
              type="link"
              disabled={busy}
              onClick={() =>
                changeSelection(
                  new Set(batch.rows.filter(canImportRow).map((row) => row.rowNumber)),
                )
              }
            >
              {config.manualSelectionAfterRepair ? '全选可导入' : '选择全部通过行'}
            </Button>
            <Button type="link" disabled={busy} onClick={() => changeSelection(new Set())}>
              清空选择
            </Button>
          </div>
          <ImportPreviewTable
            batch={batch}
            selected={selected}
            disabled={busy}
            onSelect={changeSelection}
            onEdit={(row) => setEditor({ row, mode: 'edit' })}
            onName={(row) => setEditor({ row, mode: 'name' })}
          />
        </>
      ) : (
        <>
          <p role="status">
            确认导入正在处理，不能修改或开启新任务。刷新可查看结果；超过 15
            分钟的中断由系统自动恢复。
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              void action(async () => {
                const result = await projectsApi.importBatch(batch.batchId);
                if (result.status === 'COMPLETED') {
                  setCompleted(result);
                  setTask(null);
                  current.current = null;
                } else batchUpdated(result);
              })
            }
          >
            刷新导入结果
          </Button>
        </>
      )}
    </section>
  );
}
