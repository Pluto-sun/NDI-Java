import { useRef, useState } from 'react';
import { RevenueFieldsForm } from './RevenueFieldsForm';
import { revenueApi, type Entry, type Reference } from './api';
import { Modal } from '../../shared/ui/Modal';
import { Select } from '../../shared/ui/Select';
import { Feedback } from '../../shared/ui/Feedback';
import { refreshNotificationCounts } from '../approvals/notificationEvents';

export interface SourcePermissions {
  canEdit: boolean;
  approvalRequired: boolean;
  approvers: { id: string; displayName: string }[];
}
export function RevenueSourceForm({
  entry,
  reference,
  permissions,
  onSaved,
  onClose,
}: {
  entry: Entry;
  reference: Reference;
  permissions: SourcePermissions;
  onSaved: (saved: Entry) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      Object.entries(entry.source).map(([field, value]) => [
        field,
        ['月账期', '费用账期'].includes(field) && /^\d{6}$/.test(value)
          ? value.slice(0, 4) + '-' + value.slice(4)
          : value,
      ]),
    ),
  );
  const [approver, setApprover] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const inFlight = useRef(false);
  return (
    <Modal title="修改来源信息" busy={busy} onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (inFlight.current) return;
          inFlight.current = true;
          setBusy(true);
          setError('');
          try {
            const saved = await revenueApi.updateSource(entry, values, approver || undefined);
            refreshNotificationCounts();
            onSaved(saved);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : '保存失败，请修正后重试');
          } finally {
            inFlight.current = false;
            setBusy(false);
          }
        }}
      >
        <p className="subtle">
          {permissions.approvalRequired
            ? '此条目已认定，修改需提交指定集团审核，审核通过前保留原来源信息。'
            : '本次修改保存后直接生效。'}
          认定金额、通报项目名称、项目状态和对应省分（集成）使用原认定流程维护。
        </p>
        {error && <Feedback tone="error">{error}</Feedback>}
        <RevenueFieldsForm
          allowNetwork
          reference={reference}
          values={values}
          onChange={(field, value) => setValues((previous) => ({ ...previous, [field]: value }))}
        />
        {permissions.approvalRequired && (
          <label>
            集团审核人 *
            <Select required value={approver} onChange={(event) => setApprover(event.target.value)}>
              <option value="">请选择集团审核人</option>
              {permissions.approvers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.displayName}
                </option>
              ))}
            </Select>
          </label>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>
            取消
          </button>
          <button
            className="primary-button"
            disabled={busy || (permissions.approvalRequired && !permissions.approvers.length)}
          >
            {busy ? '保存中…' : permissions.approvalRequired ? '提交来源修改申请' : '保存来源信息'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function SourceChange({
  before,
  after,
}: {
  before: Record<string, string>;
  after: Record<string, string>;
}) {
  const changed = Object.keys(after).filter((field) => before[field] !== after[field]);
  return (
    <div className="table-scroll">
      <table className="source-change-table">
        <caption>来源字段修改对照</caption>
        <thead>
          <tr>
            <th>字段</th>
            <th>修改前</th>
            <th>申请修改后</th>
          </tr>
        </thead>
        <tbody>
          {changed.map((field) => (
            <tr key={field}>
              <th scope="row">{field}</th>
              <td>{before[field] || '—'}</td>
              <td>{after[field] || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
