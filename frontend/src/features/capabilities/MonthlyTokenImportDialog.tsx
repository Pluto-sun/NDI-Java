import { Alert, Input as AntInput, Button, Result, Upload } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { requestAt, requestBlobAt } from '../../shared/api/http';
import { downloadWorkbook } from '../../shared/imports/importWizard';
import { validateExcelUpload } from '../../shared/imports/limits';
import { AppModal } from '../../shared/ui/AppModal';
import { Feedback } from '../../shared/ui/Feedback';
import { ImportStepsShell } from '../../shared/ui/ImportStepsShell';
import { ListPagination } from '../../shared/ui/ListPagination';
import { useBlockingOperation } from '../../shared/ui/useBlockingOperation';
import { labels, Row, TokenPreviewTable } from './TokenPreviewTable';
import { actionBar } from './actionBar';

import { Select } from '../../shared/ui/Select';
import { LiveAgentImportTabs } from './LiveAgentImportTabs';

interface Preview {
  sheet: string;
  sheets: string[];
  rows: Row[];
  fingerprint: string;
}

const root = '/api/v1/capability/agents-live/token-import';
const pageSize = 10;

export function MonthlyTokenImportDialog({ onSwitch }: { onSwitch: (monthly: boolean) => void }) {
  const navigate = useNavigate();
  const [year, setYear] = useState(() =>
    new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Shanghai' }).format(
      new Date(),
    ),
  );
  const [file, setFile] = useState<File>();
  const [sheet, setSheet] = useState('');
  const [sheets, setSheets] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview>();
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const blocking = useBlockingOperation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [imported, setImported] = useState<number>();

  async function submit(mode: 'preview' | 'confirm' | 'export') {
    if (!file || busy) return;
    const workbook = file;
    if (mode === 'export') await perform();
    else
      await blocking.run(
        mode === 'confirm' ? '正在确认导入…' : '正在读取并预检月度 Token…',
        perform,
      );

    async function perform(signal?: AbortSignal) {
      setBusy(true);
      setError('');
      setImported(undefined);
      const form = new FormData();
      form.append('file', workbook);
      form.append('year', year);
      if (sheet) form.append('sheet', sheet);
      try {
        validateExcelUpload(workbook);
        if (mode === 'export') {
          if (!preview) return;
          form.set('sheet', preview.sheet);
          form.append('fingerprint', preview.fingerprint);
          downloadWorkbook(
            await requestBlobAt(root, '/failed-rows/original', {
              method: 'POST',
              body: form,
              signal,
            }),
            '月度 Token 导入预检失败原始数据.xlsx',
          );
        } else if (mode === 'confirm') {
          form.append(
            'selection',
            new Blob([JSON.stringify(selected)], { type: 'application/json' }),
          );
          const saved = await requestAt<number>(root, '/confirm', {
            method: 'POST',
            body: form,
            signal,
          });
          setImported(saved);
          setPreview(undefined);
          setSelected([]);
          setFile(undefined);
          setSheet('');
          setSheets([]);
        } else {
          setPreview(undefined);
          setSelected([]);
          const result = await requestAt<Preview>(root, '/preview', {
            method: 'POST',
            body: form,
            signal,
          });
          setPreview(result);
          setSheets(result.sheets);
          setSheet(result.sheet);
          setSelected(result.rows.filter((row) => row.status === 'READY').map((row) => row.key));
          setFilter('ALL');
          setPage(0);
        }
      } catch (cause) {
        if (signal?.reason?.name === 'AbortError') return;
        setError(
          cause instanceof Error
            ? cause.message
            : mode === 'export'
              ? '导出失败，请重试'
              : '导入失败，请重试',
        );
      } finally {
        if (signal?.reason?.name !== 'AbortError') setBusy(false);
      }
    }
  }

  const rows = preview?.rows.filter((row) => filter === 'ALL' || filter === row.status) ?? [];
  return (
    <AppModal
      data-testid="monthly-token-import"
      open
      width={1080}
      footer={null}
      title={<LiveAgentImportTabs monthly disabled={busy} onChange={onSwitch} />}
      submitting={busy}
      onCancel={() => navigate('/capability/agents-live')}
    >
      <ImportStepsShell step={preview ? 2 : 1} completed={imported !== undefined}>
        {blocking.overlay}
        <div
          style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0,1fr)', marginTop: 12 }}
          aria-busy={busy}
        >
          <Alert
            type="info"
            showIcon

            description={
              <details>
                <summary>导入规则与匹配说明（最大 20 MB）</summary>
                <p>
                  上传原有横表，文件最大 20
                  MB。填写统计年份。按省分、智能体名称和应用项目名称匹配已有记录，也可在 Excel
                  中填写「系统ID」。导入只读取文字和用量，忽略内嵌图片、截图链接及图片公式；截图可在明细中手动补录。
                </p>
              </details>
            }
          />
          {error && <Feedback tone="error">{error}</Feedback>}
          {imported !== undefined && (
            <Result status="success" title={`已处理 ${imported} 条月度记录。`} />
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submit('preview');
            }}
          >
            <div className="form-grid">
              <label>
                统计年份
                <AntInput
                  type="number"
                  required
                  min={1900}
                  max={9999}
                  disabled={busy}
                  value={year}
                  onChange={(event) => {
                    setYear(event.target.value);
                    setPreview(undefined);
                  }}
                />
              </label>
              <Upload.Dragger
                aria-label="Excel 文件"
                disabled={busy}
                accept=".xlsx"
                maxCount={1}
                key={imported ?? 'file'}
                onRemove={() => {
                  setFile(undefined);
                  setPreview(undefined);
                  setSheets([]);
                  setSheet('');
                }}
                beforeUpload={(f) => {
                  setFile(f);
                  setPreview(undefined);
                  setSheets([]);
                  setSheet('');
                  setImported(undefined);
                  return false;
                }}
              >
                Excel 文件 · 点击或拖拽上传 {file?.name}
              </Upload.Dragger>
              {sheets.length > 0 && (
                <label>
                  工作表
                  <Select
                    value={sheet}
                    disabled={busy}
                    onChange={(event) => {
                      setSheet(event.target.value);
                      setPreview(undefined);
                      setSelected([]);
                      setPreview(undefined);
                    }}
                  >
                    {sheets.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </Select>
                </label>
              )}
            </div>
            <Button htmlType="submit" type="primary" disabled={busy || !file}>
              开始预检
            </Button>
          </form>
          {preview && (
            <>
              {preview.rows.some((row) => row.status === 'FAILED') && (
                <div className="action-row">
                  <Button
                    htmlType="button"

                    disabled={busy}
                    onClick={() => void submit('export')}
                  >
                    导出预检失败原始数据
                  </Button>
                </div>
              )}
              <div className="action-row" role="group" aria-label="月度 Token 预检状态">
                {Object.entries({ ALL: '全部', ...labels }).map(([key, label]) => (
                  <Button
                    htmlType="button"
                    key={key}
                    type={filter === key ? 'primary' : 'default'}
                    disabled={busy}
                    aria-pressed={filter === key}
                    onClick={() => {
                      setFilter(key);
                      setPage(0);
                    }}
                  >
                    {label}
                    {key === 'ALL'
                      ? preview.rows.length
                      : preview.rows.filter((row) => row.status === key).length}
                  </Button>
                ))}
              </div>
              <TokenPreviewTable
                rows={rows.slice(page * pageSize, (page + 1) * pageSize)}
                selected={selected}
                busy={busy}
                setSelected={setSelected}
              />
              <ListPagination
                label="预检结果"
                page={page}
                totalPages={Math.ceil(rows.length / pageSize)}
                totalElements={rows.length}
                onPageChange={setPage}
                disabled={busy}
              />
              <div style={actionBar}>
                <Button
                  htmlType="button"
                  type="primary"
                  disabled={busy || selected.length === 0}
                  onClick={() => void submit('confirm')}
                >
                  确认导入 {selected.length} 条
                </Button>
              </div>
            </>
          )}
        </div>
      </ImportStepsShell>
    </AppModal>
  );
}
