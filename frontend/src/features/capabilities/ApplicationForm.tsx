import { Input as AntInput, Button } from 'antd';
import { useState } from 'react';
import { actionBar } from './actionBar';
import { CapabilityFormError } from './CapabilityFormError';

import { Select } from '../../shared/ui/Select';

import { appFields, checkAmount, Entry, Reference } from './reviewModel';
export function ApplicationForm({
  entry,
  reference,
  save,
  onCancel,
}: {
  entry?: Entry;
  reference: Reference;
  save: (input: { provinceId: string | null; fields: Record<string, string> }) => Promise<void>;
  onCancel: () => void;
}) {
  const [province, setProvince] = useState(entry?.provinceId ?? ''),
    [fields, setFields] = useState(entry?.fields ?? {}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          if (fields['申请认定金额（万元）']?.trim())
            checkAmount(fields['申请认定金额（万元）'].trim(), '申请认定金额');
          await save({ provinceId: province || null, fields });
        } catch (e) {
          setError(e instanceof Error ? e.message : '保存失败');
        } finally {
          setBusy(false);
        }
      }}
    >
      <CapabilityFormError message={error} />
      <p className="subtle">
        可先保存不完整草稿。提交时申请字段均必填；项目名称须由填报人核对与合同完全一致。
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 16 }}>
        <label className="facts-form-item">
          <span className="facts-form-label">省分</span>
          <span className="facts-form-control">
            <Select value={province} onChange={(e) => setProvince(e.target.value)}>
              <option value="">暂不填写</option>
              {reference.provinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </span>
        </label>
        {appFields.map((k) => (
          <label
            key={k}
            className={
              k === '项目名称' || k === '智能体功能简述'
                ? 'facts-form-item facts-span-full'
                : 'facts-form-item'
            }
          >
            <span className="facts-form-label">{k}</span>
            <span className="facts-form-control">
              {reference.options[k] ? (
                <Select
                  value={fields[k] ?? ''}
                  onChange={(e) => setFields({ ...fields, [k]: e.target.value })}
                >
                  <option value="">请选择</option>
                  {reference.options[k].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Select>
              ) : (
                <AntInput
                  autoComplete="off"
                  maxLength={k === '合同编号' ? 255 : 500}
                  inputMode={k.includes('金额') ? 'decimal' : 'text'}
                  value={fields[k] ?? ''}
                  onChange={(e) => setFields({ ...fields, [k]: e.target.value })}
                />
              )}
            </span>
          </label>
        ))}
      </div>
      <div style={actionBar}>
        <Button htmlType="button" disabled={busy} onClick={onCancel}>
          取消
        </Button>
        <Button htmlType="submit" type="primary" disabled={busy}>
          {busy ? '保存中…' : '保存草稿'}
        </Button>
      </div>
    </form>
  );
}
