import { ActionButton } from '../../shared/ui/ActionButton';
import { Skeleton } from 'antd';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button, Empty } from 'antd';
import { useEffect, useRef, useState } from 'react';
import type { Page } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { Modal } from '../../shared/ui/Modal';
import { requestUuid } from '../../shared/util/crypto';
import { backupApi, type BackupTask } from './backupApi';

import { BackupRecord } from './BackupRecord';
function focusConfirmation(title: HTMLHeadingElement | null) {
  title?.focus();
}

export function BackupsPage({
  accountId,
  localDevelopment,
}: {
  accountId: string;
  localDevelopment: boolean;
}) {
  const ledger = useManagementLedger(accountId, {});
  const [records, setRecords] = useState<Page<BackupTask> | null>(null);
  const [enabled, setEnabled] = useState(false);
  const page = Number(ledger.get('page', '0'));
  const setPage = (value: number) => ledger.set('page', value);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const errorSummary = useRef<HTMLDivElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const previousConfirmation = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!confirming && previousConfirmation.current) createButton.current?.focus();
    previousConfirmation.current = confirming;
  }, [confirming]);
  useEffect(() => {
    if (error) errorSummary.current?.focus();
  }, [error]);
  useEffect(() => {
    let active = true;
    let fetching = false;
    let timer: number | undefined;
    const controller = new AbortController();
    setLoading(true);
    async function load() {
      if (fetching || !active) return;
      fetching = true;
      if (timer) window.clearTimeout(timer);
      try {
        const result = await backupApi.list(page, controller.signal, ledger.pageSize);
        if (active) {
          setRecords(result.records);
          setEnabled(result.enabled);
          setError('');
          if (
            result.records.items.some((item) => ['PENDING', 'RUNNING'].includes(item.status)) &&
            document.visibilityState === 'visible'
          )
            timer = window.setTimeout(() => void load(), 5000);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : '备份列表加载失败');
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }
    const visible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('focus', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [page, revision, ledger.pageSize]);
  async function submit() {
    if (submitting.current || !requestId.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const task = await backupApi.create(requestId.current);
      if (!mounted.current) return;
      setNotice(`备份任务已受理：${task.backupCode}。请等待状态变为已完成。`);
      requestId.current = null;
      setConfirming(false);
      setPage(0);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '提交失败，请刷新记录后重试原请求');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function download(task: BackupTask) {
    setDownloading(task.id);
    setError('');
    setNotice('正在校验归档，请稍候。');
    try {
      if (localDevelopment && (task.archiveBytes ?? 0) > 50 * 1024 * 1024)
        throw new Error(
          '开发态大于 50 MiB 的归档请通过带开发身份的命令行下载；正式会话使用浏览器流式下载，不受此内存限制。',
        );
      await backupApi.check(task.id);
      if (!mounted.current) return;
      const link = document.createElement('a');
      let objectUrl: string | null = null;
      if (localDevelopment) {
        const blob = await backupApi.blob(task.id);
        if (!mounted.current) return;
        objectUrl = URL.createObjectURL(blob);
        link.href = objectUrl;
      } else link.href = backupApi.url(task.id);
      link.download = `ndi-backup-${task.id}.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      setNotice('归档已校验，下载请求已提交；请检查浏览器下载列表并妥善保管文件。');
    } catch (cause) {
      setNotice('');
      setError(cause instanceof Error ? cause.message : '下载失败，请核查备份文件');
    } finally {
      setDownloading(null);
    }
  }
  const activeTask = records?.items.some((item) => ['PENDING', 'RUNNING'].includes(item.status));
  return (
    <LedgerPageShell
      title="备份管理"
      headerExtra={
        <div className="filter-actions">
          <ActionButton
            kind="secondary"
            loading={loading}
            onClick={() => setRevision((v) => v + 1)}
          >
            刷新列表
          </ActionButton>
          <ActionButton
            kind="create"
            ref={createButton}
            htmlType="button"

            disabled={!enabled || busy || loading || activeTask || confirming}
            onClick={() => {
              requestId.current = requestUuid();
              setConfirming(true);
              setNotice('');
              setError('');
            }}
          >
            创建备份
          </ActionButton>
        </div>
      }
      compact
      className="settings-ledger management-ledger backup-page"
    >
      <Feedback>归档包含敏感业务数据和密码摘要，请限制访问并妥善保管。</Feedback>
      {error && (
        <div ref={errorSummary} tabIndex={-1}>
          <Feedback tone="error">{error}</Feedback>
        </div>
      )}
      {notice && <Feedback tone={downloading ? 'muted' : 'success'}>{notice}</Feedback>}
      {!loading && !enabled && (
        <Feedback>
          服务端尚未启用备份。请配置受限持久化目录并设置 NDI_BACKUP_ENABLED=true；历史记录仍可查看。
        </Feedback>
      )}
      {confirming && (
        <Modal title="确认创建完整备份" busy={busy} onClose={() => setConfirming(false)}>
          <section className="panel" aria-labelledby="backup-confirm-title">
            <h2 ref={focusConfirmation} id="backup-confirm-title" tabIndex={-1}>
              确认创建完整备份
            </h2>
            <p>
              将读取完整数据库和已完成的正式对象。备份期间请勿发布数据库结构迁移；该操作不恢复或覆盖业务数据。
            </p>
            <p>
              网络异常后请先刷新记录，重试会沿用本次请求编号。取消页面确认不会撤销已受理的任务。
            </p>
            <div
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                marginBlock: 12,
              }}
            >
              <Button
                htmlType="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(false);
                  requestId.current = null;
                }}
              >
                取消创建
              </Button>
              <Button
                htmlType="button"
                type="primary"
                disabled={busy}
                onClick={() => void submit()}
              >
                {busy ? '正在提交…' : '确认创建'}
              </Button>
            </div>
          </section>
        </Modal>
      )}
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          justifyContent: 'flex-end',
          marginBlock: 12,
        }}
      >
        <span className="title-with-tip">
          <Button
            htmlType="button"
            disabled={loading}
            onClick={() => setRevision((value) => value + 1)}
          >
            刷新备份记录
          </Button>
          <InfoTooltip
            content="待处理任务在页面可见时每 5 秒刷新；失败不会自动重建。"
            label="备份刷新规则"
            align="right"
          />
        </span>
      </div>
      {loading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        records && (
          <>
            <p role="status" aria-live="polite" aria-atomic="true" className="subtle">
              当前页 {records.items.length} 条备份：
              {records.items.filter((item) => item.status === 'PENDING').length} 条等待处理，
              {records.items.filter((item) => item.status === 'RUNNING').length} 条正在归档，
              {records.items.filter((item) => item.status === 'SUCCEEDED').length} 条已完成，
              {records.items.filter((item) => item.status === 'FAILED').length} 条失败。
            </p>
            <ol className="backup-records" aria-label="备份记录">
              {records.items.map((item) => (
                <BackupRecord
                  key={item.id}
                  item={item}
                  downloading={downloading}
                  download={download}
                />
              ))}
            </ol>
            {!records.items.length && <Empty description="暂无备份记录" />}
            <LedgerPagination
              label="备份"
              page={page}
              pageSize={ledger.pageSize}
              onSizeChange={ledger.setPageSize}
              totalElements={records.totalElements}
              onPageChange={setPage}
            />
          </>
        )
      )}
    </LedgerPageShell>
  );
}
