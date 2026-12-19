import { Input as AntInput, Button } from 'antd';
import { useState } from 'react';
import { AppModal } from '../../shared/ui/AppModal';
import { actionBar } from './actionBar';
import { CapabilityFormError } from './CapabilityFormError';

import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';

import { counts, Device, deviceFields, required } from './deviceModel';
export function DeviceEditor({
  item,
  onClose,
  save,
}: {
  item: Device | null;
  onClose: () => void;
  save: (input: { month: string; fields: Record<string, string> }) => Promise<void>;
}) {
  const [month, setMonth] = useState(item?.month ?? ''),
    [values, setValues] = useState(item?.fields ?? {}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <AppModal
      open
      footer={null}
      width={960}
      title={item ? '修改设备明细' : '新增设备明细'}

      submitting={busy}
      onCancel={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            if (!month) throw new Error('统计月份必填');
            for (const k of required) if (!values[k]?.trim()) throw new Error(k + '必填');
            for (const k of counts)
              if (
                !/^[0-9]+$/.test(values[k] ?? '') ||
                BigInt(values[k]) <= 0n ||
                BigInt(values[k]) > 2147483647n
              )
                throw new Error(k + '须为 1–2147483647 的正整数');
            await save({ month, fields: values });
          } catch (e) {
            setError(e instanceof Error ? e.message : '保存失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <CapabilityFormError message={error} />
        <p className="subtle">文本最多 500 字，物模型 TDL 最多 2000 字。数量范围 1–2147483647。</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 16 }}>
          <div className="facts-form-item">
            <span className="facts-form-label">统计月份 *</span>
            <div className="facts-form-control">
              <MonthPicker value={month} onChange={setMonth} required aria-label="统计月份" />
            </div>
          </div>
          {deviceFields.map((k) => {
            const full = k === '物模型 TDL' || k === '主要工艺';
            return (
              <label
                key={k}
                className={full ? 'facts-form-item facts-span-full' : 'facts-form-item'}
              >
                <span className="facts-form-label">
                  {k}
                  {required.has(k) ? ' *' : '（选填）'}
                </span>
                <span className="facts-form-control">
                  {k === '设备是否可直接连网' ? (
                    <Select
                      required
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    >
                      <option value="">请选择</option>
                      <option>是</option>
                      <option>否</option>
                    </Select>
                  ) : k === '物模型 TDL' ? (
                    <AntInput.TextArea
                      rows={3}
                      maxLength={2000}
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    />
                  ) : (
                    <AntInput
                      autoComplete="off"
                      required={required.has(k)}
                      inputMode={counts.has(k) ? 'numeric' : 'text'}
                      maxLength={500}
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    />
                  )}
                </span>
              </label>
            );
          })}
        </div>
        <div style={actionBar}>
          <Button htmlType="button" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button htmlType="submit" type="primary" disabled={busy}>
            {busy ? '保存中…' : '保存明细'}
          </Button>
        </div>
      </form>
    </AppModal>
  );
}
