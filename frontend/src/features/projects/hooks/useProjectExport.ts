import { useEffect, useRef, useState } from 'react';
import { downloadBlob } from '../../../shared/util/downloadAttachment';
import { projectsApi } from '../../../shared/projects/api';
import type { ExportTask } from '../../../shared/projects/types';
import type { ProjectListQuery } from './useProjectQuery';

export function useProjectExport(query: ProjectListQuery) {
  const [exportTask, setExportTask] = useState<ExportTask | null>(null);
  const [exportFields, setExportFields] = useState<string[] | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportReady, setExportReady] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState('');

  const currentFields = useRef(exportFields);
  currentFields.current = exportFields;
  const currentQuery = useRef(query);
  currentQuery.current = query;

  useEffect(() => {
    setExportTask(null);
  }, [query, exportFields]);

  useEffect(() => {
    if (!exportTask || !['PENDING', 'RUNNING'].includes(exportTask.status)) return;
    let active = true;
    const taskQuery = currentQuery.current;
    const taskFields = currentFields.current;
    const timer = window.setInterval(() => {
      void projectsApi
        .exportTask(exportTask.id)
        .then((result) => {
          if (
            active &&
            currentQuery.current === taskQuery &&
            currentFields.current === taskFields
          ) {
            setExportTask(result);
          }
        })
        .catch((cause) => {
          if (
            active &&
            currentQuery.current === taskQuery &&
            currentFields.current === taskFields
          ) {
            setExportError(cause instanceof Error ? cause.message : '导出状态获取失败');
          }
        });
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [exportTask]);

  async function submitExport(fieldsOverride?: string[]) {
    const appliedFields = fieldsOverride ?? exportFields;
    if (!appliedFields?.length) return;
    if (fieldsOverride) {
      setExportFields(fieldsOverride);
      currentFields.current = fieldsOverride;
    }
    const appliedQuery = query;
    setExportBusy(true);
    setExportError('');
    try {
      const { page: _page, ...filter } = query;
      void _page;
      const result = await projectsApi.exportProjects(
        { ...filter, includeTerminated: true },
        appliedFields,
      );
      if (currentQuery.current === appliedQuery && currentFields.current === appliedFields) {
        setExportTask(result);
        setExportOpen(false);
      }
    } catch (cause) {
      if (currentQuery.current === appliedQuery && currentFields.current === appliedFields) {
        setExportError(cause instanceof Error ? cause.message : '导出提交失败');
      }
    } finally {
      setExportBusy(false);
    }
  }

  async function downloadExport() {
    if (!exportTask) return;
    const appliedQuery = query;
    const appliedFields = exportFields;
    try {
      const file = await projectsApi.exportDownload(exportTask.id);
      if (currentQuery.current === appliedQuery && currentFields.current === appliedFields) {
        downloadBlob(file, `projects-${exportTask.id}.csv`);
      }
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : 'CSV 下载失败');
    }
  }

  function openExportModal() {
    setExportError('');
    setExportReady(false);
    setExportOpen(true);
  }

  return {
    exportTask,
    exportFields,
    setExportFields,
    exportOpen,
    setExportOpen,
    exportReady,
    setExportReady,
    exportBusy,
    exportError,
    openExportModal,
    submitExport,
    downloadExport,
  };
}
