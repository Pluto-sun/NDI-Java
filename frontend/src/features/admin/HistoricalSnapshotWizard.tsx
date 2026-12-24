import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Alert, Checkbox, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import type { ImportBatch } from '../../shared/imports/types';
import type { ReferenceData } from '../../shared/types';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { formatWan } from '../../shared/ui/format';
import { PROJECT_STAGE_TABS, displayImportedProjectStage } from '../../shared/ui/ProjectStageTabs';
import { getDefaultImportTemplate } from './importTemplateMockAdapter';

const root = '/api/v1/admin/historical-snapshots';
const api = tabularImportApi(root);
const route = '/admin/historical-snapshots';

// TODO(API): 接入后端导入模板字段配置接口，替换本地默认自定义备注
const SNAPSHOT_FIELD_NOTES = getDefaultImportTemplate('HISTORICAL_SNAPSHOTS').fields.map(
  ({ label, requirement, customNote }) => ({ label, requirement, customNote }),
);

function monthOfRow(row: ImportBatch['rows'][number]) {
  try {
    return String(JSON.parse(row.sourceCellsJson || '{}')['快照月份'] || '').trim();
  } catch {
    return '';
  }
}

function selectedRealConflicts(batch: ImportBatch, selected: ReadonlySet<number>) {
  const conflicts = batch.realSnapshotConflicts ?? [];
  if (!conflicts.length) return [];
  const selectedMonths = new Set(
    batch.rows.filter((row) => selected.has(row.rowNumber)).map(monthOfRow),
  );
  return conflicts.filter((item) => selectedMonths.has(item.month));
}

function wholeMonthSelectionError(
  batch: ImportBatch,
  selected: ReadonlySet<number>,
  overwriteAcknowledged: boolean,
) {
  if (!selected.size) return '';
  const months = new Set(batch.rows.filter((row) => selected.has(row.rowNumber)).map(monthOfRow));
  if (batch.rows.some((row) => !/^\d{4}-\d{2}$/.test(monthOfRow(row))))
    return '请先修正所有行的快照月份。';
  const incomplete = batch.rows.find(
    (row) =>
      months.has(monthOfRow(row)) && (row.status !== 'READY' || !selected.has(row.rowNumber)),
  );
  if (incomplete) {
    return `${monthOfRow(incomplete)} 须修正全部失败行并选中该月全部记录，不能部分覆盖。`;
  }
  const hitConflicts = selectedRealConflicts(batch, selected);
  if (hitConflicts.length > 0 && !overwriteAcknowledged) {
    return `所选记录命中 ${hitConflicts.length} 个已有真实快照月份，请先勾选上方覆盖预警确认项后再提交。`;
  }
  return '';
}

export function HistoricalSnapshotWizard({
  loadReference,
}: {
  loadReference: (signal: AbortSignal) => Promise<ReferenceData>;
}) {
  const { data: reference, error } = useLiveQuery(loadReference, '历史快照字典加载失败');
  const [overwriteAcknowledged, setOverwriteAcknowledged] = useState(false);

  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!reference) return <Loading />;

  return (
    <ImportWizardPage
      config={{
        api,
        title: '历史快照',
        templateFieldNotes: SNAPSHOT_FIELD_NOTES,
        uploadBanner: (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            data-testid="historical-snapshot-overwrite-rule-banner"
            title="管理员覆盖真实快照保护机制"
            description={
              <span style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', display: 'block' }}>
                系统管理员（SYSTEM_ADMIN）可对已有真实快照的已结束月份执行覆盖导入。预检命中真实快照月份时，将在第三步高亮红色覆盖预警（含现网记录数与总金额），并须勾选确认项及通过二次危险强确认弹窗后方可原子替换；覆盖前后摘要自动写入系统审计日志。
              </span>
            }
          />
        ),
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
        entryHint: '补充或由系统管理员强确认覆盖历史月份快照，同步用于商机驾驶舱历史趋势。',
        selectionError: (batch, selected) =>
          wholeMonthSelectionError(batch, selected, overwriteAcknowledged),
        renderBeforeConfirm: (batch, selected) => {
          const hitConflicts = selectedRealConflicts(batch, selected);
          if (!hitConflicts.length) return null;
          return (
            <Alert
              type="error"
              showIcon
              icon={<ExclamationCircleOutlined />}
              style={{ marginBlock: 10 }}
              data-testid="historical-snapshot-overwrite-banner"
              title={`高危预警：本次导入命中 ${hitConflicts.length} 个已有真实快照月份，提交后将全量覆盖现网快照`}
              description={
                <Space orientation="vertical" size={8} style={{ width: '100%' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {hitConflicts.map((item) => (
                      <Tag key={item.month} color="error" style={{ marginInlineEnd: 0 }}>
                        {item.month}：现网 {item.existingRecordCount} 条 · 总金额{' '}
                        {formatWan(item.existingTotalAmount)} 万元
                      </Tag>
                    ))}
                  </div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    覆盖将在单事务内原子替换目标月份快照并刷新商机驾驶舱历史趋势，覆盖前后记录数与金额摘要写入系统审计日志。
                  </Typography.Text>
                  <Checkbox
                    checked={overwriteAcknowledged}
                    data-testid="historical-snapshot-overwrite-checkbox"
                    onChange={(e) => setOverwriteAcknowledged(e.target.checked)}
                  >
                    <strong>
                      我已知晓上述月份存在现网真实快照，确认以本次导入数据全量覆盖替换并记入审计日志
                    </strong>
                  </Checkbox>
                </Space>
              }
            />
          );
        },
        strongConfirmation: (batch, selected) => {
          const hitConflicts = selectedRealConflicts(batch, selected);
          if (!hitConflicts.length) return null;
          // TODO(DEV): 确认提交时向 confirmImport 透传 overwriteConfirmed=true 及 overwriteMonths[]
          return {
            title: '二次强确认：覆盖现网真实快照',
            danger: true,
            okText: '确认覆盖现网真实快照',
            testId: 'historical-snapshot-overwrite-modal',
            content: (
              <Space orientation="vertical" size={10} style={{ width: '100%' }}>
                <Alert
                  type="error"
                  showIcon
                  title="此操作将原子替换以下月份的现网真实快照，且同步刷新商机驾驶舱历史趋势："
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {hitConflicts.map((item) => (
                    <Tag key={item.month} color="error" style={{ marginInlineEnd: 0 }}>
                      待覆盖月份：{item.month}（现网 {item.existingRecordCount} 条 /{' '}
                      {formatWan(item.existingTotalAmount)} 万元）
                    </Tag>
                  ))}
                </div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  未选月份保持不变；覆盖前后月份、记录条数与总金额摘要将自动写入系统审计日志（system_audit_event）。
                </Typography.Text>
              </Space>
            ),
          };
        },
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
          '无需项目编号，每行计一个项目且不去重。支持已结束月份导入；若命中已有真实快照月份，须由系统管理员在预检页确认红色覆盖预警并通过二次强确认。四项产品金额必填，未使用填 0。',
        noDuplicateMessage: '已通过快照校验',
        previewHint:
          '按整月全量替换，须修正并选中该月全部记录。若命中真实快照月份须显式勾选覆盖确认项。',
      }}
    />
  );
}
