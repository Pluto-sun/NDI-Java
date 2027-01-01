import { FormModalShell } from '../ui/OverlayShell';
import { Form, Input } from 'antd';
import type { ReactNode } from 'react';
import { Feedback } from '../ui/Feedback';

/** 业务只传动作与提交方法；焦点约束、错误展示和重复提交保护统一处理。 */
export function ApprovalDecisionDialog({
  testIdPrefix,
  title,
  heading,
  description,
  busy,
  error,
  onClose,
  onConfirm,
  opinion,
  cancelLabel = '取消',
  confirmLabel = '确认',
}: {
  testIdPrefix?: string;
  title: string;
  heading?: string;
  description: ReactNode;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  opinion?: { value: string; onChange: (value: string) => void; required: boolean };
  cancelLabel?: string;
  confirmLabel?: string;
}) {
  const [form] = Form.useForm();
  return (
    <FormModalShell
      testIdPrefix={testIdPrefix}
      values={opinion?.value}
      open
      title={title}
      submitting={busy}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={confirmLabel}
      cancelText={cancelLabel}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={() => {
          if (!busy) void onConfirm();
        }}
      >
        {heading && <h2 tabIndex={-1}>{heading}</h2>}
        <p>{description}</p>
        {error && <Feedback tone="error">{error}</Feedback>}
        {opinion && (
          <Form.Item
            name="opinion"
            initialValue={opinion.value}
            rules={[{ required: opinion.required, whitespace: true, message: '请填写审核意见' }]}
          >
            <ApprovalOpinionField
              {...opinion}
              label={opinion.required ? '审核意见（必填）' : '审核意见（选填）'}
            />
          </Form.Item>
        )}
      </Form>
    </FormModalShell>
  );
}
export function ApprovalOpinionField({
  value,
  onChange,
  required = false,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  label: string;
}) {
  return (
    <label>
      {label}
      <Input.TextArea
        rows={3}
        value={value}
        required={required}
        maxLength={2000}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
