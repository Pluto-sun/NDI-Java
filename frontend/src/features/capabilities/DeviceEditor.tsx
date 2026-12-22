import { useFeedback } from '../../shared/ui/feedbackService';
import { FormSection, formColumns } from '../../shared/ui/FormSection';
import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Input as AntInput, Form, Button } from 'antd';
import { useState } from 'react';

import { CapabilityFormError } from './CapabilityFormError';

import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';

import { counts, Device, deviceFields, required } from './deviceModel';
export function DeviceEditor({
  inline = false,
  item,
  onClose,
  save,
}: {
  inline?: boolean;
  item: Device | null;
  onClose: () => void;
  save: (input: { month: string; fields: Record<string, string> }) => Promise<void>;
}) {
  const { success } = useFeedback();
  const [month, setMonth] = useState(item?.month ?? ''),
    [values, setValues] = useState(item?.fields ?? {}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const form = (
    <form
      id="device-editor"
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
          success('设备明细已保存');
        } catch (e) {
          setError(e instanceof Error ? e.message : '保存失败');
        } finally {
          setBusy(false);
        }
      }}
    >
      <CapabilityFormError message={error} />
      <FormSection
        title="设备信息"
        description="文本最多 500 字，物模型 TDL 最多 2000 字。数量范围 1–2147483647。"
      >
        <div className="overlay-fields">
          {formColumns(['统计月份', ...deviceFields], (k) => k === '物模型 TDL').map(
            ({ field: k, style }) =>
              k === '统计月份' ? (
                <Form.Item layout="vertical" label={k} required key={k} style={style}>
                  <MonthPicker value={month} onChange={setMonth} required aria-label="统计月份" />
                </Form.Item>
              ) : (
                <Form.Item
                  key={k}
                  layout="vertical"
                  required={required.has(k)}
                  label={k}
                  style={style}
                >
                  {k === '设备是否可直接连网' ? (
                    <Select
                      aria-label={k}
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
                      aria-label={k}
                      placeholder={`请输入${k}`}
                      rows={3}
                      maxLength={2000}
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    />
                  ) : (
                    <AntInput
                      aria-label={k}
                      placeholder={`请输入${k}`}
                      autoComplete="off"
                      required={required.has(k)}
                      inputMode={counts.has(k) ? 'numeric' : 'text'}
                      maxLength={500}
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    />
                  )}
                </Form.Item>
              ),
          )}
        </div>
      </FormSection>
      <OverlayActions values={[month, values]} busy={busy} onCancel={onClose}>
        <Button form="device-editor" htmlType="submit" type="primary" disabled={busy}>
          {busy ? '保存中…' : '保存明细'}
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
      title={item ? '修改设备明细' : '新增设备明细'}

      submitting={busy}
      onCancel={onClose}
    >
      {form}
    </FormModalShell>
  );
}
