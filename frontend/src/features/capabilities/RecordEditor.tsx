import { Input as AntInput, Button, DatePicker } from 'antd';
import dayjs from 'dayjs';
import { useState, type FormEvent } from 'react';
import { jsonBody, requestAt } from '../../shared/api/http';
import { AppModal } from '../../shared/ui/AppModal';
import { Feedback } from '../../shared/ui/Feedback';
import { actionBar } from './actionBar';

import { Select } from '../../shared/ui/Select';

import { Entry, errorText, Kind, Reference, root } from './intelligenceModel';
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
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  const form = (
    <form onSubmit={save} aria-busy={busy}>
      <section className="facts-form-section">
        <h3>{kind === 'wangwu' ? '部署信息' : '智能体信息'}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 16 }}>
          {reference.fields.map((field) => {
            const required = reference.required.includes(field);
            const value = entry?.fields[field] ?? '';
            const full = ['智能体功能简述', '智能体包含组件情况', '部署地点'].includes(field);
            return (
              <label
                key={field}
                className={full ? 'facts-form-item facts-span-full' : 'facts-form-item'}
              >
                <span className="facts-form-label">
                  {field}
                  {required ? ' *' : ''}
                </span>
                <span className="facts-form-control">
                  {field === '省分' ? (
                    <Select name={field} required defaultValue={entry?.provinceId ?? ''}>
                      <option value="">请选择</option>
                      {reference.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  ) : reference.options[field] ? (
                    <Select name={field} required={required} defaultValue={value}>
                      <option value="">请选择</option>
                      {reference.options[field].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </Select>
                  ) : field.includes('简述') || field.includes('组件') ? (
                    <AntInput.TextArea
                      name={field}
                      rows={3}
                      required={required}
                      defaultValue={value}
                      maxLength={4000}
                    />
                  ) : reference.months.includes(field) || field === '版本更新日期' ? (
                    <DatePicker
                      style={{ width: '100%' }}
                      aria-label={field}
                      name={field}
                      picker={field === '版本更新日期' ? 'date' : 'month'}
                      format={field === '版本更新日期' ? 'YYYY-MM-DD' : 'YYYY-MM'}
                      defaultValue={value ? dayjs(value.replaceAll('.', '-')) : null}
                    />
                  ) : (
                    <AntInput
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
                </span>
              </label>
            );
          })}
        </div>
      </section>
      {error && <Feedback tone="error">{error}</Feedback>}
      <div style={actionBar}>
        <Button htmlType="button" onClick={onClose} disabled={busy}>
          取消
        </Button>
        <Button htmlType="submit" type="primary" disabled={busy}>
          保存记录
        </Button>
      </div>
    </form>
  );
  return inline ? (
    form
  ) : (
    <AppModal open footer={null} width={960} title="新增记录" submitting={busy} onCancel={onClose}>
      {form}
    </AppModal>
  );
}
