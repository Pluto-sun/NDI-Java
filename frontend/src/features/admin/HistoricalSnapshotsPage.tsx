import './HistoricalSnapshotsPage.css';
import type { ReferenceData } from '../../shared/types';
import { PROJECT_STAGE_TABS, displayImportedProjectStage } from '../../shared/ui/ProjectStageTabs';
import { useCallback, useState } from 'react';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { dateTime, amount } from '../../shared/ui/format';
import type { ImportBatch } from '../../shared/imports/types';
import { Link } from 'react-router-dom';
import { requestAt } from '../../shared/api/http';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';

const root = '/api/v1/admin/historical-snapshots';
const api = tabularImportApi(root);
const route = '/admin/historical-snapshots';

function wholeMonthSelectionError(batch: ImportBatch, selected: ReadonlySet<number>) {
  if (!selected.size) return '';
  const monthOf = (row: ImportBatch['rows'][number]) => {
    try {
      return String(JSON.parse(row.sourceCellsJson || '{}')['快照月份'] || '').trim();
    } catch {
      return '';
    }
  };
  const months = new Set(batch.rows.filter((row) => selected.has(row.rowNumber)).map(monthOf));
  if (batch.rows.some((row) => !/^\d{4}-\d{2}$/.test(monthOf(row))))
    return '请先修正所有行的快照月份。';
  const incomplete = batch.rows.find(
    (row) => months.has(monthOf(row)) && (row.status !== 'READY' || !selected.has(row.rowNumber)),
  );
  return incomplete
    ? `${monthOf(incomplete)} 须修正全部失败行并选中该月全部记录，不能部分覆盖。`
    : '';
}

export function HistoricalSnapshotWizard({
  loadReference,
}: {
  loadReference: (signal: AbortSignal) => Promise<ReferenceData>;
}) {
  const { data: reference, error } = useLiveQuery(loadReference, '历史快照字典加载失败');
  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!reference) return <Loading />;
  return (
    <ImportWizardPage
      config={{
        api,
        title: '历史快照',
        province: {
          field: '月末归属省分',
          names: reference.provinces.map(({ name }) => name),
          cityField: '地市',
        },
        displayCell: (field, value) =>
          field === '月末阶段' ? displayImportedProjectStage(value) : value,
        fieldOptions: (field, values) =>
          field === '月末归属省分'
            ? ['', ...reference.provinces.map((p) => p.name)]
            : field === '地市'
              ? [
                  '',
                  ...reference.cities
                    .filter(
                      (c) =>
                        c.provinceId ===
                        reference.provinces.find((p) => p.name === values['月末归属省分'])?.id,
                    )
                    .map((c) => c.name),
                ]
              : field === '月末客户所属行业'
                ? ['', ...reference.industries.map((i) => i.label)]
                : field === '月末阶段'
                  ? [
                      '',
                      ...PROJECT_STAGE_TABS.filter(({ code }) => code).map(({ label }) => label),
                      '已终止',
                    ]
                  : undefined,
        backTo: route,
        backLabel: '返回历史快照',
        entryHint: '补充缺少真实快照的历史月份，仅用于项目管理驾驶舱趋势。',
        selectionError: wholeMonthSelectionError,
        confirmationMessage:
          '所选月份将以本次文件中的全部明细重新计算，整体替换这些月份的有效补录指标。未选月份不变；旧版本保留审计。每行计一个项目，重复行分别计数。',
        amountFields: ['月末项目总金额'],
        rowFieldGroups: [
          {
            title: '归属与阶段',
            fields: ['快照月份', '月末归属省分', '地市', '月末客户所属行业', '月末阶段'],
          },
          {
            title: '月末金额（万元）',
            fields: ['月末项目总金额'],
            match: (field) => field.includes('金额'),
          },
        ],
        rowTitleFields: ['快照月份', '月末阶段'],
        rowLocationFields: ['月末归属省分', '地市'],
        uploadHint:
          '无需项目编号，每行计一个项目且不去重。仅允许已结束、没有真实快照的月份；四项产品金额必填，未使用填 0。',
        noDuplicateMessage: '已通过快照校验',
        previewHint: '按整月全量替换，须修正并选中该月全部记录。同月旧补录不累加，其他月份不变。',
      }}
    />
  );
}

export function HistoricalSnapshotsPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revisions, setRevisions] = useState<Record<string, string | number | null>[]>();
  const months = useLiveQuery<ImportedMonth[]>(
    useCallback((signal: AbortSignal) => requestAt(root, '/months', { signal }), []),
    '补录月份加载失败',
  );
  return (
    <div className="historical-snapshots-page">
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
            <table>
              <caption className="sr-only">已确认的整月补录版本</caption>
              <thead>
                <tr>
                  <th scope="col">月份</th>
                  <th scope="col">来源</th>
                  <th scope="col">版本</th>
                  <th scope="col">项目条目数</th>
                  <th scope="col">总金额（万元）</th>
                  <th scope="col">导入时间</th>
                </tr>
              </thead>
              <tbody>
                {months.data.map((row) => (
                  <tr key={row.month}>
                    <td>{row.month}</td>
                    <td>补录导入（非系统计算）</td>
                    <td>{row.revision}</td>
                    <td>{row.rowCount}</td>
                    <td>{amount(row.totalAmount)}</td>
                    <td>{dateTime(row.importedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {error && <Feedback tone="error">{error}</Feedback>}
      <section className="panel">
        <h2>旧规则修订排查</h2>
        <p>列出审批通过月份之前曾被回改的快照，以及修订记录中保存的恢复依据。</p>
        <button
          className="secondary-button"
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
        </button>
        {revisions &&
          (revisions.length ? (
            <ul>
              {revisions.map((row) => (
                <li key={`${row.project_code}/${row.month_start}/${row.revision_no}`}>
                  <details>
                    <summary>
                      {row.project_code} · {row.month_start} · 修订 {row.revision_no}
                    </summary>
                    <pre className="table-scroll">{JSON.stringify(row, null, 2)}</pre>
                  </details>
                </li>
              ))}
            </ul>
          ) : (
            <p>没有找到符合旧规则的历史修订。</p>
          ))}
      </section>
    </div>
  );
}

interface ImportedMonth {
  month: string;
  revision: number;
  rowCount: number;
  totalAmount: number;
  importedAt: string;
}
