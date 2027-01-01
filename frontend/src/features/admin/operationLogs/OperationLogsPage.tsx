import { Button } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ApiError, type Page } from '../../../shared/api/http';
import { Feedback } from '../../../shared/ui/Feedback';
import { LedgerPageShell } from '../../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../../shared/ui/LedgerPagination';
import { DetailDrawerShell } from '../../../shared/ui/OverlayShell';
import { TableToolbar } from '../../../shared/ui/TableToolbar';
import { downloadBlob } from '../../../shared/util/downloadAttachment';
import { logsApi } from './api';
import { LogFilters } from './LogFilters';
import { LogDetails, LogTable } from './LogTable';
import { filterParams, readQuery, type Filters } from './query';
import type { LogRow, LogDetail } from './types';

const limitMessage = '单次最多导出 10,000 条操作日志，请缩小筛选范围后重试。';

export default function OperationLogsPage() {
  const location = useLocation();
  return <LogLedger key={location.key} />;
}

function LogLedger() {
  const [params, change] = useSearchParams();
  const [{ page, size, ...filters }] = useState(() => readQuery(params));
  const applied = filterParams(filters).toString();
  const [records, setRecords] = useState<Page<LogRow>>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const download = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    logsApi
      .list(applied + '&page=' + page + '&size=' + size, signal)
      .then((data) => {
        if (!signal.aborted) setRecords(data);
      })
      .catch((cause) => {
        if (!signal.aborted) setError(cause instanceof Error ? cause.message : '操作日志加载失败');
      });
    return () => {
      controller.abort();
      download.current?.abort();
    };
  }, [applied, page, size]);

  function apply(values: Filters, nextPage = 0, nextSize = size) {
    if (values.from && values.to && values.from > values.to) {
      setNotice('开始日期不能晚于结束日期。');
      return;
    }
    const next = filterParams(values);
    next.set('page', String(nextPage));
    next.set('size', String(nextSize));
    change(next);
  }

  async function exportCsv() {
    if (!records || download.current) return;
    if (records.totalElements > 10000) {
      setNotice(limitMessage);
      return;
    }
    const controller = new AbortController();
    download.current = controller;
    setExporting(true);
    setNotice('');
    try {
      const blob = await logsApi.exportCsv(applied, controller.signal);
      if (!controller.signal.aborted) downloadBlob(blob, 'operation-logs.csv');
    } catch (cause) {
      if (!controller.signal.aborted)
        setNotice(
          cause instanceof ApiError && cause.code === 'OPERATION_LOG_EXPORT_LIMIT'
            ? limitMessage
            : cause instanceof Error
              ? cause.message
              : '导出失败，请稍后重试。',
        );
    } finally {
      download.current = null;
      if (!controller.signal.aborted) setExporting(false);
    }
  }
  const loading = !records && !error;
  return (
    <LedgerPageShell
      title="操作日志"
      subtitle="北京时间 · 默认近 30 天，清空起止日期可查询全部时间"
      testIdPrefix="operation-logs"
      filters={
        <LogFilters
          filters={filters}
          loading={loading}
          onApply={apply}
          onReset={() => change({})}
        />
      }
      feedback={(notice || error) && <Feedback tone="error">{notice || error}</Feedback>}
      toolbar={
        <TableToolbar>
          <Button
            data-testid="operation-logs-export-btn"
            loading={exporting}
            disabled={!records}
            onClick={exportCsv}
          >
            导出 CSV
          </Button>
          <span>按已查询条件导出，单次最多 10,000 条</span>
        </TableToolbar>
      }
      pagination={
        <LedgerPagination
          label="操作日志"
          page={page}
          pageSize={size}
          totalElements={records?.totalElements ?? 0}
          disabled={loading}
          onPageChange={(value) => apply(filters, value)}
          onSizeChange={(value) => apply(filters, 0, value)}
        />
      }
      overlays={
        selected && (
          <LogDrawer key={selected} id={selected} onClose={() => setSelected(undefined)} />
        )
      }
    >
      <LogTable rows={records?.items ?? []} loading={loading} onView={setSelected} />
    </LedgerPageShell>
  );
}

function LogDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<LogDetail>();
  const [attempt, setAttempt] = useState(0);
  function retry() {
    setData(undefined);
    setError('');
    setAttempt((value) => value + 1);
  }
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    logsApi
      .detail(id, signal)
      .then((value) => {
        if (!signal.aborted) setData(value);
      })
      .catch(() => {
        if (!signal.aborted) setError('操作日志详情加载失败。');
      });
    return () => controller.abort();
  }, [id, attempt]);
  return (
    <DetailDrawerShell
      open
      testIdPrefix="operation-logs"
      title="操作日志详情"
      loading={!data && !error}
      onClose={onClose}
    >
      {error && (
        <Feedback tone="error">
          {error}{' '}
          <Button data-testid="operation-logs-retry-btn" onClick={retry}>
            重试
          </Button>
        </Feedback>
      )}
      {data && <LogDetails data={data} onRetry={retry} />}
    </DetailDrawerShell>
  );
}
