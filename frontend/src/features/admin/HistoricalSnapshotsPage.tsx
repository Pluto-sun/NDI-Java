import { Button, Table } from 'antd';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';

import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback } from '../../shared/ui/Feedback';
import { amount, dateTime } from '../../shared/ui/format';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';

const root = '/api/v1/admin/historical-snapshots';

const route = '/admin/historical-snapshots';
export function HistoricalSnapshotsPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revisions, setRevisions] = useState<Record<string, string | number | null>[]>();
  const months = useLiveQuery<ImportedMonth[]>(
    useCallback((signal: AbortSignal) => requestAt(root, '/months', { signal }), []),
    '补录月份加载失败',
  );
  return (
    <LedgerPageShell className="historical-snapshots-page">
      <div className="page-heading" style={{ justifyContent: 'flex-end' }}>
        <Link className="primary-button" to={route + '/import'}>
          Excel 导入
        </Link>
      </div>
      <section className="panel" aria-labelledby="imported-months-heading">
        <h2 id="imported-months-heading" className="title-with-tip">
          有效补录月份
          <InfoTooltip
            content="每行是一条项目月末明细，重复行分别计数。再次导入按整月替换，旧版本保留审计。已有真实快照（包括真实计算结果为零）的月份不可补录；以后生成真实快照时优先使用真实结果。"
            label="补录月份说明"
            align="left"
          />
        </h2>
        {months.error && <Feedback tone="error">{months.error}</Feedback>}
        {months.error && !months.data ? null : months.busy && !months.data ? (
          <p role="status">正在加载补录月份…</p>
        ) : !months.data?.length ? (
          <p>暂无补录月份，可下载模板开始导入。</p>
        ) : (
          <div className="table-scroll">
            <Table
              aria-label="已确认的整月补录版本"
              size="small"
              style={{ minHeight: 120, fontVariantNumeric: 'tabular-nums' }}
              pagination={false}
              scroll={{ x: 'max-content' }}
              locale={{ emptyText: '暂无数据' }}
              rowKey={(row) => row.month}
              dataSource={months.data}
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
