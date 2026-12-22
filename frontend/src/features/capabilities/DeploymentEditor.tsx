import { useFeedback } from '../../shared/ui/feedbackService';
import { FormSection, formColumns } from '../../shared/ui/FormSection';
import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Input as AntInput, Form, Button, DatePicker, Select as LocationSelect } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { jsonBody } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';

import { Select } from '../../shared/ui/Select';

import { api, counters, Deployment, Input, optional, primary, Reference } from './deploymentModel';
export function DeploymentEditor({
  reference,
  item,
  inline = false,
  onClose,
  onSaved,
}: {
  reference: Reference;
  item: Deployment | null;
  inline?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { success } = useFeedback();
  const [input, setInput] = useState<Input>(item ?? { provinceId: '', cityId: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function fieldInput({ field, style }: { field: string; style: React.CSSProperties }) {
    const required = primary.includes(field);
    const value = input.fields[field] ?? '';
    const options = reference.options[field];
    const change = (value: string) =>
      setInput((current) => ({ ...current, fields: { ...current.fields, [field]: value } }));
    return (
      <Form.Item layout="vertical" key={field} label={field} required={required} style={style}>
        {field === '备注' ? (
          <AntInput.TextArea
            aria-label={field}
            placeholder={`请输入${field}`}
            rows={2}
            maxLength={2000}
            value={value}
            onChange={(event) => change(event.target.value)}
          />
        ) : options ? (
          <Select
            aria-label={field}
            required={required}
            value={value}
            onChange={(event) => change(event.target.value)}
          >
            <option value="">请选择</option>
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </Select>
        ) : field === '设备接入日期' ? (
          <DatePicker
            placeholder="请选择设备接入日期"
            aria-label={field}
            value={value ? dayjs(value) : null}
            onChange={(v) => change(v?.format('YYYY-MM-DD') ?? '')}
          />
        ) : (
          <AntInput
            aria-label={field}
            placeholder={`请输入${field}`}
            required={required}
            value={value}
            onChange={(event) => change(event.target.value)}

            inputMode={counters.includes(field) ? 'numeric' : undefined}
            pattern={counters.includes(field) ? '[0-9]+' : undefined}
            maxLength={300}
          />
        )}
      </Form.Item>
    );
  }
  const form = (
    <form
      id="deployment-editor"
      aria-busy={busy}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!input.provinceId || !input.cityId) {
          setError('请选择省份和地市');
          return;
        }
        setBusy(true);
        setError('');
        try {
          await api(item ? `/${item.id}` : '', {
            method: item ? 'PUT' : 'POST',
            ...jsonBody(item ? { version: item.version, deployment: input } : input),
          });
          onSaved();
          success('部署记录已保存');
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : '保存失败');
        } finally {
          setBusy(false);
        }
      }}
    >
      <FormSection title="部署信息">
        <div className="overlay-fields">
          {fieldInput({ field: '接口人', style: { gridColumn: 'span 2' } })}
          <LocationFields
            value={input}
            reference={reference}
            required
            onChange={(location) => setInput({ ...input, ...location })}
          />
          {formColumns(
            primary.filter((field) => field !== '省份' && field !== '地市' && field !== '接口人'),
          ).map(fieldInput)}
        </div>
      </FormSection>
      <FormSection title="设备接入和工具包">
        <div className="overlay-fields">
          {formColumns(optional, (field) => field === '备注').map(fieldInput)}
        </div>
      </FormSection>
      {error && <Feedback tone="error">{error}</Feedback>}
      <OverlayActions values={input} busy={busy} onCancel={onClose}>
        <Button form="deployment-editor" htmlType="submit" type="primary" disabled={busy}>
          {busy ? '保存中…' : '保存部署'}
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
      title="新增格物部署"
      onCancel={onClose}
      submitting={busy}
    >
      {form}
    </FormModalShell>
  );
}

function LocationFields({
  value,
  reference,
  onChange,
  required,
}: {
  value: Pick<Input, 'provinceId' | 'cityId'>;
  reference: Reference;
  onChange: (location: Pick<Input, 'provinceId' | 'cityId'>) => void;
  required?: boolean;
}) {
  const [active, setActive] = useState<'province' | 'city'>();
  const province = useRef<HTMLDivElement>(null);
  const city = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const anchor = active === 'province' ? province.current : city.current;
    if (!active || !anchor) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setActive(undefined);
    });
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [active]);
  const options = (items: { id: string; name: string }[]) =>
    items.map((item) => ({ value: item.id, label: item.name }));
  return (
    <>
      <div ref={province}>
        <Form.Item layout="vertical" label="省份" required={required}>
          <LocationSelect
            style={{ width: '100%' }}
            aria-label="省份"
            showSearch={{ optionFilterProp: 'label' }}
            value={value.provinceId || undefined}
            placeholder="请选择省份"
            options={options(reference.provinces)}
            open={active === 'province'}
            onOpenChange={(open) => setActive(open ? 'province' : undefined)}
            onChange={(provinceId) => onChange({ provinceId, cityId: '' })}
          />
        </Form.Item>
      </div>
      <div ref={city}>
        <Form.Item layout="vertical" label="地市" required={required}>
          <LocationSelect
            style={{ width: '100%' }}
            aria-label="地市"
            showSearch={{ optionFilterProp: 'label' }}
            disabled={required && !value.provinceId}
            value={value.cityId || undefined}
            placeholder="请选择地市"
            options={options(
              reference.cities.filter(
                (item) => !value.provinceId || item.provinceId === value.provinceId,
              ),
            )}
            open={active === 'city'}
            onOpenChange={(open) => setActive(open ? 'city' : undefined)}
            onChange={(cityId) => onChange({ provinceId: value.provinceId, cityId })}
          />
        </Form.Item>
      </div>
    </>
  );
}
