import { App, Button, Form, Input, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActionButton } from '../../shared/ui/ActionButton';
import { AppModal } from '../../shared/ui/AppModal';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { StatusTag } from '../../shared/ui/OverlayShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import {
  TARGET_PLATFORMS,
  digitalMappingsMockApi,
  type DigitalProductMapping,
  type TargetPlatform,
} from './digitalMappingsMockApi';

interface MappingFormValues {
  productName: string;
  targetPlatform: TargetPlatform;
  remark?: string;
}

export function DigitalProductMappingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<MappingFormValues>();

  const [filter, setFilter] = useState<{ keyword?: string; platform?: string; enabled?: string }>(
    {},
  );
  const [rows, setRows] = useState<DigitalProductMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DigitalProductMapping | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // TODO(DEV): 对接数字化产品映射字典列表接口
      const list = await digitalMappingsMockApi.list(filter);
      setRows(list);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  const handleSave = async (values: MappingFormValues) => {
    // TODO(DEV): 对接新增/编辑与查重审计接口
    const res = await digitalMappingsMockApi.save({ id: editing?.id, ...values });
    if (!res.ok) {
      message.error(res.error);
      return;
    }
    message.success(editing ? '映射已更新并记审计' : '映射已新增并记审计');
    setModalOpen(false);
    await loadData();
  };

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        label: '产品名称',
        type: 'input',
        placeholder: '数字化产品名称 / 别名 / 备注',
      },
      {
        name: 'platform',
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
      render: (_: unknown, r: DigitalProductMapping) => `${r.updatedBy} · ${r.updatedAt}`,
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
            { key: 'edit', label: '编辑', onClick: () => openEdit(r) },
            {
              key: 'toggle',
              label: r.enabled ? '停用' : '启用',
              onClick: async () => {
                await digitalMappingsMockApi.toggle(r.id);
                message.success(`已${r.enabled ? '停用' : '启用'}映射`);
                await loadData();
              },
            },
            {
              key: 'delete',
              label: '删除',
              danger: true,
              confirm: {
                title: '确认删除该数字化产品映射？',
                description: `删除「${r.productName}」后将记录审计日志。`,
              },
              onClick: async () => {
                await digitalMappingsMockApi.remove(r.id);
                message.success('映射已删除');
                await loadData();
              },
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
        <ActionButton kind="create" onClick={openCreate}>
          新增映射
        </ActionButton>
      }
      filters={
        <FilterForm
          items={filterItems}
          onSearch={(v) => setFilter(v as typeof filter)}
          onReset={() => setFilter({})}
          loading={loading}
          defaultVisibleCount={4}
        />
      }
      toolbar={
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          共 <strong className="tabular-nums">{rows.length}</strong> 条映射记录（全局唯一查重）
        </Typography.Text>
      }
      pagination={
        <LedgerPagination
          label="数字化产品映射字典"
          page={0}
          pageSize={20}
          totalElements={rows.length}
          onPageChange={() => {}}
          onSizeChange={() => {}}
        />
      }
      overlays={
        <AppModal
          open={modalOpen}
          width={520}
          title={editing ? '编辑数字化产品映射' : '新增数字化产品映射'}
          onCancel={() => setModalOpen(false)}
          footer={
            <Space>
              <Button onClick={() => setModalOpen(false)}>取消</Button>
              <Button type="primary" onClick={() => form.submit()}>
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
              rules={[{ required: true, message: '请输入产品名称或别名' }]}
            >
              <Input placeholder="例如：格物工业物联套件" />
            </Form.Item>
            <Form.Item
              name="targetPlatform"
              label="映射目标平台"
              rules={[{ required: true, message: '请选择目标平台' }]}
            >
              <Select options={TARGET_PLATFORMS.map((p) => ({ value: p, label: p }))} />
            </Form.Item>
            <Form.Item name="remark" label="备注说明">
              <Input placeholder="选填" />
            </Form.Item>
          </Form>
        </AppModal>
      }
    >
      <Table<DigitalProductMapping>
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
