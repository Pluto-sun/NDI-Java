import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { Button, Form, Input, Select, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { ActionButton } from '../../shared/ui/ActionButton';
import { AppModal } from '../../shared/ui/AppModal';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { dateTime } from '../../shared/ui/format';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { StatusTag } from '../../shared/ui/OverlayShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { usePagedList } from '../../shared/api/usePagedList';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { digitalMappingsApi } from './api';
import {
  TARGET_PLATFORMS,
  type DigitalProductMapping,
  type TargetPlatform,
  type MappingFormValues,
} from './types';

export function DigitalProductMappingsPage() {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('digital_mappings:edit');
  const canDelete = hasPermission('digital_mappings:delete');
  const canCreate = hasPermission('digital_mappings:create');
  const [form] = Form.useForm<MappingFormValues>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DigitalProductMapping | null>(null);
  const { rows, loading, saving, search, mutate, pagination } = usePagedList(
    digitalMappingsApi.list,
  );

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ targetPlatform: '格物工业互联网平台' });
    setModalOpen(true);
  };

  const openEdit = (record: DigitalProductMapping) => {
    setEditing(record);
    form.setFieldsValue({
      productName: record.productName,
      targetPlatform: record.targetPlatform,
      remark: record.remark,
    });
    setModalOpen(true);
  };

  const handleSave = (values: MappingFormValues) =>
    mutate(async () => {
      await digitalMappingsApi.save(values, editing);
      setModalOpen(false);
      return editing ? '映射已更新并记审计' : '映射已新增并记审计';
    });

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        label: '产品名称',
        type: 'input',
        placeholder: '数字化产品名称 / 别名 / 备注',
      },
      {
        name: 'targetPlatform',
        label: '目标平台',
        type: 'select',
        placeholder: '全部平台',
        options: TARGET_PLATFORMS.map((p) => ({ value: p, label: p })),
      },
      {
        name: 'enabled',
        label: '启用状态',
        type: 'select',
        placeholder: '全部状态',
        options: [
          { value: 'true', label: '启用' },
          { value: 'false', label: '停用' },
        ],
      },
    ],
    [],
  );

  const columns: ColumnsType<DigitalProductMapping> = [
    { title: '数字化产品名称 / 别名', dataIndex: 'productName', width: 250, ellipsis: true },
    {
      title: '映射目标平台',
      dataIndex: 'targetPlatform',
      width: 185,
      render: (platform: TargetPlatform) => (
        <Tag color={platform.includes('格物') ? 'red' : 'blue'} style={{ marginInlineEnd: 0 }}>
          {platform}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'enabled',
      width: 84,
      render: (enabled: boolean) => (
        <StatusTag tone={enabled ? 'success' : 'default'}>{enabled ? '启用' : '停用'}</StatusTag>
      ),
    },
    { title: '备注说明', dataIndex: 'remark', width: 220, ellipsis: true },
    {
      title: '最近更新',
      width: 170,
      render: (_: unknown, r: DigitalProductMapping) => `${r.updatedBy} · ${dateTime(r.updatedAt)}`,
    },
    {
      title: '操作',
      key: 'actions',
      width: 148,
      fixed: 'right',
      render: (_: unknown, r: DigitalProductMapping) => (
        <TableActionCell
          maxPrimary={2}
          items={[
            {
              key: 'edit',
              hidden: !canEdit,
              disabled: saving,
              label: '编辑',
              onClick: () => openEdit(r),
            },
            {
              key: 'toggle',
              hidden: !canEdit,
              disabled: saving,
              label: r.enabled ? '停用' : '启用',
              onClick: () =>
                mutate(async () => {
                  await digitalMappingsApi.toggle(r);
                  return `已${r.enabled ? '停用' : '启用'}映射`;
                }),
            },
            {
              key: 'delete',
              hidden: !canDelete,
              disabled: saving,
              label: '删除',
              danger: true,
              confirm: {
                title: '确认删除该数字化产品映射？',
                description: `删除「${r.productName}」后将记录审计日志。`,
              },
              onClick: () =>
                mutate(async () => {
                  await digitalMappingsApi.remove(r);
                  return '映射已删除';
                }),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <LedgerPageShell
      title="数字化产品映射字典"
      subtitle="维护数字化产品名称/别名至目标平台的唯一映射 · 作为包 2 计收产品归类优先字典源"
      headerExtra={
        canCreate && (
          <ActionButton kind="create" disabled={saving} onClick={openCreate}>
            新增映射
          </ActionButton>
        )
      }
      filters={
        <FilterForm
          items={filterItems}
          onSearch={(v) => search(v)}
          onReset={() => search({})}
          loading={loading}
          defaultVisibleCount={4}
        />
      }
      toolbar={
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          共 <strong className="tabular-nums">{pagination.totalElements}</strong>{' '}
          条映射记录（全局唯一查重）
        </Typography.Text>
      }
      pagination={<LedgerPagination label="数字化产品映射字典" {...pagination} />}
      overlays={
        <AppModal
          open={modalOpen}
          width={520}
          title={editing ? '编辑数字化产品映射' : '新增数字化产品映射'}
          onCancel={() => !saving && setModalOpen(false)}
          footer={
            <Space>
              <Button disabled={saving} onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button type="primary" loading={saving} onClick={() => form.submit()}>
                保存映射
              </Button>
            </Space>
          }
        >
          <Form<MappingFormValues>
            form={form}
            layout="vertical"
            onFinish={(v) => void handleSave(v)}
          >
            <Form.Item
              name="productName"
              label="数字化产品名称 / 别名"
              rules={[{ required: true, whitespace: true, message: '请输入产品名称或别名' }]}
            >
              <Input maxLength={200} placeholder="例如：格物工业物联套件" />
            </Form.Item>
            <Form.Item
              name="targetPlatform"
              label="映射目标平台"
              rules={[{ required: true, message: '请选择目标平台' }]}
            >
              <Select options={TARGET_PLATFORMS.map((p) => ({ value: p, label: p }))} />
            </Form.Item>
            <Form.Item name="remark" label="备注说明">
              <Input maxLength={500} placeholder="选填" />
            </Form.Item>
          </Form>
        </AppModal>
      }
    >
      <ManagementTable<DigitalProductMapping>
        scope="DigitalProductMappingsPage"
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        pagination={false}
        scroll={{ x: 960 }}
      />
    </LedgerPageShell>
  );
}
