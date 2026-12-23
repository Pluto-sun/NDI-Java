import { HistoryOutlined } from '@ant-design/icons';
import { App, Button, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';
import { StatusTabs } from '../../shared/ui/StatusTabs';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { FORMAL_PROJECT_PROVINCES } from '../formal-projects/formalProjectsMockApi';
import {
  benchmarksMockApi,
  type BenchmarkAuditLog,
  type BenchmarkEntityType,
  type BenchmarkRow,
} from './benchmarksMockApi';

export function BenchmarksPage() {
  const { message } = App.useApp();
  const [entityType, setEntityType] = useState<'ALL' | BenchmarkEntityType>('ALL');
  const [filter, setFilter] = useState<{ keyword?: string; province?: string; benchmark?: string }>(
    {},
  );
  const [rows, setRows] = useState<BenchmarkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<BenchmarkAuditLog[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // TODO(DEV): 对接标杆项目分配检索接口 /api/v1/benchmarks
      const list = await benchmarksMockApi.list({ entityType, ...filter });
      setRows(list);
    } finally {
      setLoading(false);
    }
  }, [entityType, filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAssign = async (uids: string[], value: boolean) => {
    // TODO(DEV): 对接 POST /api/v1/benchmarks/assign 并记录审计
    await benchmarksMockApi.batchAssign(uids, value);
    message.success(`已${value ? '设为' : '取消'}标杆项目（共 ${uids.length} 项）并记审计`);
    setSelectedKeys([]);
    await loadData();
  };

  const openAudit = async () => {
    const logs = await benchmarksMockApi.listAuditLogs();
    setAuditLogs(logs);
    setAuditOpen(true);
  };

  const filterItems = useMemo<FilterFieldItem[]>(
    () => [
      {
        name: 'keyword',
        label: '名称 / 编号',
        type: 'input',
        placeholder: '项目或商机名称、合同/业务编号',
      },
      {
        name: 'province',
        label: '归属省分',
        type: 'select',
        placeholder: '全部省分',
        options: FORMAL_PROJECT_PROVINCES.map((p) => ({ value: p, label: p })),
      },
      {
        name: 'benchmark',
        label: '标杆状态',
        type: 'select',
        placeholder: '全部',
        options: [
          { value: 'true', label: '是（标杆）' },
          { value: 'false', label: '否' },
        ],
      },
    ],
    [],
  );

  const columns: ColumnsType<BenchmarkRow> = [
    {
      title: '对象类型',
      dataIndex: 'entityType',
      width: 96,
      render: (t: BenchmarkEntityType) => (
        <Tag color={t === '正式项目' ? 'blue' : 'default'} style={{ marginInlineEnd: 0 }}>
          {t}
        </Tag>
      ),
    },
    { title: '项目 / 商机名称', dataIndex: 'name', width: 280, ellipsis: true },
    { title: '合同/业务编号或阶段', dataIndex: 'refOrStage', width: 155 },
    { title: '归属省分', dataIndex: 'province', width: 95 },
    { title: '客户名称', dataIndex: 'customerName', width: 200, ellipsis: true },
    {
      title: '是否标杆项目',
      dataIndex: 'benchmark',
      width: 100,
      render: (val: boolean) =>
        val ? (
          <Tag color="red" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
            标杆
          </Tag>
        ) : (
          <Tag color="default" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
            否
          </Tag>
        ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 116,
      fixed: 'right',
      render: (_: unknown, r: BenchmarkRow) => (
        <TableActionCell
          items={[
            {
              key: 'toggle',
              label: r.benchmark ? '取消标杆' : '设为标杆',
              onClick: () => void handleAssign([r.uid], !r.benchmark),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <LedgerPageShell
      title="标杆项目分配"
      subtitle="独立权限收口 · 默认仅集团审核员与系统管理员可见 · 商机与正式项目转项后各自独立维护"
      headerExtra={
        <Button icon={<HistoryOutlined />} onClick={() => void openAudit()}>
          变更审计记录
        </Button>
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
      selectionAlert={
        selectedKeys.length > 0
          ? {
              count: selectedKeys.length,
              onClear: () => setSelectedKeys([]),
              actions: (
                <Space size={8}>
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => void handleAssign(selectedKeys, true)}
                  >
                    批量设为标杆
                  </Button>
                  <Button size="small" onClick={() => void handleAssign(selectedKeys, false)}>
                    批量取消标杆
                  </Button>
                </Space>
              ),
            }
          : null
      }
      toolbar={
        <>
          <StatusTabs
            label="标杆对象分类"
            activeKey={entityType}
            items={[
              { key: 'ALL', label: '全部对象' },
              { key: '正式项目', label: '正式项目' },
              { key: '商机', label: '商机' },
            ]}
            onChange={(key) => setEntityType(key as 'ALL' | BenchmarkEntityType)}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            共 <strong className="tabular-nums">{rows.length}</strong> 条记录
          </Typography.Text>
        </>
      }
      pagination={
        <LedgerPagination
          label="标杆项目分配"
          page={0}
          pageSize={20}
          totalElements={rows.length}
          onPageChange={() => {}}
          onSizeChange={() => {}}
        />
      }
      overlays={
        <DetailDrawer
          open={auditOpen}
          size={680}
          title="标杆项目分配审计记录"
          onClose={() => setAuditOpen(false)}
          footer={<Button onClick={() => setAuditOpen(false)}>关闭</Button>}
        >
          <Table<BenchmarkAuditLog>
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={auditLogs}
            columns={[
              { title: '操作时间', dataIndex: 'time', width: 140 },
              { title: '操作人', dataIndex: 'actor', width: 95 },
              { title: '变更对象', dataIndex: 'target', ellipsis: true },
              {
                title: '变更内容',
                dataIndex: 'change',
                width: 150,
                render: (text: string) => <Tag color="red">{text}</Tag>,
              },
            ]}
          />
        </DetailDrawer>
      }
    >
      <Table<BenchmarkRow>
        rowKey="uid"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        pagination={false}
        scroll={{ x: 1020 }}
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: (keys) => setSelectedKeys(keys.map(String)),
        }}
      />
    </LedgerPageShell>
  );
}
