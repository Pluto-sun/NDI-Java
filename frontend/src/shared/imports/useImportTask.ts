import { useLedgerSaved } from '../ui/ledgerRefresh';
import { useBlockingOperation } from '../ui/useBlockingOperation';
import { validateExcelUpload } from './limits';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLedgerRouteClose } from '../ui/LedgerRouteModal';
import { useImportWizard } from './context';
import type { ImportBatch, ImportConfiguration, ImportTask } from './types';
import {
  chooseSheet,
  missingMappings,
  canImportRow,
  selectedFor,
  type ImportRow,
} from './importWizard';

export const emptyConfiguration: ImportConfiguration = {
  sheetName: null,
  headerRowNo: null,
  fieldMapping: {},
};
export function useImportTask() {
  const blocking = useBlockingOperation();
  const [confirming, setConfirming] = useState(false);
  const config = useImportWizard();
  const projectsApi = config.api;
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const closeRoute = useLedgerRouteClose();
  const wizardBody = useRef<HTMLDivElement>(null);
  const [task, setTask] = useState<ImportTask | null>(null);
  const current = useRef<ImportTask | null>(null);
  const [configuration, setConfiguration] = useState<ImportConfiguration>(emptyConfiguration);
  const configRef = useRef(configuration);
  configRef.current = configuration;
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [pending, setPending] = useState<ImportTask | null>(null);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [saving, setSaving] = useState(0),
    [error, setError] = useState('');
  const [completed, setCompleted] = useState<ImportBatch | null>(null);
  const [editor, setEditor] = useState<{ row: ImportRow; mode: 'edit' | 'name' } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const mounted = useRef(true);
  const saveFailed = useRef(false);
  function install(value: ImportTask) {
    current.current = value;
    setTask(value);
    setConfiguration(value.configuration);
    setSelected(selectedFor(value));
  }
  useEffect(() => {
    // 每次读取独立失效，避免 StrictMode 的旧请求在继续任务后覆盖恢复界面。
    let active = true;
    mounted.current = true;
    projectsApi
      .importTask()
      .then((value) => {
        if (active) setPending(value);
      })
      .catch((cause) => {
        if (active) {
          saveFailed.current = true;
          setError(cause instanceof Error ? cause.message : '任务加载失败');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (loading) return;
    const frame = requestAnimationFrame(() =>
      wizardBody.current?.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [loading, task?.step, pending?.id, completed?.batchId]);
  // 串行提交小型状态请求，版本号只取最新已保存值；切换页面后请求仍可完成。
  function persist(
    config: ImportConfiguration,
    selection: Set<number>,
    step?: number,
    signal?: AbortSignal,
  ) {
    setSaving((count) => count + 1);
    const job = queue.current.then(async () => {
      signal?.throwIfAborted();
      const live = current.current;
      if (!live) throw new Error('请先上传文件');
      const result = await projectsApi.saveImportTask(
        live.id,
        live.version,
        step ?? live.step,
        config,
        Array.from(selection),
        signal,
      );
      current.current = result;
      saveFailed.current = false;
      if (mounted.current) setTask(result);
      return result;
    });
    queue.current = job
      .catch((cause) => {
        saveFailed.current = true;
        if (mounted.current) setError(cause instanceof Error ? cause.message : '暂存失败，请重试');
      })
      .finally(() => {
        if (mounted.current) setSaving((count) => count - 1);
      });
    return job;
  }
  function changeConfiguration(value: ImportConfiguration) {
    setConfiguration(value);
    configRef.current = value;
    setError('');
    void persist(value, selectedRef.current).catch(() => {});
  }
  function changeSelection(value: Set<number>) {
    setSelected(value);
    selectedRef.current = value;
    void persist(configRef.current, value).catch(() => {});
  }
  async function action(work: (signal?: AbortSignal) => Promise<void>, stage?: string) {
    if (stage) await blocking.run(stage, perform);
    else await perform();

    async function perform(signal?: AbortSignal) {
      setBusy(true);
      setError('');
      try {
        await queue.current;
        signal?.throwIfAborted();
        await work(signal);
      } catch (cause) {
        if (mounted.current) setError(cause instanceof Error ? cause.message : '操作失败，请重试');
      } finally {
        if (mounted.current) setBusy(false);
      }
    }
  }
  async function upload(file: File) {
    await action(async (signal) => {
      validateExcelUpload(file);
      const result = await projectsApi.uploadImportTask(
        file,
        current.current?.version,
        current.current?.id,
        signal,
      );
      install(result);
      const first = result.inspection.sheets.find((sheet) => sheet.headerCandidates.length);
      if (first) {
        const config = chooseSheet(result, first.name);
        setConfiguration(config);
        configRef.current = config;
        const saved = await persist(config, new Set(), undefined, signal);
        setTask(saved);
      }
    }, '正在上传 Excel 并识别表头…');
  }
  async function move(step: number) {
    await action(
      async (signal) => {
        const result = await persist(configRef.current, selectedRef.current, step, signal);
        install(result);
      },
      step === 3 ? '正在预检 Excel…' : undefined,
    );
  }
  async function close() {
    await queue.current;
    if (saveFailed.current) {
      setError('暂存尚未成功，请重试保存后关闭。');
      return;
    }
    if (closeRoute) closeRoute();
    else navigate(config.backTo);
  }
  async function startOver() {
    if (!pending) return;
    await action(async () => {
      await projectsApi.discardImportTask(pending.version, pending.id);
      setPending(null);
      current.current = null;
      setTask(null);
      setConfiguration(emptyConfiguration);
      setSelected(new Set());
    });
  }
  async function confirm(payload?: Record<string, unknown>) {
    if (!current.current?.batch) return;
    const activeBatch = current.current.batch;
    const extraBody = payload ?? config.confirmPayload?.(activeBatch, selectedRef.current);
    await action(async (signal) => {
      const result = await projectsApi.confirmImport(
        activeBatch.batchId,
        Array.from(selectedRef.current),
        signal,
        extraBody,
      );
      if (result.status === 'COMPLETED') {
        ledgerSaved();
        setCompleted(result);
        setTask(null);
        current.current = null;
      } else {
        setError('导入仍在处理中，请刷新任务查看结果。');
        setTask((live) => (live ? { ...live, batch: result } : live));
      }
    }, '正在确认导入…');
  }
  function batchUpdated(batch: ImportBatch) {
    const live = current.current;
    if (!live) return;
    const updated = { ...live, batch };
    current.current = updated;
    setTask(updated);
    const next = new Set(
      batch.rows
        .filter((row) => selectedRef.current.has(row.rowNumber) && canImportRow(row))
        .map((row) => row.rowNumber),
    );
    const edited = editor && batch.rows.find((row) => row.rowNumber === editor.row.rowNumber);
    if (!config.manualSelectionAfterRepair && edited && canImportRow(edited))
      next.add(edited.rowNumber);
    changeSelection(next);
  }
  const step = task?.step ?? 1;
  const batch = task?.batch;
  const sheet = task?.inspection.sheets.find((sheet) => sheet.name === configuration.sheetName);
  const requiredAmountFields = config.requireAmountMapping ? config.amountFields : [];
  const missing = task ? missingMappings(task, configuration, requiredAmountFields) : [];
  const hasPreviewFailures = batch?.rows.some((row) => !canImportRow(row));
  const selectionError = batch ? config.selectionError?.(batch, selected) : '';
  const canConfirm =
    !selectionError &&
    !!batch &&
    batch.status === 'PREVIEWED' &&
    selected.size > 0 &&
    batch.rows.filter((row) => selected.has(row.rowNumber)).every(canImportRow);
  return {
    blocking,
    confirming,
    setConfirming,
    config,
    projectsApi,
    closeRoute,
    wizardBody,
    task,
    setTask,
    current,
    configuration,
    setConfiguration,
    configRef,
    selected,
    setSelected,
    selectedRef,
    pending,
    setPending,
    loading,
    busy,
    saving,
    error,
    completed,
    setCompleted,
    editor,
    setEditor,
    saveFailed,
    install,
    persist,
    changeConfiguration,
    changeSelection,
    action,
    upload,
    move,
    close,
    startOver,
    confirm,
    batchUpdated,
    step,
    batch,
    sheet,
    requiredAmountFields,
    missing,
    hasPreviewFailures,
    selectionError,
    canConfirm,
  };
}
export type ImportState = ReturnType<typeof useImportTask>;
