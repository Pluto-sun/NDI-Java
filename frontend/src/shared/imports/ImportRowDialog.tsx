import { useBlockingOperation } from '../ui/useBlockingOperation';
import { Select } from '../ui/Select';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../ui/Modal';
import { Feedback } from '../ui/Feedback';
import { useImportWizard } from './context';
import type { ImportBatch } from './types';
import {
  buildImportFieldGroups,
  changeImportCell,
  classifyRowErrors,
  importRowChanges,
  isMultilineImportField,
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
  const groups = buildImportFieldGroups(fields, config.rowFieldGroups);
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
    <Modal
      className={mode === 'edit' ? 'import-row-dialog' : undefined}
      title={mode === 'name' ? `第 ${row.rowNumber} 行相似项目确认` : `修正第 ${row.rowNumber} 行`}
      busy={busy}
      onClose={onClose}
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
      <form onSubmit={(event) => void submit(event)}>
        {mode === 'name' && row.nameReview ? (
          <>
            <p className="subtle">
              {row.nameReview.level === 'STRONG'
                ? '与已有或文件内项目高度相似，请修改名称，或填写至少 5 字的差异说明。'
                : '存在相似项目，请核对并确认不是同一项目。'}
            </p>
            <ul className="import-name-matches">
              {row.nameReview.matches.map((match, index) => (
                <li key={index}>
                  <strong>{match.projectName}</strong>
                  <span>{(match.score * 100).toFixed(1)}%</span>
                  <small>
                    {match.sourceRowNumber
                      ? `本文件第 ${match.sourceRowNumber} 行`
                      : match.projectCode}
                  </small>
                  {match.projectId && (
                    <Link to={`/projects/${match.projectId}`} target="_blank" rel="noreferrer">
                      查看已有项目 ↗
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <label>
              差异说明{row.nameReview.level === 'STRONG' ? '（必填，至少 5 字）' : '（选填）'}
              <textarea
                value={reason}
                minLength={row.nameReview.level === 'STRONG' ? 5 : undefined}
                required={row.nameReview.level === 'STRONG'}
                maxLength={1000}
                rows={3}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                required
              />
              确认不是同一项目
            </label>
          </>
        ) : (
          <>
            {summaryErrors.length > 0 ? (
              <div className="import-row-summary-errors" role="alert">
                <strong>整行或跨字段校验提醒</strong>
                <ul>
                  {summaryErrors.map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
              </div>
            ) : (
              fieldErrorCount > 0 && (
                <p className="import-row-summary-hint" role="status">
                  本行共有 {fieldErrorCount} 项字段校验未通过，已在下方标红定位。
                </p>
              )
            )}
            <div className="import-row-groups">
              {groups.map((group) => (
                <fieldset key={group.title} className="import-row-group">
                  <legend>{group.title}</legend>
                  <div className="import-row-fields import-row-grid">
                    {group.fields.map((field) => {
                      const rawValue = config.displayCell?.(field, cells[field]) ?? cells[field];
                      const inputValue = config.emptyValueLabel && !rawValue.trim() ? '' : rawValue;
                      const multiple = config.multipleFieldOptions?.(field);
                      const selected = multiple
                        ? rawValue
                            .split(/[,，、;；\n]+/)
                            .map((item) => item.trim())
                            .filter(Boolean)
                            .map(
                              (item) => multiple.find(({ label }) => label === item)?.code ?? item,
                            )
                        : [];
                      const options = config.fieldOptions?.(field, cells);
                      const province =
                        field === config.province?.field ||
                        field === config.province?.secondaryField;
                      const change = (value: string) =>
                        setCells((current) => changeImportCell(config, current, field, value));
                      const originalOnly = Boolean(
                        rawValue &&
                        (province || config.province?.cityField === field) &&
                        !options?.includes(rawValue),
                      );
                      const multiline =
                        !multiple && !options && isMultilineImportField(field, config);
                      const errs = fieldErrors[field];
                      const hasError = Boolean(errs?.length);
                      const labelText = config.fieldLabel?.(field) ?? field;

                      return (
                        <label
                          key={field}
                          className={[
                            'import-field-item',
                            multiline ? 'import-field-full' : '',
                            hasError ? 'is-invalid' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          {labelText}
                          {multiple ? (
                            <select
                              multiple
                              aria-label={labelText}
                              aria-invalid={hasError || undefined}
                              value={selected}
                              onChange={(event) => {
                                const value = Array.from(
                                  event.currentTarget.selectedOptions,
                                  (option) => option.value,
                                ).join('；');
                                setCells((current) => ({ ...current, [field]: value }));
                              }}
                            >
                              {selected
                                .filter((item) => !multiple.some(({ code }) => code === item))
                                .map((item) => (
                                  <option key={item} value={item}>
                                    {item}（原值）
                                  </option>
                                ))}
                              {multiple.map(({ code, label }) => (
                                <option key={code} value={code}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          ) : options ? (
                            <Select
                              aria-label={labelText}
                              aria-invalid={hasError || undefined}
                              initialSearch={originalOnly ? (province ? rawValue : '') : undefined}
                              value={rawValue}
                              onChange={(event) => change(event.target.value)}
                            >
                              {!options.includes(rawValue) && (
                                <option
                                  value={rawValue}
                                  disabled={originalOnly}
                                  hidden={originalOnly}
                                >
                                  {rawValue || config.emptyValueLabel || '请选择'}
                                </option>
                              )}
                              {options.map((option) => (
                                <option key={option} value={option}>
                                  {option || config.emptyValueLabel || '未填写'}
                                </option>
                              ))}
                            </Select>
                          ) : multiline ? (
                            <textarea
                              aria-label={labelText}
                              aria-invalid={hasError || undefined}
                              placeholder={config.emptyValueLabel}
                              rows={3}
                              value={inputValue}
                              maxLength={
                                ['首条项目进展', '下一步动作'].includes(field) ? 10000 : 4000
                              }
                              onChange={(event) => change(event.target.value)}
                            />
                          ) : (
                            <input
                              type="text"
                              aria-label={labelText}
                              aria-invalid={hasError || undefined}
                              placeholder={config.emptyValueLabel}
                              value={inputValue}
                              maxLength={4000}
                              onChange={(event) => change(event.target.value)}
                            />
                          )}
                          {hasError && (
                            <span className="import-field-error" role="alert">
                              {errs.join('；')}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          </>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>
            取消
          </button>
          <button className="primary-button" disabled={busy || (mode === 'name' && !confirmed)}>
            {busy ? '保存中…' : mode === 'name' ? '确认并记录' : '保存并重新校验'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
