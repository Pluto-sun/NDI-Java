import { cleanRevenueNumbers, revenueNumberError } from './sourceOptions';
import { precisionError } from '../../shared/revenue/format';
import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Alert, Button, Form, Select, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useRef, useState } from 'react';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { RevenueFieldsForm } from './RevenueFieldsForm';
import { revenueApi, type Entry, type Reference } from './api';

import type { SourcePermissions } from './api';
export type { SourcePermissions } from './api';
export function RevenueSourceForm({
  entry,
  reference,
  permissions,
  inline = false,
  onSaved,
  onClose,
}: {
  entry: Entry;
  reference: Reference;
  permissions: SourcePermissions;
  inline?: boolean;
  onSaved: (saved: Entry) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      Object.entries(entry.source).map(([field, value]) => [
        field,
        ['月账期', '费用账期'].includes(field) && /^\d{6}$/.test(value)
          ? `${value.slice(0, 4)}-${value.slice(4)}`
          : value,
      ]),
    ),
  );
  const [approver, setApprover] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  async function submit() {
    if (revenueNumberError(values)) return;
    if (permissions.approvalRequired && !approver) {
      setError('请选择审核人');
      return;
    }
    const invalid = precisionError(values);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await revenueApi.updateSource(
        entry,
        cleanRevenueNumbers(values),
        approver || undefined,
      );
      refreshNotificationCounts();
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请修正后重试');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const formContent = (
    <Form
      id="revenue-source-form"
      layout="vertical"
      aria-label="修改来源信息"
      aria-busy={busy}
      onFinish={() => void submit()}
      className="ndi-antd-scope"
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
        {permissions.approvalRequired
          ? '此条目已认定，修改需提交指定审核，审核通过前保留原来源信息。'
          : '本次修改保存后直接生效。'}
        认定金额、通报项目名称、项目状态和对应省分（集成）使用原认定流程维护。
      </Typography.Paragraph>
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      <RevenueFieldsForm
        reviewer={
          permissions.approvalRequired && (
            <Form.Item label="审核人" required>
              <Select
                aria-label="审核人"
                showSearch
                optionFilterProp="label"
                placeholder="请选择审核人"
                value={approver || undefined}
                options={permissions.approvers.map((user) => ({
                  value: user.id,
                  label: user.displayName,
                }))}
                onChange={(next) => setApprover(next ?? '')}
              />
            </Form.Item>
          )
        }
        allowNetwork
        reference={reference}
        values={values}
        onChange={(field, value) => setValues((previous) => ({ ...previous, [field]: value }))}
      />
      <OverlayActions values={[values, approver]} busy={busy} onCancel={onClose}>
        <Button
          type="primary"
          form="revenue-source-form"
          data-testid="revenue-source-submit"
          htmlType="submit"
          loading={busy}
          disabled={busy || (permissions.approvalRequired && !permissions.approvers.length)}
        >
          {busy ? '保存中…' : permissions.approvalRequired ? '提交来源修改申请' : '保存来源信息'}
        </Button>
      </OverlayActions>
    </Form>
  );

  return inline ? (
    formContent
  ) : (
    <FormModalShell
      open
      title="修改来源信息"
      width={920}
      footer={null}
      submitting={busy}
      onCancel={onClose}
    >
      {formContent}
    </FormModalShell>
  );
}

interface SourceDiffRow {
  field: string;
  before: string;
  after: string;
}

const DIFF_COLUMNS: ColumnsType<SourceDiffRow> = [
  { title: '字段', dataIndex: 'field', key: 'field', width: 180 },
  { title: '修改前', dataIndex: 'before', key: 'before' },
  { title: '申请修改后', dataIndex: 'after', key: 'after' },
];

export function SourceChange({
  before,
  after,
}: {
  before: Record<string, string>;
  after: Record<string, string>;
}) {
  const rows: SourceDiffRow[] = Object.keys(after)
    .filter((field) => before[field] !== after[field])
    .map((field) => ({
      field,
      before: before[field] || '-',
      after: after[field] || '-',
    }));

  return (
    <Table<SourceDiffRow>
      size="small"
      rowKey="field"
      pagination={false}
      scroll={{ x: 'max-content' }}
      columns={DIFF_COLUMNS}
      dataSource={rows}
      aria-label="来源字段修改对照"
    />
  );
}
