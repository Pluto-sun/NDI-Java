import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { localLedgerPage } from '../../shared/ui/LedgerPagination';
import { ActionLink } from '../../shared/ui/ActionButton';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { pageAmount } from '../../shared/ui/ledgerState';
import { Alert, Button, Table } from 'antd';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';

import { useCallback, useState } from 'react';

import { requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback } from '../../shared/ui/Feedback';
import { amount, dateTime } from '../../shared/ui/format';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';

const root = '/api/v1/admin/historical-snapshots';

const route = '/admin/historical-snapshots';
export function HistoricalSnapshotsPage({ accountId }: { accountId: string }) {
  const ledger = useManagementLedger(accountId, { month: 'month' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revisions, setRevisions] = useState<Record<string, string | number | null>[]>();
  const months = useLiveQuery<ImportedMonth[]>(
    useCallback((signal: AbortSignal) => requestAt(root, '/months', { signal }), []),
    '补录月份加载失败',
  );
  const filtered = (months.data ?? []).filter(
    (row) => !ledger.get('month') || row.month === ledger.get('month'),
  );
  const { rows, pagination } = localLedgerPage('有效补录月份', filtered, ledger);
  return (
    <LedgerPageShell
      title="历史快照导入"
      headerExtra={
        <ActionLink kind="import" to={route + '/import'}>
          Excel 导入
        </ActionLink>
      }
      compact
      className="settings-ledger management-ledger historical-snapshots-page"
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 12 }}
        data-testid="historical-snapshots-overwrite-notice"
        title="真实快照覆盖说明（仅系统管理员）"
        description="导入已有真实快照的历史月份时，系统将在校验步骤高亮红色覆盖预警（展示受影响月份、现网快照记录数与总金额），须勾选确认项并完成二次强确认后方可原子覆盖，覆盖前后摘要写入系统审计日志。"
      />
      <div style={{ width: 240 }}>
        <MonthPicker
          aria-label="补录月份筛选"
          value={ledger.get('month')}
          onChange={(value) => ledger.set('month', value)}
        />
      </div>{' '}
      {ledger.tools()}
      <section className="panel" aria-labelledby="imported-months-heading">
        <h2 id="imported-months-heading" className="title-with-tip">
          有效补录月份
          <InfoTooltip
            content="每行是一条项目月末明细，重复行分别计数。再次导入按整月替换，旧版本保留审计。命中已有真实快照的月份须由系统管理员经覆盖预警与二次强确认后方可替换。"
            label="补录月份说明"
            align="left"
          />
        </h2>
        {months.error && <Feedback tone="error">{months.error}</Feedback>}
        {months.error && !months.data ? null : months.busy && !months.data ? (
          <p role="status">正在加载补录月份…</p>
        ) : !months.data?.length ? (
          <>
            <p>暂无补录月份，可下载模板开始导入。</p>
            {pagination}
          </>
        ) : (
          <div className="table-scroll">
            <ManagementTable
              scope="HistoricalSnapshotsPage"
              aria-label="已确认的整月补录版本"
              size="small"
              style={{ fontVariantNumeric: 'tabular-nums' }}
              pagination={false}
              scroll={{ x: 'max-content' }}
              locale={{ emptyText: '暂无数据' }}
              rowKey={(row) => row.month}
              sticky
              dataSource={rows}
              summary={() =>
                rows.length ? (
                  <Table.Summary>
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0} colSpan={6}>
                        本页合计（当前筛选，本页 {rows.length} 条）　项目条目数{' '}
                        {pageAmount(rows.map((r) => r.rowCount))} 个　总金额{' '}
                        {pageAmount(rows.map((r) => r.totalAmount))} 万元
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                  </Table.Summary>
                ) : null
              }
              columns={[
                { title: '月份', key: '月份', render: (_, row) => <>{row.month}</> },
                { title: '来源', key: '来源', render: (_, row) => <>补录导入（非系统计算）</> },
                { title: '版本', key: '版本', render: (_, row) => <>{row.revision}</> },
                { title: '项目条目数', key: '项目条目数', render: (_, row) => <>{row.rowCount}</> },
                {
                  title: '总金额（万元）',
                  key: '总金额（万元）',
                  render: (_, row) => <>{amount(row.totalAmount)}</>,
                },
                {
                  title: '导入时间',
                  key: '导入时间',
                  render: (_, row) => <>{dateTime(row.importedAt)}</>,
                },
              ]}
            />
            {pagination}
          </div>
        )}
      </section>
      {error && <Feedback tone="error">{error}</Feedback>}
      <section className="panel">
        <h2>旧规则修订排查</h2>
        <p>列出审批通过月份之前曾被回改的快照，以及修订记录中保存的恢复依据。</p>
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              setRevisions(await requestAt(root, '/old-revisions'));
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : '排查失败');
            } finally {
              setBusy(false);
            }
          }}
        >
          查询受影响快照
        </Button>
        {revisions &&
          (revisions.length ? (
            <ul>
              {revisions.map((row) => (
                <li key={`${row.project_code}/${row.month_start}/${row.revision_no}`}>
                  <details>
                    <summary>
                      {row.project_code} · {row.month_start} · 修订 {row.revision_no}
                    </summary>
                    <pre style={{ maxWidth: '100%', overflowX: 'auto' }}>
                      {JSON.stringify(row, null, 2)}
                    </pre>
                  </details>
                </li>
              ))}
            </ul>
          ) : (
            <p>没有找到符合旧规则的历史修订。</p>
          ))}
      </section>
    </LedgerPageShell>
  );
}

interface ImportedMonth {
  month: string;
  revision: number;
  rowCount: number;
  totalAmount: number;
  importedAt: string;
}
