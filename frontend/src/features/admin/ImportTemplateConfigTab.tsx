import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  LockOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Flex,
  Input,
  Select as AntSelect,
  Skeleton,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import {
  importTemplatesApi,
  type ImportTemplateConfig,
  type ImportTemplateFieldConfig,
  type ImportTemplateKey,
} from '../../shared/imports/importTemplateApi';
import {
  TEMPLATE_HEADER_COLORS,
  TemplateHeaderLegend,
  type TemplateFieldRequirement,
} from '../../shared/imports/templateHeaderColors';
import { headerLevel } from '../../shared/imports/importTemplateState';
import { Feedback } from '../../shared/ui/Feedback';
import { useFeedback } from '../../shared/ui/feedbackService';

function reorderItems<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function formatAdminError(cause: unknown, actionLabel: string): string {
  if (cause instanceof ApiError && cause.status === 409) {
    return `模板配置已被其他管理员更新（版本冲突 409），请点击「刷新配置」获取最新配置后再${actionLabel}。`;
  }
  return cause instanceof Error ? cause.message : `${actionLabel}失败，请重试。`;
}

export function ImportTemplateConfigTab() {
  const { success } = useFeedback();
  const [revision, setRevision] = useState(0);
  const [templates, setTemplates] = useState<ImportTemplateConfig[] | null>(null);
  const [selectedKey, setSelectedKey] = useState<ImportTemplateKey>('FORMAL_PROJECTS');
  const [draftFields, setDraftFields] = useState<ImportTemplateFieldConfig[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    importTemplatesApi
      .listAdmin(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setTemplates(result);
        setSelectedKey((prev) =>
          result.some((item) => item.templateKey === prev)
            ? prev
            : (result[0]?.templateKey ?? 'FORMAL_PROJECTS'),
        );
        setDraftFields(null);
        setError('');
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(formatAdminError(cause, '加载导入模板配置'));
        }
      });
    return () => {
      controller.abort();
    };
  }, [revision]);

  const currentTemplate = useMemo(
    () => templates?.find((item) => item.templateKey === selectedKey) ?? templates?.[0] ?? null,
    [templates, selectedKey],
  );

  if (!templates) {
    return error ? (
      <div className="import-template-admin" data-testid="import-template-config-tab">
        <Feedback tone="error">{error}</Feedback>
        <Button data-testid="import-template-refresh-btn" onClick={() => setRevision((v) => v + 1)}>
          刷新配置
        </Button>
      </div>
    ) : (
      <Skeleton active paragraph={{ rows: 8 }} />
    );
  }
  if (!currentTemplate) return null;

  const fields = draftFields ?? currentTemplate.fields;
  const enabledFields = fields.filter((item) => item.enabled);
  const changed = draftFields !== null;

  const updateFields = (
    updater: (prev: ImportTemplateFieldConfig[]) => ImportTemplateFieldConfig[],
  ) => {
    setDraftFields((prev) => updater(prev ?? currentTemplate.fields.map((item) => ({ ...item }))));
  };

  const handleTemplateChange = (nextKey: ImportTemplateKey) => {
    setSelectedKey(nextKey);
    setDraftFields(null);
    setError('');
  };

  const handleResetDefault = async () => {
    setBusy(true);
    setError('');
    try {
      const updated = await importTemplatesApi.resetDefault(selectedKey, currentTemplate.version);
      setTemplates((prev) =>
        prev ? prev.map((tpl) => (tpl.templateKey === selectedKey ? updated : tpl)) : prev,
      );
      setDraftFields(null);
      success(`${currentTemplate.title}模板字段配置已恢复默认。`);
    } catch (cause) {
      setError(formatAdminError(cause, '恢复默认'));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    setBusy(true);
    setError('');
    try {
      const updated = await importTemplatesApi.save(selectedKey, fields, currentTemplate.version);
      setTemplates((prev) =>
        prev ? prev.map((tpl) => (tpl.templateKey === selectedKey ? updated : tpl)) : prev,
      );
      setDraftFields(null);
      success(`${currentTemplate.title}模板字段配置已保存。`);
    } catch (cause) {
      setError(formatAdminError(cause, '保存'));
    } finally {
      setBusy(false);
    }
  };

  const columns: ColumnsType<ImportTemplateFieldConfig> = [
    {
      title: '列序',
      key: 'order',
      width: 96,
      render: (_value, record, index) => (
        <Space size={2}>
          <Typography.Text type="secondary" className="tabular-nums" style={{ minWidth: 20 }}>
            {index + 1}
          </Typography.Text>
          <Button
            type="text"
            size="small"
            aria-label={`上移 ${record.label}`}
            data-testid={`import-template-move-up-${record.fieldKey}`}
            icon={<ArrowUpOutlined />}
            disabled={busy || index === 0}
            onClick={() => updateFields((prev) => reorderItems(prev, index, index - 1))}
          />
          <Button
            type="text"
            size="small"
            aria-label={`下移 ${record.label}`}
            data-testid={`import-template-move-down-${record.fieldKey}`}
            icon={<ArrowDownOutlined />}
            disabled={busy || index === fields.length - 1}
            onClick={() => updateFields((prev) => reorderItems(prev, index, index + 1))}
          />
        </Space>
      ),
    },
    {
      title: '模板字段',
      dataIndex: 'label',
      key: 'label',
      width: 210,
      render: (label: string, record) => {
        const meta = TEMPLATE_HEADER_COLORS[headerLevel(selectedKey, record)];
        return (
          <Space size={6} wrap={false}>
            <span
              style={{
                display: 'inline-block',
                padding: '2px 8px',
                borderRadius: 4,
                background: meta.bg,
                color: meta.color,
                border: `1px solid ${meta.border}`,
                fontWeight: 500,
                fontSize: 12,
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </span>
            {record.locked && (
              <Tooltip title="此字段不可隐藏">
                <LockOutlined style={{ color: '#CF1322', fontSize: 12 }} />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: '必填级别（三色表头）',
      dataIndex: 'requirement',
      key: 'requirement',
      width: 150,
      render: (requirement: TemplateFieldRequirement, record) => {
        if (selectedKey === 'ACCOUNTS') {
          if (record.fieldKey === 'email')
            return (
              <Switch
                aria-label="邮箱配置必填"
                data-testid="admin-accounts-email-required"
                checkedChildren="配置必填"
                unCheckedChildren="选填"
                disabled={busy}
                checked={!!record.configuredRequired}
                onChange={(checked) =>
                  updateFields((items) =>
                    items.map((item) =>
                      item.fieldKey === 'email' ? { ...item, configuredRequired: checked } : item,
                    ),
                  )
                }
              />
            );
          return (
            <span>
              {requirement === 'REQUIRED' ? '系统必填' : '按角色动态校验（条件必填）'} · 锁定
            </span>
          );
        }
        const meta = TEMPLATE_HEADER_COLORS[requirement];
        return (
          <Tag
            style={{
              background: meta.bg,
              color: meta.color,
              borderColor: meta.border,
              marginInlineEnd: 0,
            }}
          >
            {record.locked ? `${meta.label} · 锁定` : meta.label}
          </Tag>
        );
      },
    },
    {
      title: '模板启用',
      dataIndex: 'enabled',
      key: 'enabled',
      width: 96,
      align: 'center',
      render: (enabled: boolean, record) => (
        <Tooltip title={record.locked ? '此字段不可隐藏' : enabled ? '已启用' : '已隐藏'}>
          <Switch
            size="small"
            checked={enabled}
            disabled={busy || record.locked}
            aria-label={`启用 ${record.label}`}
            data-testid={`import-template-enabled-${record.fieldKey}`}
            onChange={(checked) =>
              updateFields((prev) =>
                prev.map((item) =>
                  item.fieldKey === record.fieldKey ? { ...item, enabled: checked } : item,
                ),
              )
            }
          />
        </Tooltip>
      ),
    },
    {
      title: '自定义备注 / 填写说明（Excel 第 2 行说明行 & 导入页折叠区）',
      dataIndex: 'customNote',
      key: 'customNote',
      render: (note: string, record) => (
        <Input
          size="small"
          value={note}
          disabled={busy || !record.enabled}
          aria-label={`${record.label} 自定义备注`}
          data-testid={`import-template-note-${record.fieldKey}`}
          placeholder="填写该列在模板第 2 行的填写说明…"
          maxLength={200}
          onChange={(e) => {
            const value = e.target.value;
            updateFields((prev) =>
              prev.map((item) =>
                item.fieldKey === record.fieldKey ? { ...item, customNote: value } : item,
              ),
            );
          }}
        />
      ),
    },
  ];

  return (
    <div className="import-template-admin" data-testid="import-template-config-tab">
      <Flex
        align="center"
        justify="space-between"
        wrap="wrap"
        gap={12}
        className="column-admin-header"
      >
        <Space size={12} wrap align="center">
          <Typography.Text strong>选择导入模板（共 {templates.length} 套）</Typography.Text>
          <AntSelect<ImportTemplateKey>
            aria-label="选择导入模板"
            data-testid="import-template-select"
            value={selectedKey}
            disabled={busy}
            style={{ width: 280 }}
            onChange={handleTemplateChange}
            options={templates.map((tpl) => ({
              value: tpl.templateKey,
              label: tpl.title,
            }))}
          />
          <Tag style={{ marginInlineEnd: 0 }}>入口：{currentTemplate.routeHint}</Tag>
          <Tag style={{ marginInlineEnd: 0 }} data-testid="import-template-version-tag">
            版本 v{currentTemplate.version}
          </Tag>
        </Space>
        <Space size={8}>
          <Button
            disabled={busy}
            data-testid="import-template-refresh-btn"
            onClick={() => setRevision((v) => v + 1)}
          >
            刷新配置
          </Button>
          <Button
            icon={<RollbackOutlined />}
            disabled={busy}
            data-testid="import-template-reset-btn"
            onClick={() => void handleResetDefault()}
          >
            一键恢复默认
          </Button>
        </Space>
      </Flex>

      {error && <Feedback tone="error">{error}</Feedback>}

      <Alert
        type="info"
        showIcon
        title="三色表头与自定义备注生效说明"
        description={
          <Space orientation="vertical" size={6} style={{ width: '100%' }}>
            <Typography.Text style={{ fontSize: 12 }}>
              三色表头在配置页、下方预览表头及下载的 Excel 模板表头三处完全一致；自定义备注将输出至
              Excel 第 2
              行说明行（冻结表头），并同步展示于各业务导入向导页的折叠说明区。解析器自动跳过说明行并向下兼容旧版模板。
            </Typography.Text>
            {(selectedKey === 'FORMAL_PROJECTS' || selectedKey === 'REVENUE') && (
              <Typography.Text data-testid="template-number-rule">
                合同编号（如 HT-001）和
                {selectedKey === 'REVENUE' ? '业务号码/项目编号' : '业务编号'}（如文本
                000042）至少填写一项，各限 100 字符。同时填写优先合同编号，只有业务编号时用它兜底。
                {selectedKey === 'REVENUE' && '计收中的 -- 视为空值。'}
              </Typography.Text>
            )}
            <TemplateHeaderLegend account={selectedKey === 'ACCOUNTS'} />
            {selectedKey === 'ACCOUNTS' && (
              <Typography.Text>
                六列均不可隐藏。省分、地市按角色校验，不可设为全局必填。请保留下载模板的备注行，勿添加密码列。
              </Typography.Text>
            )}
          </Space>
        }
      />

      <section
        className="template-preview-card"
        aria-label="Excel 模板三色表头实时预览"
        data-testid="import-template-preview"
      >
        <Flex align="center" justify="space-between" className="template-preview-header">
          <Space size={8}>
            <Typography.Text strong style={{ fontSize: 13 }}>
              Excel 模板表头实时预览（已启用 {enabledFields.length} / {fields.length} 列）
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              第 1 行：冻结三色表头 · 第 2 行：自定义填写说明行
            </Typography.Text>
          </Space>
        </Flex>
        <div className="template-preview-scroll">
          <table className="template-preview-table" aria-label="导入模板表头预览">
            <thead>
              <tr>
                <th className="template-preview-rownum">行号</th>
                {enabledFields.map((field) => {
                  const meta = TEMPLATE_HEADER_COLORS[headerLevel(selectedKey, field)];
                  return (
                    <th
                      key={field.fieldKey}
                      style={{
                        backgroundColor: meta.bg,
                        color: meta.color,
                        borderColor: meta.border,
                      }}
                    >
                      <div className="template-preview-cell-title">
                        <span>{field.label}</span>
                        <span className="template-preview-badge">{meta.label}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="template-preview-rownum">第 2 行</td>
                {enabledFields.map((field) => (
                  <td key={field.fieldKey} className="template-preview-note-cell">
                    {field.customNote || '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <ManagementTable<ImportTemplateFieldConfig>
        scope="ImportTemplateConfigTab"
        size="small"
        rowKey="fieldKey"
        columns={columns}
        dataSource={fields}
        pagination={false}
        scroll={{ x: 'max-content' }}
        data-testid="import-template-fields-table"
      />

      <footer className="column-settings-actions column-admin-footer">
        <div className="column-admin-save-context">
          <strong>当前模板：{currentTemplate.title}</strong>
          <span>
            已启用 {enabledFields.length} / {fields.length} 列 · 变更保存后将写入系统审计日志
            （system_audit_event）。
          </span>
        </div>
        <Space size={8}>
          <Button
            disabled={!changed || busy}
            data-testid="import-template-discard-btn"
            onClick={() => setDraftFields(null)}
          >
            放弃修改
          </Button>
          <Button
            type="primary"
            loading={busy}
            disabled={!changed || busy}
            data-testid="import-template-save-btn"
            onClick={() => void handleSave()}
          >
            {busy ? '正在保存…' : '保存模板配置'}
          </Button>
        </Space>
      </footer>
    </div>
  );
}
