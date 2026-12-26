import { shellPrefix } from './shellTestIds';
import { DownOutlined, UpOutlined } from '@ant-design/icons';
import { ActionButton } from './ActionButton';
import { Col, DatePicker, Form, Input, Row, Select, Space } from 'antd';
import type { FormInstance, RefSelectProps, SelectProps } from 'antd';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';

export interface FilterSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface FilterFieldItem {
  name: string;
  label: ReactNode;
  type: 'input' | 'select' | 'date' | 'dateRange' | 'month' | 'custom';
  placeholder?: string | [string, string];
  options?: FilterSelectOption[];
  multiple?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
  render?: () => ReactNode;
  colSpan?: number;
  'data-testid'?: string;
}

export interface FilterFormProps<
  TValues extends Record<string, unknown> = Record<string, unknown>,
> {
  testIdPrefix?: string;
  items: FilterFieldItem[];
  form?: FormInstance<TValues>;
  initialValues?: Partial<TValues>;
  onSearch: (values: TValues) => void;
  onReset?: () => void;
  onValuesChange?: (changed: Partial<TValues>, values: TValues) => void;
  loading?: boolean;
  defaultVisibleCount?: number;
  searchText?: string;
  resetText?: string;
  extraActions?: ReactNode;
  className?: string;
  'data-testid'?: string;
  'aria-label'?: string;
}

function FilterSelect({
  ref,
  onOpenChange,
  ...props
}: SelectProps<string | string[]> & { ref?: Ref<RefSelectProps> }) {
  const select = useRef<RefSelectProps>(null);
  useImperativeHandle(ref, () => select.current!);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const trigger = select.current?.nativeElement;
    if (!open || !trigger) return;

    // 观察外框而非搜索输入框，嵌套滚动时只剩边缘可见也应保持展开。
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.intersectionRatio === 0) {
          setOpen(false);
          onOpenChange?.(false);
        }
      },
      { threshold: 1e-8 },
    );
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [open, onOpenChange]);

  return (
    <Select
      {...props}
      ref={select}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        onOpenChange?.(next);
      }}
    />
  );
}

function renderControl(item: FilterFieldItem, prefix: string): ReactNode {
  const allowClear = item.allowClear ?? true;
  const testId = item['data-testid'] ?? prefix + '-field-' + shellPrefix(item.name, 'control');

  switch (item.type) {
    case 'input':
      return (
        <Input
          allowClear={allowClear}
          disabled={item.disabled}
          placeholder={typeof item.placeholder === 'string' ? item.placeholder : '请输入'}
          data-testid={testId}
          style={{ width: '100%' }}
        />
      );
    case 'select':
      return (
        <FilterSelect
          allowClear={allowClear}
          showSearch
          optionFilterProp="label"
          aria-label={typeof item.label === 'string' ? item.label : undefined}
          mode={item.multiple ? 'multiple' : undefined}
          maxTagCount={item.multiple ? 'responsive' : undefined}
          disabled={item.disabled}
          options={item.options ?? []}
          placeholder={typeof item.placeholder === 'string' ? item.placeholder : '请选择'}
          data-testid={testId}
          style={{ width: '100%' }}
        />
      );
    case 'date':
      return (
        <DatePicker
          allowClear={allowClear}
          disabled={item.disabled}
          placeholder={typeof item.placeholder === 'string' ? item.placeholder : '选择日期'}
          data-testid={testId}
          style={{ width: '100%' }}
        />
      );
    case 'month':
      return (
        <DatePicker
          picker="month"
          format="YYYY-MM"
          allowClear={allowClear}
          disabled={item.disabled}
          placeholder={typeof item.placeholder === 'string' ? item.placeholder : '选择月份'}
          data-testid={testId}
          style={{ width: '100%' }}
        />
      );
    case 'dateRange':
      return (
        <DatePicker.RangePicker
          allowClear={allowClear}
          disabled={item.disabled}
          placeholder={
            Array.isArray(item.placeholder) ? item.placeholder : ['开始日期', '结束日期']
          }
          data-testid={testId}
          style={{ width: '100%' }}
        />
      );
    case 'custom':
      return item.render ? item.render() : null;
  }
}

export function FilterForm<TValues extends Record<string, unknown> = Record<string, unknown>>({
  testIdPrefix,
  items,
  form: externalForm,
  initialValues,
  onSearch,
  onReset,
  onValuesChange,
  loading = false,
  defaultVisibleCount = 3,
  searchText = '查询',
  resetText = '重置',
  extraActions,
  className,
  'data-testid': testId,
  'aria-label': ariaLabel,
}: FilterFormProps<TValues>) {
  const prefix = shellPrefix(testIdPrefix, 'filter');
  const [internalForm] = Form.useForm<TValues>();
  const form = externalForm ?? internalForm;
  const [expanded, setExpanded] = useState(false);

  const clampedDefault = Math.max(1, Math.min(4, defaultVisibleCount));
  const collapsible = items.length > clampedDefault;
  const visibleItems = expanded || !collapsible ? items : items.slice(0, clampedDefault);

  const handleReset = () => {
    form.resetFields();
    onReset?.();
  };

  return (
    <Form<TValues>
      form={form}
      layout="horizontal"
      size="small"
      initialValues={initialValues as Partial<TValues>}
      onFinish={(values) => {
        if (!loading) onSearch(values);
      }}
      onKeyDown={(event) => {
        const input = event.target;
        if (
          event.key !== 'Enter' ||
          !(input instanceof HTMLInputElement) ||
          !['text', 'search'].includes(input.type) ||
          input.closest('.ant-select,.ant-picker,.ant-mentions,.ant-input-number') ||
          event.defaultPrevented
        )
          return;
        event.preventDefault();
        if (
          !loading &&
          !event.repeat &&
          !event.nativeEvent.isComposing &&
          event.nativeEvent.keyCode !== 229
        )
          form.submit();
      }}
      onValuesChange={onValuesChange}
      className={['ndi-antd-scope', className].filter(Boolean).join(' ')}
      data-testid={testId ?? prefix + '-form'}
      aria-label={ariaLabel}
      style={{ width: '100%', minWidth: 0 }}
    >
      <Row
        gutter={[12, 8]}
        align="middle"
        className={expanded ? 'ndi-filter-row-expanded' : 'ndi-filter-row-compact'}
      >
        {visibleItems.map((item) => (
          <Col key={item.name} span={item.colSpan ?? 6} style={{ minWidth: 0 }}>
            <Form.Item
              name={item.name}
              label={item.label}
              style={{ marginBottom: 8, width: '100%' }}
            >
              {renderControl(item, prefix)}
            </Form.Item>
          </Col>
        ))}
        <Col flex="auto" style={{ textAlign: 'right', marginBottom: 8, minWidth: 0 }}>
          <Space orientation="horizontal" size={8} wrap={false}>
            <ActionButton
              data-testid={prefix + '-query-btn'}
              kind="query"
              htmlType="submit"
              loading={loading}
              aria-label={searchText}
            >
              {searchText}
            </ActionButton>
            <ActionButton
              kind="secondary"
              htmlType="button"
              disabled={loading}
              data-testid={prefix + '-reset-btn'}
              onClick={handleReset}
            >
              {resetText}
            </ActionButton>
            {extraActions}
            {collapsible && (
              <ActionButton
                kind="secondary"
                htmlType="button"
                size="small"
                icon={
                  expanded ? <UpOutlined aria-hidden="true" /> : <DownOutlined aria-hidden="true" />
                }
                data-testid={prefix + '-toggle-btn'}
                iconPlacement="end"
                onClick={() => setExpanded((prev) => !prev)}
                style={{ paddingInline: 4 }}
              >
                {expanded ? '收起' : '展开'}
              </ActionButton>
            )}
          </Space>
        </Col>
      </Row>
    </Form>
  );
}
