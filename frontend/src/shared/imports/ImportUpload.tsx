import { Alert, Button, Upload, Select } from 'antd';
import { InboxOutlined } from '@ant-design/icons';

import { downloadWorkbook, chooseSheet } from './importWizard';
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
  return (
    <section aria-label="上传与工作表">
      <h2 tabIndex={-1}>第一步：上传文件与确定工作表</h2>
      <Upload.Dragger
        aria-label="Excel 文件"
        accept=".xlsx"
        disabled={busy || saving > 0}
        showUploadList={false}
        beforeUpload={(file) => {
          void upload(file);
          return Upload.LIST_IGNORE;
        }}
      >
        <InboxOutlined style={{ color: '#D61F26', fontSize: 32 }} />
        <p data-testid="import-upload-prompt">点击或拖放 Excel 文件到此处</p>
      </Upload.Dragger>
      <Alert
        style={{ marginTop: 12 }}
        showIcon
        type="info"
        title={
          <details className="import-rules-collapse">
            <summary>导入规则与填写说明（支持 .xlsx，最大 20 MB）</summary>
            <p>{config.uploadHint}</p>
          </details>
        }
        action={
          <Button
            disabled={busy}
            onClick={() =>
              void action(async () =>
                downloadWorkbook(
                  await projectsApi.importTemplate(),
                  `${config.title}导入模板.xlsx`,
                ),
              )
            }
          >
            下载导入模板
          </Button>
        }
      />{' '}
      {task && (
        <>
          <p>
            已上传：<strong>{task.fileName}</strong>
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 16 }}>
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
                  ...task.inspection.sheets.map((sheet) => ({
                    value: sheet.name,
                    label: sheet.name,
                    disabled: !sheet.headerCandidates.length,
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
