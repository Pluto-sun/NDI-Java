import { Input, Button, Checkbox, Alert } from 'antd';
import { AppModal } from '../ui/AppModal';
import { ImportRowFields } from './ImportRowFields';
import { useBlockingOperation } from '../ui/useBlockingOperation';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Feedback } from '../ui/Feedback';
import { useImportWizard } from './context';
import type { ImportBatch } from './types';
import {
  classifyRowErrors,
  importRowChanges,
  editImportCells,
  sourceCells,
  rowErrors,
  type ImportRow,
} from './importWizard';

export function ImportRowDialog({
  batchId,
  row,
  fieldOrder,
  hiddenFields = [],
  mode,
  onClose,
  onSaved,
}: {
  batchId: string;
  row: ImportRow;
  fieldOrder: string[];
  hiddenFields?: string[];
  mode: 'edit' | 'name';
  onClose: () => void;
  onSaved: (batch: ImportBatch) => void;
}) {
  const blocking = useBlockingOperation();
  const config = useImportWizard();
  const { api: projectsApi } = config;
  const [cells, setCells] = useState(() => {
    const values =
      mode === 'edit'
        ? editImportCells(row.sourceCellsJson, config)
        : sourceCells(row.sourceCellsJson);
    const format = config.formatAmount;
    if (format)
      for (const key of config.amountFields)
        if (Object.hasOwn(values, key)) values[key] = format(values[key]);
    return values;
  });
  const mappedFields = new Set(fieldOrder);
  const fields = [
    ...fieldOrder.filter((field) => Object.hasOwn(cells, field)),
    ...Object.keys(cells)
      .filter((field) => !mappedFields.has(field))
      .sort((left, right) => left.localeCompare(right, 'zh-CN', { numeric: true })),
  ].filter((field) => !hiddenFields.includes(field) && !config.hiddenRowFields?.includes(field));
  const [reason, setReason] = useState(row.nameReview?.reason ?? '');
  const [confirmed, setConfirmed] = useState(row.nameReview?.confirmed ?? false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');

  const errors = mode === 'edit' ? rowErrors(row.errorsJson) : [];
  const { fieldErrors, summaryErrors } =
    mode === 'edit'
      ? classifyRowErrors(errors, fields, config)
      : { fieldErrors: {} as Record<string, string[]>, summaryErrors: [] as string[] };
  const fieldErrorCount = Object.keys(fieldErrors).length;
  const rowIdentifier =
    (config.rowTitleFields ?? ['项目名称'])
      .map((field) => cells[field]?.trim())
      .filter(Boolean)
      .join(' · ') ||
    config.emptyValueLabel ||
    '未填写标识';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await blocking.run('正在保存修正并重新预检…', async (signal) => {
      setBusy(true);
      setError('');
      try {
        let result: ImportBatch;
        if (mode === 'name')
          result = await projectsApi.decideImportName!(
            batchId,
            row.rowNumber,
            row.revisionNo,
            reason,
            row.nameReview!.fingerprint,
            signal,
          );
        else {
          const changes = importRowChanges(row, cells);
          if (!Object.keys(changes).length) {
            setError('请先修改至少一个字段。');
            return;
          }
          result = await projectsApi.reviseImportRow(
            batchId,
            row.rowNumber,
            row.revisionNo,
            changes,
            signal,
          );
        }
        onSaved(result);
        onClose();
      } catch (cause) {
        if (signal.reason?.name !== 'AbortError')
          setError(cause instanceof Error ? cause.message : '保存失败，请重试');
      } finally {
        if (signal.reason?.name !== 'AbortError') setBusy(false);
      }
    });
  }

  return (
    <AppModal
      open
      width="min(1040px,94vw)"
      footer={null}
      submitting={busy}
      onCancel={onClose}
      title={mode === 'name' ? `第 ${row.rowNumber} 行相似项目确认` : `修正第 ${row.rowNumber} 行`}
    >
      {blocking.overlay}
      <div className="import-row-header">
        <div>
          <h2 tabIndex={-1}>{mode === 'name' ? '核对相似项目' : '查看与修正导入数据'}</h2>
          <p className="import-row-subtitle">
            {rowIdentifier} · Excel 原行号 {row.rowNumber}
          </p>
        </div>
        {mode === 'edit' && errors.length > 0 && (
          <span className="import-row-error-badge">共 {errors.length} 项待修正</span>
        )}
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      <form
        onSubmit={(event) => void submit(event)}
        onKeyDown={(event) => {
          // Select 收起后，退场中的 Portal 仍会截走下一次 Escape。
          if (
            event.key === 'Escape' &&
            !event.nativeEvent.isComposing &&
            !event.defaultPrevented &&
            (event.target as Element).matches('[role="combobox"][aria-expanded="false"]')
          ) {
            event.stopPropagation();
            if (!busy && !event.repeat) onClose();
          }
        }}
      >
        {mode === 'name' && row.nameReview ? (
          <>
            <p className="subtle">
              {row.nameReview.level === 'STRONG'
                ? '与已有或文件内项目高度相似，请修改名称，或填写至少 5 字的差异说明。'
                : '存在相似项目，请核对并确认不是同一项目。'}
            </p>
            <ul className="import-name-matches">
              {row.nameReview.matches.map((match) => (
                <li
                  style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}
                  key={match.projectId ?? match.sourceRowNumber ?? match.projectName}
                >
                  <strong>{match.projectName}</strong>
                  <span>{(match.score * 100).toFixed(1)}%</span>
                  <small>
                    {match.sourceRowNumber
                      ? `本文件第 ${match.sourceRowNumber} 行`
                      : match.projectCode}
                  </small>
                  {match.projectId && (
                    <Link to={`/opportunities/${match.projectId}`} target="_blank" rel="noreferrer">
                      查看已有项目 ↗
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <label>
              差异说明{row.nameReview.level === 'STRONG' ? '（必填，至少 5 字）' : '（选填）'}
              <Input.TextArea
                value={reason}
                minLength={row.nameReview.level === 'STRONG' ? 5 : undefined}
                required={row.nameReview.level === 'STRONG'}
                maxLength={1000}
                rows={3}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <Checkbox checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}>
              确认不是同一项目
            </Checkbox>{' '}
          </>
        ) : (
          <>
            {summaryErrors.length > 0 ? (
              <Alert
                type="error"
                showIcon
                title="整行或跨字段校验提醒"
                description={
                  <ul>
                    {summaryErrors.map((message, index) => (
                      <li key={`${message}-${index}`}>{message}</li>
                    ))}
                  </ul>
                }
              />
            ) : (
              fieldErrorCount > 0 && (
                <p className="import-row-summary-hint" role="status">
                  本行共有 {fieldErrorCount} 项字段校验未通过，已在下方标红定位。
                </p>
              )
            )}
            <ImportRowFields {...{ cells, setCells, fields, fieldErrors }} />{' '}
          </>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <Button disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button
            htmlType="submit"
            type="primary"
            disabled={busy || (mode === 'name' && !confirmed)}
          >
            {busy ? '保存中…' : mode === 'name' ? '确认并记录' : '保存并重新校验'}
          </Button>
        </div>
      </form>
    </AppModal>
  );
}
