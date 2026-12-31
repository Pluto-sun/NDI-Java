import { DownloadOutlined } from '@ant-design/icons';
import { Alert, Button, Spin } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTableMeta } from '../../../shared/list-columns/visibleColumnsStore';
import { projectsApi } from '../../../shared/projects/api';
import type { ExportFieldOption, ExportTask } from '../../../shared/projects/types';
import { ColumnExportModal, type ExportColumnOption } from '../../../shared/ui/ColumnExportModal';

const PROJECT_CATALOG_TO_EXPORT_CODES: Record<string, string[]> = {
  name: ['projectName'],
  projectCode: ['projectCode'],
  location: ['province', 'city'],
  customer: ['customerName'],
  stage: ['currentStageName'],
  category: ['categories'],
  'signing-subject': ['signingSubjectCode'],
  total: ['totalAmount'],
  networkAmount: ['networkAmount'],
  gewuAmount: ['gewuAmount'],
  bigDataAmount: ['bigDataAmount'],
  wangwuAmount: ['wangwuAmount'],
  owners: ['responsiblePersons'],
  provinceLeader: ['provinceLeaderName'],
  cityAccountManager: ['cityAccountManagerName'],
  supportExperts: ['productSupportExpertNames'],
  month: ['opportunityDate'],
  industry: ['industryCode', 'customerIndustry'],
  'industry-product': ['industryProduct'],
  'co-creation-benchmark': ['coCreationBenchmark'],
  createdAt: ['createdAt'],
  updatedAt: ['updatedAt'],
};

const PROJECT_HIDDEN_CATALOG_TO_EXPORT_CODES: Record<string, string[]> = {
  ...PROJECT_CATALOG_TO_EXPORT_CODES,
  stage: ['currentStageCode', 'currentStageName'],
};

export function ProjectExportModal({
  open,
  busy,
  error,
  onReady,
  onSubmit,
  onClose,
}: {
  open: boolean;
  busy: boolean;
  ready?: boolean;
  error: string;
  selectedFields?: string[] | null;
  onChangeFields?: (fields: string[] | null) => void;
  onReady: (ready: boolean) => void;
  onSubmit: (fields: string[], format: ExportTask['format']) => void;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<ExportFieldOption[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setOptions(null);
    if (!open) return;
    let active = true;
    onReady(false);
    setLoadError('');
    projectsApi
      .exportFields()
      .then((result) => {
        if (!active) return;
        setOptions(result);
        onReady(true);
      })
      .catch((cause) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : '导出字段加载失败');
      });
    return () => {
      active = false;
    };
  }, [open, revision, onReady]);

  const tableMeta = useTableMeta('PROJECTS');

  const hiddenExportCodes = useMemo(() => {
    const hidden = new Set<string>();
    for (const id of tableMeta?.hiddenFields ?? []) {
      const mapped = PROJECT_HIDDEN_CATALOG_TO_EXPORT_CODES[id];
      if (mapped) {
        mapped.forEach((code) => hidden.add(code));
      } else {
        hidden.add(id);
      }
    }
    return hidden;
  }, [tableMeta?.hiddenFields]);

  const allHidden = tableMeta?.visibleIds.length === 0;
  const columns = useMemo<ExportColumnOption[]>(
    () =>
      (options ?? []).map((field) => ({
        id: field.code,
        label: field.label,
        defaultSelected: field.defaultSelected,
        lockedHidden: allHidden || hiddenExportCodes.has(field.code),
      })),
    [options, hiddenExportCodes, allHidden],
  );

  const defaultColumnIds = useMemo(
    () =>
      (options ?? [])
        .filter((field) => field.defaultSelected && !hiddenExportCodes.has(field.code))
        .map((field) => field.code),
    [options, hiddenExportCodes, allHidden],
  );

  // 将当前商机列表可见列映射到导出白名单字段（无直接匹配时自动回退服务端默认列）
  const visibleColumnIds = useMemo(() => {
    if (!tableMeta?.visibleIds.length || !options?.length) return defaultColumnIds;
    const labelToCode = new Map(options.map((field) => [field.label, field.code]));
    const codeSet = new Set(
      options.filter((field) => !hiddenExportCodes.has(field.code)).map((field) => field.code),
    );
    const colLabelMap = new Map(tableMeta.columns.map((col) => [col.id, col.label]));
    const mapped: string[] = [];
    for (const id of tableMeta.visibleIds) {
      const aliased = PROJECT_CATALOG_TO_EXPORT_CODES[id];
      if (aliased) {
        for (const code of aliased) {
          if (codeSet.has(code)) mapped.push(code);
        }
        continue;
      }
      if (codeSet.has(id)) {
        mapped.push(id);
      } else {
        const label = colLabelMap.get(id);
        const byLabel = label ? labelToCode.get(label) : undefined;
        if (byLabel && codeSet.has(byLabel)) mapped.push(byLabel);
      }
    }
    return mapped.length ? mapped : defaultColumnIds;
  }, [tableMeta, options, defaultColumnIds, hiddenExportCodes]);

  const description = loadError ? (
    <Alert
      type="error"
      showIcon
      title={loadError}
      action={
        <Button
          data-testid="projects-export-fields-retry"
          size="small"
          onClick={() => setRevision((value) => value + 1)}
        >
          重试加载导出字段
        </Button>
      }
    />
  ) : !options && open ? (
    <div style={{ padding: '12px 0', textAlign: 'center' }}>
      <Spin description="正在加载导出字段…" />
    </div>
  ) : undefined;

  return (
    <ColumnExportModal
      open={open}
      title="配置商机导出"
      columns={columns}
      visibleColumnIds={visibleColumnIds}
      defaultColumnIds={defaultColumnIds}
      description={description}
      loading={!options || !tableMeta}
      submitting={busy}
      error={error}
      okText={busy ? '提交中…' : '生成导出文件'}
      onCancel={onClose}
      onConfirm={onSubmit}
      data-testid="projects-export-modal"
    />
  );
}

export function ProjectExportStatusBar({
  task,
  onDownload,
  downloading,
}: {
  task: ExportTask | null;
  onDownload: () => void;
  downloading: boolean;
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
            data-testid="projects-export-download-btn"
            loading={downloading}
            onClick={onDownload}
          >
            下载 {task.format === 'xlsx' ? 'Excel' : 'CSV'}
          </Button>
        ) : undefined
      }
    />
  );
}
