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

  const [downloading, setDownloading] = useState(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [query],
  );
  const currentFields = useRef(exportFields);
  currentFields.current = exportFields;
  const currentQuery = useRef(query);
  currentQuery.current = query;

  useEffect(() => {
    setExportTask(null);
  }, [query]);

  useEffect(() => {
    if (!exportTask || !['PENDING', 'RUNNING'].includes(exportTask.status)) return;
    let active = true;
    const ticket = generation.current;
    const taskQuery = currentQuery.current;
    const taskFields = currentFields.current;
    let checking = false;
    const timer = window.setInterval(() => {
      if (checking) return;
      checking = true;
      void projectsApi
        .exportTask(exportTask.id)
        .then((result) => {
          if (
            active &&
            ticket === generation.current &&
            currentQuery.current === taskQuery &&
            currentFields.current === taskFields
          ) {
            setExportError('');
            setExportTask(result);
          }
        })
        .catch((cause) => {
          if (
            active &&
            ticket === generation.current &&
            currentQuery.current === taskQuery &&
            currentFields.current === taskFields
          ) {
            setExportError(cause instanceof Error ? cause.message : '导出状态获取失败');
          }
        })
        .finally(() => {
          checking = false;
        });
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [exportTask]);

  async function submitExport(fieldsOverride: string[], format: ExportTask['format']) {
    if (exportBusy || !fieldsOverride.length) return;
    const token = ++generation.current;
    setExportTask(null);
    const appliedFields = fieldsOverride;
    setExportFields(appliedFields);
    currentFields.current = appliedFields;
    const appliedQuery = query;
    setExportBusy(true);
    setExportError('');
    try {
      const { page: _page, ...filter } = query;
      void _page;
      const result = await projectsApi.exportProjects(
        { ...filter, includeTerminated: true },
        appliedFields,
        format,
      );
      if (
        token === generation.current &&
        currentQuery.current === appliedQuery &&
        currentFields.current === appliedFields
      ) {
        setExportTask(result);
        setExportOpen(false);
      }
    } catch (cause) {
      if (
        token === generation.current &&
        currentQuery.current === appliedQuery &&
        currentFields.current === appliedFields
      ) {
        setExportError(cause instanceof Error ? cause.message : '导出提交失败');
      }
    } finally {
      setExportBusy(false);
    }
  }

  async function downloadExport() {
    if (!exportTask || downloading) return;
    const token = generation.current;
    setDownloading(true);
    setExportError('');
    const appliedQuery = query;
    const appliedFields = exportFields;
    try {
      const file = await projectsApi.exportDownload(exportTask.id);
      if (
        token === generation.current &&
        currentQuery.current === appliedQuery &&
        currentFields.current === appliedFields
      ) {
        downloadBlob(file, `projects-${exportTask.id}.${exportTask.format}`);
      }
    } catch (cause) {
      if (token === generation.current)
        setExportError(cause instanceof Error ? cause.message : '文件下载失败');
    } finally {
      setDownloading(false);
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
    downloading,
  };
}
