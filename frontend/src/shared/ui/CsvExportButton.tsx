import { exportQuery, type ExportFormat } from '../api/exportQuery';
import { useState } from 'react';
import { requestBlobAt } from '../api/http';
import { downloadWorkbook } from '../imports/importWizard';
import type { ListId } from '../list-columns/api';
import { useTableMeta, resolveListIdByRoot } from '../list-columns/visibleColumnsStore';
import { ActionButton } from './ActionButton';
import { ColumnExportModal, type ExportColumnOption } from './ColumnExportModal';
import { Feedback } from './Feedback';

/** 使用已应用的 URL 条件弹出系统级选列弹窗并导出全部页，不提交尚未查询的筛选草稿。 */
export function CsvExportButton({
  root,
  query,
  filename,
  list,
  columns: propColumns,
  visibleColumnIds: propVisibleIds,
}: {
  root: string;
  query: string;
  filename: string;
  list?: ListId;
  columns?: ExportColumnOption[];
  visibleColumnIds?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [modalSnapshot, setModalSnapshot] = useState<{
    columns: ExportColumnOption[];
    visibleIds: string[];
    defaultIds: string[];
  } | null>(null);

  const listId = list ?? resolveListIdByRoot(root);

  const meta = useTableMeta(listId);
  function readModalSnapshot() {
    const hiddenSet = new Set(meta?.hiddenFields ?? []);
    const baseColumns: ExportColumnOption[] =
      propColumns ??
      meta?.columns.map((col) => ({
        id: col.id,
        label: col.label,
      })) ??
      [];
    const resolvedColumns: ExportColumnOption[] = baseColumns.map((col) => ({
      ...col,
      lockedHidden: Boolean(col.lockedHidden) || hiddenSet.has(col.id),
    }));
    const resolvedVisibleIds = (
      propVisibleIds ??
      meta?.visibleIds ??
      resolvedColumns.map((col) => col.id)
    ).filter((id) => !hiddenSet.has(id));
    const resolvedDefaultIds = (meta?.defaultOrder ?? resolvedColumns.map((col) => col.id)).filter(
      (id) => !hiddenSet.has(id),
    );
    return {
      columns: resolvedColumns,
      visibleIds: resolvedVisibleIds,
      defaultIds: resolvedDefaultIds,
    };
  }

  async function doExport(selectedFields: string[], format: ExportFormat) {
    setBusy(true);
    setError('');
    const params = exportQuery(query, selectedFields, format);
    try {
      downloadWorkbook(
        await requestBlobAt(
          root,
          (listId === 'GEWU_DEVICE' ? '/export?' : '/export.csv?') + params.toString(),
        ),
        filename + '.' + format,
      );
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败，请重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ActionButton
        kind="export"
        aria-label="导出"
        loading={busy}
        disabled={busy || (!meta && !propColumns)}
        title="配置导出字段并导出当前已应用筛选条件内的全部记录"
        className="ndi-antd-scope"
        data-testid={`ledger-export-csv-btn${listId ? '-' + listId.toLowerCase() : ''}`}
        onClick={() => {
          setError('');
          const snapshot = readModalSnapshot();
          if (snapshot.columns.length > 0) {
            setModalSnapshot(snapshot);
            setOpen(true);
          }
        }}
      >
        {busy ? '导出中…' : '导出'}
      </ActionButton>
      {error && !open && <Feedback tone="error">{error}</Feedback>}
      {open && modalSnapshot && (
        <ColumnExportModal
          open={open}
          title={`导出配置 · ${filename}`}

          columns={modalSnapshot.columns}
          visibleColumnIds={modalSnapshot.visibleIds}
          defaultColumnIds={modalSnapshot.defaultIds}
          submitting={busy}
          error={error}

          data-testid={`ledger-export-csv-modal${listId ? '-' + listId.toLowerCase() : ''}`}
          onCancel={() => {
            setOpen(false);
            setError('');
          }}
          onConfirm={doExport}
        />
      )}
    </>
  );
}
