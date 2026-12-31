import type { ExportFormat } from '../api/exportQuery';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloseOutlined,
  HolderOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Empty,
  Flex,
  Input,
  Space,
  Radio,
  Tag,
  Typography,
  theme,
} from 'antd';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { moveColumn } from '../list-columns/ColumnChoices';
import { FormModalShell } from './OverlayShell';

export interface ExportColumnOption {
  id: string;
  label: string;
  defaultSelected?: boolean;
  /** 管理员全局隐藏列不可导出 */
  lockedHidden?: boolean;
}

export interface ColumnExportModalProps {
  open: boolean;
  title: string;

  columns: ExportColumnOption[];
  /** 当前列表可见列（按当前表格显示顺序），弹窗打开时默认勾选 */
  visibleColumnIds: string[];
  /** 恢复默认时使用的列序（默认全部允许列或服务端默认列） */
  defaultColumnIds?: string[];
  description?: ReactNode;
  loading?: boolean;
  submitting?: boolean;
  error?: string;
  okText?: string;
  onCancel: () => void;
  onConfirm: (selectedFieldIds: string[], format: ExportFormat) => void | Promise<void>;
  'data-testid'?: string;
}

function dedupeAllowed(ids: string[], allowedSet: Set<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (allowedSet.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function ColumnExportModal({
  open,
  title,

  columns,
  visibleColumnIds,
  defaultColumnIds,
  description,
  loading = false,
  submitting = false,
  error,
  okText = '确认导出',
  onCancel,
  onConfirm,
  'data-testid': testId = 'column-export-modal',
}: ColumnExportModalProps) {
  const { token } = theme.useToken();
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  useEffect(() => {
    if (open) setFormat('xlsx');
  }, [open]);
  const [selected, setSelected] = useState<string[]>([]);
  const [keyword, setKeyword] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const availableColumns = useMemo(() => columns.filter((col) => !col.lockedHidden), [columns]);
  const allowedSet = useMemo(
    () => new Set(availableColumns.map((col) => col.id)),
    [availableColumns],
  );
  const lookup = useMemo(
    () => new Map(availableColumns.map((col) => [col.id, col])),
    [availableColumns],
  );

  const resolvedDefaultIds = useMemo(() => {
    if (defaultColumnIds?.length) {
      const valid = dedupeAllowed(defaultColumnIds, allowedSet);
      if (valid.length) return valid;
    }
    const marked = availableColumns.filter((col) => col.defaultSelected).map((col) => col.id);
    return marked.length ? marked : availableColumns.map((col) => col.id);
  }, [defaultColumnIds, allowedSet, availableColumns]);

  const resolvedVisibleIds = useMemo(() => {
    const valid = dedupeAllowed(visibleColumnIds, allowedSet);
    return valid.length ? valid : resolvedDefaultIds;
  }, [visibleColumnIds, allowedSet, resolvedDefaultIds]);

  const selectionKey = JSON.stringify(resolvedVisibleIds);
  useEffect(() => {
    if (!open) return;
    setSelected(resolvedVisibleIds);
    setKeyword('');
    setDragIndex(null);
  }, [open, selectionKey]);

  const filteredColumns = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return availableColumns;
    return availableColumns.filter(
      (col) => col.label.toLowerCase().includes(q) || col.id.toLowerCase().includes(q),
    );
  }, [availableColumns, keyword]);

  const toggleField = (id: string, checked: boolean) => {
    setSelected((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    );
  };

  const selectAll = () => {
    setSelected((prev) => {
      const rest = availableColumns.map((col) => col.id).filter((id) => !prev.includes(id));
      return [...prev, ...rest];
    });
  };

  const applyCurrentVisible = () => setSelected(resolvedVisibleIds);
  const resetDefault = () => setSelected(resolvedDefaultIds);
  const clearAll = () => setSelected([]);

  const paneStyle = {
    border: `1px solid ${token.colorBorderSecondary}`,
    borderRadius: token.borderRadius,
    background: token.colorBgContainer,
    display: 'flex',
    flexDirection: 'column' as const,
    minWidth: 0,
    overflow: 'hidden',
  };

  const paneHeaderStyle = {
    padding: '8px 12px',
    borderBottom: `1px solid ${token.colorBorderSecondary}`,
    background: '#FAFAFB',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  };

  return (
    <FormModalShell
      open={open}
      dirty={open && !loading && (format !== 'xlsx' || JSON.stringify(selected) !== selectionKey)}
      title={
        <Space size={8} align="center">
          <span>{title}</span>
        </Space>
      }
      width={760}
      okText={submitting ? '正在导出…' : okText}
      cancelText="取消"
      submitting={submitting}
      okDisabled={
        loading || submitting || selected.length === 0 || selected.some((id) => !allowedSet.has(id))
      }
      onOk={() => void onConfirm(selected, format)}
      onCancel={onCancel}
      testIdPrefix="column-export"
      data-testid={testId}
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <Space>
          <Typography.Text strong>导出格式</Typography.Text>
          <Radio.Group
            aria-label="导出格式"
            disabled={submitting || loading}
            value={format}
            onChange={(event) => setFormat(event.target.value)}
          >
            <Radio data-testid="column-export-format-xlsx" value="xlsx">
              Excel (.xlsx)
            </Radio>
            <Radio data-testid="column-export-format-csv" value="csv">
              CSV (.csv)
            </Radio>
          </Radio.Group>
        </Space>
        {!loading && !availableColumns.length && <Alert type="warning" title="没有可导出的字段" />}
        <Flex align="center" justify="space-between" wrap="wrap" gap={8}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            默认勾选当前列表可见列（按当前表格显示顺序），右侧可拖拽或点击上下键调整导出列序。
          </Typography.Text>
          <Space size={6} wrap>
            <Button
              size="small"
              data-testid="column-export-select-all-btn"
              disabled={loading || submitting}
              onClick={selectAll}
            >
              一键全选
            </Button>
            <Button
              size="small"
              data-testid="column-export-current-visible-btn"
              disabled={loading || submitting}
              onClick={applyCurrentVisible}
            >
              按当前显示列
            </Button>
            <Button
              size="small"
              data-testid="column-export-reset-default-btn"
              disabled={loading || submitting}
              onClick={resetDefault}
            >
              恢复默认
            </Button>
            <Button
              size="small"
              type="text"
              data-testid="column-export-clear-btn"
              disabled={loading || submitting || selected.length === 0}
              onClick={clearAll}
            >
              清空
            </Button>
          </Space>
        </Flex>

        {description}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
            gap: 12,
            alignItems: 'stretch',
          }}
        >
          <div style={paneStyle}>
            <div style={paneHeaderStyle}>
              <Typography.Text strong style={{ fontSize: 13 }}>
                可选导出字段（{selected.length} / {availableColumns.length}）
              </Typography.Text>
              {availableColumns.length > 8 && (
                <Input
                  size="small"
                  allowClear
                  placeholder="搜索字段"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  style={{ width: 140 }}
                  data-testid="column-export-search-input"
                />
              )}
            </div>
            <div
              style={{
                padding: '10px 12px',
                maxHeight: 320,
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '8px 10px',
                alignContent: 'start',
              }}
            >
              {filteredColumns.length ? (
                filteredColumns.map((col) => (
                  <Checkbox
                    key={col.id}
                    data-testid="column-export-field-check"
                    checked={selected.includes(col.id)}
                    disabled={loading || submitting}
                    onChange={(e) => toggleField(col.id, e.target.checked)}
                    style={{ marginInlineStart: 0 }}
                  >
                    <span title={col.label}>{col.label}</span>
                  </Checkbox>
                ))
              ) : (
                <div style={{ gridColumn: '1 / -1', paddingBlock: 20 }}>
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="无匹配字段" />
                </div>
              )}
            </div>
          </div>

          <div style={paneStyle}>
            <div style={paneHeaderStyle}>
              <Typography.Text strong style={{ fontSize: 13 }}>
                已选导出顺序（{selected.length} 列）
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                拖拽或上下调序
              </Typography.Text>
            </div>
            <div style={{ maxHeight: 320, overflowY: 'auto', padding: 8 }}>
              {selected.length ? (
                <ul className="column-choices" style={{ border: 'none' }}>
                  {selected.map((id, index) => {
                    const col = lookup.get(id);
                    const label = col?.label ?? id;
                    return (
                      <li
                        key={id}
                        data-testid="column-export-order-item"
                        data-field={id}
                        draggable={!submitting}
                        className={dragIndex === index ? 'column-choice-dragging' : undefined}
                        onDragStart={() => setDragIndex(index)}
                        onDragEnd={() => setDragIndex(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex !== null && dragIndex !== index) {
                            setSelected((prev) => moveColumn(prev, prev[dragIndex], id));
                          }
                          setDragIndex(null);
                        }}
                        style={{ padding: '4px 6px', minHeight: 32 }}
                      >
                        <span className="column-drag" aria-hidden="true">
                          <HolderOutlined />
                        </span>
                        <Tag
                          style={{
                            marginInlineEnd: 0,
                            minWidth: 24,
                            textAlign: 'center',
                            paddingInline: 4,
                            fontSize: 11,
                          }}
                        >
                          {index + 1}
                        </Tag>
                        <Typography.Text
                          ellipsis={{ tooltip: label }}
                          style={{ flex: 1, minWidth: 0, fontSize: 13 }}
                        >
                          {label}
                        </Typography.Text>
                        <span className="column-choice-actions">
                          <Button
                            type="text"
                            size="small"
                            aria-label={`上移 ${label}`}
                            icon={<ArrowUpOutlined />}
                            disabled={submitting || index === 0}
                            onClick={() =>
                              setSelected((prev) => moveColumn(prev, id, prev[index - 1]))
                            }
                          />
                          <Button
                            type="text"
                            size="small"
                            aria-label={`下移 ${label}`}
                            icon={<ArrowDownOutlined />}
                            disabled={submitting || index === selected.length - 1}
                            onClick={() =>
                              setSelected((prev) => moveColumn(prev, id, prev[index + 1]))
                            }
                          />
                          <Button
                            type="text"
                            size="small"
                            aria-label={`移除 ${label}`}
                            icon={<CloseOutlined />}
                            disabled={submitting}
                            onClick={() => toggleField(id, false)}
                          />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div style={{ paddingBlock: 28 }}>
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="请从左侧勾选导出字段" />
                </div>
              )}
            </div>
          </div>
        </div>

        {!loading && availableColumns.length > 0 && selected.length === 0 && (
          <Alert type="error" showIcon title="请至少选择一个导出字段。" />
        )}
        {error && <Alert type="error" showIcon title={error} />}
      </Space>
    </FormModalShell>
  );
}
