import { FormSection, formColumns } from '../../shared/ui/FormSection';
import { OverlayActions } from '../../shared/ui/OverlayShell';
import { Input as AntInput, Form, Button } from 'antd';
import { useState } from 'react';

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
      id="application-form"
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
      <FormSection
        title="评审申请信息"
        description="可先保存不完整草稿。提交时申请字段均必填，项目名称须与合同完全一致。"
      >
        <div className="overlay-fields">
          {formColumns(['省分', ...appFields]).map(({ field: k, style }) => (
            <Form.Item key={k} label={k} layout="vertical" style={style}>
              {k === '省分' ? (
                <Select
                  aria-label={k}
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                >
                  <option value="">暂不填写</option>
                  {reference.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              ) : reference.options[k] ? (
                <Select
                  aria-label={k}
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
                  aria-label={k}
                  placeholder={`请输入${k}`}
                  autoComplete="off"
                  maxLength={k === '合同编号' ? 255 : 500}
                  inputMode={k.includes('金额') ? 'decimal' : 'text'}
                  value={fields[k] ?? ''}
                  onChange={(e) => setFields({ ...fields, [k]: e.target.value })}
                />
              )}
            </Form.Item>
          ))}
        </div>
      </FormSection>
      <OverlayActions values={[province, fields]} busy={busy} onCancel={onCancel}>
        <Button form="application-form" htmlType="submit" type="primary" disabled={busy}>
          {busy ? '保存中…' : '保存草稿'}
        </Button>
      </OverlayActions>
    </form>
  );
}
