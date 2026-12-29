import { InboxOutlined } from '@ant-design/icons';
import { Alert, Button, Space, Upload } from 'antd';
import type { ReactNode } from 'react';
import type { ImportTemplateFieldNote } from './context';
import { TEMPLATE_HEADER_COLORS, TemplateHeaderLegend } from './templateHeaderColors';

export interface ImportUploadPanelProps {
  account?: boolean;
  disabled?: boolean;
  busy?: boolean;
  uploadAriaLabel?: string;
  uploadPrompt?: string;
  uploadHint: string;
  fieldNotes?: ImportTemplateFieldNote[];
  /** 可选自定义顶部预警 Banner（如历史快照管理员覆盖规则提示） */
  topBanner?: ReactNode;
  defaultNotesOpen?: boolean;
  onUploadFile: (file: File) => void;
  onDownloadTemplate: () => void;
  downloadLabel?: string;
}

/**
 * 公共导入上传与模板说明面板（ImportWizardModal 内置上传步骤组件）：
 * 统一提供拖拽上传区、蓝色折叠说明栏、三色表头图例（必填/条件必填/选填）与管理员自定义字段备注区。
 */
export function ImportUploadPanel({
  account,
  disabled = false,
  busy = false,
  uploadAriaLabel = 'Excel 文件',
  uploadPrompt = '点击或拖放 Excel 文件到此处',
  uploadHint,
  fieldNotes,
  topBanner,
  defaultNotesOpen = false,
  onUploadFile,
  onDownloadTemplate,
  downloadLabel = '下载导入模板',
}: ImportUploadPanelProps) {
  return (
    <div style={{ minWidth: 0 }}>
      {topBanner}
      <Upload.Dragger
        aria-label={uploadAriaLabel}
        accept=".xlsx"
        disabled={disabled || busy}
        showUploadList={false}
        beforeUpload={(file) => {
          onUploadFile(file);
          return Upload.LIST_IGNORE;
        }}
      >
        <InboxOutlined style={{ color: 'var(--ant-color-primary, #d61f26)', fontSize: 32 }} />
        <p data-testid="import-upload-prompt">{uploadPrompt}</p>
      </Upload.Dragger>
      <Alert
        style={{ marginTop: 12 }}
        showIcon
        type="info"
        data-testid="import-template-guide-alert"
        title={
          <details className="import-rules-collapse" open={defaultNotesOpen || undefined}>
            <summary>导入规则与模板填写说明（支持 .xlsx，最大 20 MB）</summary>
            <Space orientation="vertical" size={8} style={{ width: '100%', marginTop: 6 }}>
              <p style={{ margin: 0 }}>{uploadHint}</p>
              <TemplateHeaderLegend account={account} compact />
              {!!fieldNotes?.length && (
                <div
                  data-testid="import-template-field-notes"
                  style={{
                    border: '1px solid #EAECEF',
                    borderRadius: 6,
                    background: '#FFFFFF',
                    padding: '8px 10px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                    gap: '6px 12px',
                    fontSize: 12,
                  }}
                >
                  {fieldNotes.map((item) => {
                    const meta = TEMPLATE_HEADER_COLORS[item.requirement];
                    return (
                      <div key={item.label} style={{ lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '0 6px',
                            marginInlineEnd: 6,
                            borderRadius: 4,
                            background: meta.bg,
                            color: meta.color,
                            border: `1px solid ${meta.border}`,
                            fontWeight: 500,
                          }}
                        >
                          {item.label}
                        </span>
                        <span style={{ color: '#5A606D' }}>{item.customNote}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Space>
          </details>
        }
        action={
          <Button disabled={busy} onClick={onDownloadTemplate}>
            {downloadLabel}
          </Button>
        }
      />
    </div>
  );
}
