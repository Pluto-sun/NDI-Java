import { Alert, Button, Checkbox, Col, Row, Space, Spin, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { projectsApi } from '../../shared/projects/api';
import type { ExportFieldOption } from '../../shared/projects/types';

/** 字段清单由服务端白名单提供，避免前后端分别维护列代码。 */
export function ProjectExportFieldPicker({
  selected,
  onChange,
  onReady,
}: {
  selected: string[] | null;
  onChange: (fields: string[] | null) => void;
  onReady: (ready: boolean) => void;
}) {
  const [options, setOptions] = useState<ExportFieldOption[] | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const initialSelection = useRef(selected);

  useEffect(() => {
    let active = true;
    onReady(false);
    setOptions(null);
    setError('');
    projectsApi
      .exportFields()
      .then((result) => {
        if (!active) return;
        setOptions(result);
        const next =
          initialSelection.current === null
            ? result.filter((field) => field.defaultSelected).map((field) => field.code)
            : initialSelection.current.filter((code) =>
                result.some((field) => field.code === code),
              );
        if (JSON.stringify(next) !== JSON.stringify(initialSelection.current)) onChange(next);
        onReady(true);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '导出字段加载失败');
      });
    return () => {
      active = false;
    };
  }, [revision, onChange, onReady]);

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title={error}
        action={
          <Button size="small" onClick={() => setRevision((value) => value + 1)}>
            重试加载导出字段
          </Button>
        }
      />
    );
  }

  if (!options) {
    return (
      <div style={{ padding: '24px 0', textAlign: 'center' }}>
        <Spin description="正在加载导出字段…" />
      </div>
    );
  }

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <Typography.Text type="secondary">
        默认使用既定摘要列；按勾选顺序导出，取消后重新勾选可调整顺序。修改字段后需要重新生成文件。
      </Typography.Text>
      <fieldset
        aria-label="导出字段选择"
        style={{
          border: '1px solid #EAECEF',
          borderRadius: 6,
          padding: '10px 12px',
          margin: 0,
        }}
      >
        <legend style={{ fontSize: 13, fontWeight: 500, paddingInline: 4 }}>选择导出字段</legend>
        <Row gutter={[8, 8]}>
          {options.map((field) => (
            <Col key={field.code} span={8}>
              <Checkbox
                checked={selected?.includes(field.code) ?? false}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...(selected ?? []), field.code]
                      : (selected ?? []).filter((code) => code !== field.code),
                  )
                }
              >
                {field.label}
              </Checkbox>
            </Col>
          ))}
        </Row>
      </fieldset>
      <Space orientation="horizontal" size={8} wrap>
        <Button
          size="small"
          type="link"
          style={{ paddingInline: 0 }}
          onClick={() =>
            onChange(options.filter((field) => field.defaultSelected).map((field) => field.code))
          }
        >
          恢复默认导出字段
        </Button>
        <Button
          size="small"
          type="link"
          style={{ paddingInline: 0 }}
          onClick={() => onChange(options.map((field) => field.code))}
        >
          全选导出字段
        </Button>
        <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={() => onChange([])}>
          清空导出字段
        </Button>
      </Space>
      {selected?.length === 0 && <Alert type="error" showIcon title="请至少选择一个导出字段。" />}
      {!!selected?.length && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          导出顺序：
          {selected
            .map((code) => options.find((field) => field.code === code)?.label ?? code)
            .join('、')}
        </Typography.Text>
      )}
    </Space>
  );
}
