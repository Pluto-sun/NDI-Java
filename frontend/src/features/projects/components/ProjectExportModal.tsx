import { FormModalShell } from '../../../shared/ui/OverlayShell';
import { DownloadOutlined } from '@ant-design/icons';
import { Alert, Button, Space, Typography } from 'antd';
import { ProjectExportFieldPicker } from '../ProjectExportFieldPicker';
import type { ExportTask } from '../../../shared/projects/types';

export function ProjectExportModal({
  open,
  busy,
  ready,
  error,
  selectedFields,
  onChangeFields,
  onReady,
  onSubmit,
  onClose,
}: {
  open: boolean;
  busy: boolean;
  ready: boolean;
  error: string;
  selectedFields: string[] | null;
  onChangeFields: (fields: string[] | null) => void;
  onReady: (ready: boolean) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <FormModalShell
      values={ready ? selectedFields : undefined}
      open={open}
      title="配置商机导出"
      width={680}
      okText={busy ? '提交中…' : '生成导出文件'}
      cancelText="取消"
      submitting={busy}
      okDisabled={!ready || !selectedFields?.length}
      onOk={onSubmit}
      onCancel={onClose}
      data-testid="projects-export-modal"
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <Typography.Title level={5} style={{ margin: 0 }} tabIndex={-1}>
          导出字段设置
        </Typography.Title>
        <ProjectExportFieldPicker
          selected={selectedFields}
          onChange={onChangeFields}
          onReady={onReady}
        />
        {error && <Alert type="error" showIcon title={error} />}
      </Space>
    </FormModalShell>
  );
}

export function ProjectExportStatusBar({
  task,
  onDownload,
}: {
  task: ExportTask | null;
  onDownload: () => void;
}) {
  if (!task) return null;
  const type =
    task.status === 'FAILED' ? 'error' : task.status === 'COMPLETED' ? 'success' : 'info';
  return (
    <Alert
      type={type}
      showIcon
      title={
        <span role="status">
          导出任务：{task.status}
          {task.status === 'COMPLETED' ? ` · ${task.rowCount} 条` : ''}
          {task.errorMessage ? ` · ${task.errorMessage}` : ''}
        </span>
      }
      action={
        task.status === 'COMPLETED' ? (
          <Button
            type="primary"
            size="small"
            icon={<DownloadOutlined aria-hidden="true" />}
            onClick={onDownload}
          >
            下载 CSV
          </Button>
        ) : undefined
      }
    />
  );
}
