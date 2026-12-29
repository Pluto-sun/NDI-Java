import { Select } from 'antd';
import { chooseSheet, downloadWorkbook } from './importWizard';
import { ImportUploadPanel } from './ImportUploadPanel';
import { useImportTemplateNotes } from './useImportTemplateNotes';
import type { ImportState } from './useImportTask';

export function ImportUpload({
  busy,
  saving,
  upload,
  action,
  projectsApi,
  config,
  task,
  configuration,
  changeConfiguration,
  sheet,
}: ImportState) {
  const activeTemplateNotes = useImportTemplateNotes(config.templateKey);
  const fieldNotes =
    config.templateFieldNotes ??
    activeTemplateNotes ??
    task?.fieldRules
      ?.filter((rule) => rule.hint)
      .map((rule) => ({
        label: rule.name,
        requirement: rule.requirement,
        customNote: rule.hint,
      }));

  return (
    <section aria-label="上传与工作表">
      <h2 tabIndex={-1}>第一步：上传文件与确定工作表</h2>
      <ImportUploadPanel
        account={config.templateKey === 'ACCOUNTS'}
        disabled={saving > 0}
        busy={busy}
        topBanner={config.uploadBanner}
        uploadHint={config.uploadHint}
        fieldNotes={fieldNotes}
        onUploadFile={(file) => void upload(file)}
        onDownloadTemplate={() =>
          void action(async () =>
            downloadWorkbook(await projectsApi.importTemplate(), `${config.title}导入模板.xlsx`),
          )
        }
      />
      {task && (
        <>
          <p>
            已上传：<strong>{task.fileName}</strong>
          </p>
          <div className="import-sheet-grid">
            <div>
              工作表
              <Select
                aria-label="工作表"
                style={{ width: '100%' }}
                data-import-value={configuration.sheetName ?? ''}
                value={configuration.sheetName ?? ''}
                disabled={busy}
                onChange={(value) => changeConfiguration(chooseSheet(task, value))}
                options={[
                  { value: '', label: '请选择工作表' },
                  ...task.inspection.sheets.map((sheetItem) => ({
                    value: sheetItem.name,
                    label: sheetItem.name,
                    disabled: !sheetItem.headerCandidates.length,
                  })),
                ]}
              />
            </div>
            <div>
              表头行
              <Select
                aria-label="表头行"
                style={{ width: '100%' }}
                data-import-value={String(configuration.headerRowNo ?? '')}
                value={configuration.headerRowNo ?? ''}
                disabled={busy}
                onChange={(value) =>
                  changeConfiguration(chooseSheet(task, configuration.sheetName!, Number(value)))
                }
                options={[
                  { value: '', label: '请选择表头行' },
                  ...(sheet?.headerCandidates.map((row) => ({
                    value: row.rowNo,
                    label: `第 ${row.rowNo} 行 · ${row.headers.slice(0, 3).join('、')}`,
                  })) ?? []),
                ]}
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
