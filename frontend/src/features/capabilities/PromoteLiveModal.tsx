import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { Modal } from '../../shared/ui/Modal';
import { Select } from '../../shared/ui/Select';
import { useBlockingOperation } from '../../shared/ui/useBlockingOperation';
import { liveReference, promoteLive, type PromotionEntry } from './promotionApi';

export function PromotionFeedback({ id }: { id: string }) {
  return (
    <Feedback tone="success">
      转为已上线成功。<Link to={'/capability/agents-live/' + id}>查看已上线记录</Link>
    </Feedback>
  );
}
export function PromoteLiveButton({
  entry,
  onClick,
}: {
  entry: PromotionEntry;
  onClick: () => void;
}) {
  const { hasPermission } = usePermissions();
  if (
    !entry.promotionAllowed ||
    !hasPermission('capability.agents_development:edit') ||
    !hasPermission('capability.agents_live:create')
  )
    return null;
  const completed = entry.fields['状态'] === '已完成';
  return (
    <button
      type="button"
      className="secondary-button compact-button"
      disabled={!completed}
      title={completed ? undefined : '仅已完成状态的开发中智能体可转为已上线'}
      onClick={onClick}
    >
      转为已上线
    </button>
  );
}
export function PromoteLiveModal({
  entry,
  onClose,
  onSaved,
}: {
  entry: PromotionEntry;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const result = useLiveQuery(liveReference, '已上线字典加载失败');
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...entry.fields,
    省分: entry.provinceId,
    上线月份: new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date()),
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const blocking = useBlockingOperation();
  const ref = result.data;
  function invalid(field: string) {
    const value = (values[field] ?? '').trim();
    if (ref?.required.includes(field) && !value) return '请填写' + field;
    if (field === '省分' && ref && !ref.provinces.some((province) => province.id === value))
      return '请选择可用省分';
    if (value && ref?.months.includes(field) && !/^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(value))
      return '请填写有效月份（YYYY-MM）';
    if (value && ref?.options[field] && !ref.options[field].includes(value))
      return '请选择有效选项';
    if (value.length > 4000) return '超过字数限制';
    return '';
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ref || ref.fields.some((field) => invalid(field))) return;
    setBusy(true);
    setError('');
    try {
      await blocking.run('正在转为已上线…', async (signal) => {
        const fields = Object.fromEntries(
          ref.fields
            .filter((field) => field !== '省分')
            .map((field) => [field, (values[field] ?? '').trim()]),
        );
        const target = await promoteLive(entry, values['省分'], fields, signal);
        onSaved(target.id);
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '转化失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="转为已上线" busy={busy} onClose={onClose}>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {!ref && !result.error && <Loading />}
      {ref && (
        <form onSubmit={submit} noValidate aria-busy={busy}>
          <fieldset className="gewu-editor-group" disabled={busy}>
            <legend>补全已上线智能体信息</legend>
            <div className="form-grid">
              {ref.fields.map((field) => {
                const message = invalid(field);
                const common = {
                  name: field,
                  value: values[field] ?? '',
                  required: ref.required.includes(field),
                  'aria-invalid': !!message,
                  'aria-label': field + (ref.required.includes(field) ? ' *' : ''),
                  onChange: (
                    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
                  ) => setValues({ ...values, [field]: event.target.value }),
                };
                return (
                  <label key={field}>
                    {field}
                    {ref.required.includes(field) ? ' *' : ''}
                    {field === '省分' ? (
                      <Select {...common}>
                        <option value="">请选择</option>
                        {ref.provinces.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    ) : ref.options[field] ? (
                      <Select {...common}>
                        <option value="">请选择</option>
                        {ref.options[field].map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </Select>
                    ) : field.includes('简述') || field.includes('组件') ? (
                      <textarea {...common} maxLength={4000} />
                    ) : (
                      <input
                        {...common}
                        type={ref.months.includes(field) ? 'month' : 'text'}
                        maxLength={4000}
                      />
                    )}
                    {message && <span className="feedback-error">{message}</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>
          {error && <Feedback tone="error">{error}</Feedback>}
          <div className="dialog-actions">
            <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>
              取消
            </button>
            <button
              className="primary-button"
              disabled={busy || ref.fields.some((field) => invalid(field))}
            >
              确认转为已上线
            </button>
          </div>
        </form>
      )}
      {blocking.overlay}
    </Modal>
  );
}
