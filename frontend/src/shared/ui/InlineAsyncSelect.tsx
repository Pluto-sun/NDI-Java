import { App, Select } from 'antd';
import { useState } from 'react';
import { createInlineChange } from './inlineChange';

type Props<T extends string> = {
  value: T | null;
  options: { label: string; value: T }[];
  onSave: (value: T | null) => Promise<void>;
  placeholder?: string;
  disabled?: boolean;
  'aria-label': string;
  'data-testid': string;
};
export function InlineAsyncSelect<T extends string>({
  value,
  options,
  onSave,
  placeholder = '请选择',
  disabled,
  ...labels
}: Props<T>) {
  const { message } = App.useApp();
  const [draft, setDraft] = useState<T | null>();
  const [change] = useState(() =>
    createInlineChange<T>(setDraft, (text) => void message.error(text)),
  );
  const pending = draft !== undefined;
  return (
    <Select<T | null>
      {...labels}
      style={{ width: 118 }}
      allowClear
      placeholder={placeholder}
      value={pending ? draft : value}
      options={options}
      loading={pending}
      disabled={disabled || pending}
      onChange={(next) => void change(next ?? null, onSave)}
    />
  );
}
