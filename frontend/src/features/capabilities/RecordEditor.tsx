import { useFeedback } from '../../shared/ui/feedbackService';
import { FormSection, formColumns } from '../../shared/ui/FormSection';
import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Input as AntInput, Form, Button, DatePicker } from 'antd';
import dayjs from 'dayjs';
import { useState, type FormEvent } from 'react';
import { jsonBody, requestAt } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';

import { Select } from '../../shared/ui/Select';

import { Entry, errorText, Kind, Reference, root } from './intelligenceModel';
export const recordNames: Record<Kind, string> = {
  wangwu: '万悟部署',
  'agents-live': '已上线智能体',
  'agents-development': '开发中智能体',
};
export function RecordEditor({
  kind,
  reference,
  entry,
  inline = false,
  onClose,
  onSaved,
}: {
  kind: Kind;
  reference: Reference;
  entry?: Entry;
  inline?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { success } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]),
    );
    const missing = reference.required.find((field) => !fields[field]?.trim());
    if (missing) {
      setError('请填写' + missing);
      return;
    }
    const input = { provinceId: fields['省分'], fields };
    setBusy(true);
    setError('');
    try {
      await requestAt(root(kind), entry ? '/' + entry.id : '', {
        method: entry ? 'PUT' : 'POST',
        ...jsonBody(entry ? { version: entry.version, entry: input } : input),
      });
      onSaved();
      success('记录已保存');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  const form = (
    <form id="record-editor" onSubmit={save} aria-busy={busy}>
      <FormSection title={recordNames[kind] + '信息'}>
        <div className="overlay-fields">
          {formColumns(
            reference.fields,
            (field) =>
              !reference.options[field] && (field.includes('简述') || field.includes('组件')),
          ).map(({ field, style }) => {
            const required = reference.required.includes(field);
            const value = entry?.fields[field] ?? '';
            return (
              <Form.Item
                key={field}
                layout="vertical"
                label={field}
                required={required || field === '省分'}
                style={style}
              >
                {field === '省分' ? (
                  <Select
                    aria-label={field}
                    name={field}
                    required
                    defaultValue={entry?.provinceId ?? ''}
                  >
                    <option value="">请选择</option>
                    {reference.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                ) : reference.options[field] ? (
                  <Select aria-label={field} name={field} required={required} defaultValue={value}>
                    <option value="">请选择</option>
                    {reference.options[field].map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </Select>
                ) : field.includes('简述') || field.includes('组件') ? (
                  <AntInput.TextArea
                    aria-label={field}
                    placeholder={`请输入${field}`}
                    name={field}
                    rows={3}
                    required={required}
                    defaultValue={value}
                    maxLength={4000}
                  />
                ) : reference.months.includes(field) || field === '版本更新日期' ? (
                  <DatePicker
                    placeholder={`请选择${field}`}
                    style={{ width: '100%' }}
                    aria-label={field}
                    name={field}
                    picker={field === '版本更新日期' ? 'date' : 'month'}
                    format={field === '版本更新日期' ? 'YYYY-MM-DD' : 'YYYY-MM'}
                    defaultValue={value ? dayjs(value.replaceAll('.', '-')) : null}
                  />
                ) : (
                  <AntInput
                    aria-label={field}
                    placeholder={`请输入${field}`}
                    name={field}
                    required={required}
                    defaultValue={value}
                    maxLength={4000}
                    type={field === '开发进度' ? 'number' : 'text'}
                    min={field === '开发进度' ? 0 : undefined}
                    max={field === '开发进度' ? 100 : undefined}
                    step={field === '开发进度' ? '0.0001' : undefined}
                  />
                )}
              </Form.Item>
            );
          })}
        </div>
      </FormSection>
      {error && <Feedback tone="error">{error}</Feedback>}
      <OverlayActions formId="record-editor" busy={busy} onCancel={onClose}>
        <Button form="record-editor" htmlType="submit" type="primary" disabled={busy}>
          {kind === 'wangwu' ? '保存部署' : '保存智能体'}
        </Button>
      </OverlayActions>
    </form>
  );
  return inline ? (
    form
  ) : (
    <FormModalShell
      open
      footer={null}
      width={960}
      title={'新增' + recordNames[kind]}
      submitting={busy}
      onCancel={onClose}
    >
      {form}
    </FormModalShell>
  );
}
