import { Alert, Form, Select } from 'antd';
import { useEffect, useState } from 'react';
import { revenueApi } from '../api';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '审核人加载失败，请稍后重试';

export function CreationApproverField({
  value,
  onChange,
  optional = false,
}: {
  value: string;
  onChange: (id: string) => void;
  optional?: boolean;
}) {
  const [options, setOptions] = useState<{ id: string; displayName: string }[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    revenueApi
      .creationApprovers()
      .then((items) => {
        if (active) setOptions(items);
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="ndi-antd-scope" style={{ marginTop: 12 }}>
      <Form.Item
        label={optional ? '指定审核人（所选行包含认定金额时必选）' : '指定审核人'}
        required={!optional}
        style={{ marginBottom: error ? 8 : 0, maxWidth: 360 }}
      >
        <Select
          showSearch
          allowClear={optional}
          optionFilterProp="label"
          placeholder="请选择审核人"
          aria-label="指定审核人"
          value={value || undefined}
          options={options.map((item) => ({ value: item.id, label: item.displayName }))}
          onChange={(next) => onChange(next ?? '')}
        />
      </Form.Item>
      {error && <Alert type="error" showIcon title={error} />}
    </div>
  );
}
