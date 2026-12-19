import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import type { ImportBatch } from '../../shared/imports/types';
import type { ReferenceData } from '../../shared/types';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { PROJECT_STAGE_TABS, displayImportedProjectStage } from '../../shared/ui/ProjectStageTabs';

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
