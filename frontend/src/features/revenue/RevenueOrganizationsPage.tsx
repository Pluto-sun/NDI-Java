import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { FormModalShell, EmptyState, StatusTag } from '../../shared/ui/OverlayShell';
import { localLedgerPage } from '../../shared/ui/LedgerPagination';
import { useFeedback } from '../../shared/ui/feedbackService';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Alert, Form, Select, Space, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { FilterForm, type FilterFieldItem } from '../../shared/ui/FilterForm';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { revenueApi, type OrganizationAssignment, type Reference } from './api';

interface OrganizationFilters extends Record<string, unknown> {
  keyword: string;
  status: string;
}

export function RevenueOrganizationsPage({ accountId }: { accountId: string }) {
  const { success } = useFeedback();
  const ledger = useManagementLedger(accountId, {
    keyword: 'text',
    status: ['assigned', 'unassigned'],
  });
  const [items, setItems] = useState<OrganizationAssignment[] | null>(null);
  const [provinces, setProvinces] = useState<Reference['provinces']>([]);
  const filters: OrganizationFilters = {
    keyword: ledger.get('keyword'),
    status: ledger.get('status'),
  };
  const setFilters = (next: OrganizationFilters) =>
    ledger.change(
      new URLSearchParams({
        keyword: next.keyword,
        status: next.status,
        size: String(ledger.pageSize),
      }),
    );
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<OrganizationAssignment | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      Promise.all([revenueApi.organizations(), revenueApi.reference()])
        .then(([rows, reference]) => {
          if (!active) return;
          setError('');
          setItems(rows);
          setProvinces(reference.provinces);
        })
        .catch((cause: Error) => {
          if (active) setError(cause.message);
        });
    });
    return () => {
      active = false;
    };
  }, [revision]);

  const provinceMap = useMemo(
    () => new Map(provinces.map((province) => [province.id, province.name])),
    [provinces],
  );

  const filteredItems = useMemo(() => {
    if (!items) return [];
    const term = filters.keyword.trim().toLocaleLowerCase();
    return items.filter((item) => {
      if (term && !item.name.toLocaleLowerCase().includes(term)) return false;
      if (filters.status === 'assigned' && !item.provinceId) return false;
      if (filters.status === 'unassigned' && item.provinceId) return false;
      return true;
    });
  }, [filters, items]);

  const { rows, pagination } = localLedgerPage('计收组织归属', filteredItems, ledger);
  async function save() {
    if (!editing) return;
    setSaving(true);
    setError('');

    try {
      const saved = await revenueApi.assignOrganization(editing.key, editing.provinceId);
      setItems(
        (previous) =>
          previous?.map((row) =>
            row.key === saved.key ? { ...row, provinceId: saved.provinceId } : row,
          ) ?? null,
      );
      setEditing(null);
      success('组织归属已保存');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '组织归属保存失败');
    } finally {
      setSaving(false);
    }
  }

  const filterItems: FilterFieldItem[] = useMemo(
    () => [
      {
        name: 'keyword',
        label: '组织全称',
        type: 'input',
        placeholder: '输入组织名称关键词',
        colSpan: 8,
      },
      {
        name: 'status',
        label: '分配状态',
        type: 'select',
        placeholder: '全部状态',
        colSpan: 6,
        options: [
          { value: 'assigned', label: '已分配' },
          { value: 'unassigned', label: '未分配' },
        ],
      },
    ],
    [],
  );

  const columns: ColumnsType<OrganizationAssignment> = useMemo(
    () => [
      {
        title: '组织全称',
        dataIndex: 'name',
        key: 'name',
        render: (name: string) => (
          <Typography.Text ellipsis={{ tooltip: true }} style={{ maxWidth: '100%' }}>
            {name}
          </Typography.Text>
        ),
      },
      {
        title: '归属省份',
        dataIndex: 'provinceId',
        key: 'provinceId',
        width: 220,
        render: (provinceId: string | null) => {
          if (!provinceId) {
            return <StatusTag tone="default">未分配</StatusTag>;
          }
          const name = provinceMap.get(provinceId);
          return name ? (
            <StatusTag tone="processing">{name}</StatusTag>
          ) : (
            <StatusTag tone="default">省份已停用</StatusTag>
          );
        },
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 72,
        render: (_value, item) => (
          <TableActionCell
            items={[
              {
                key: 'configure',
                label: '配置',
                onClick: () => {
                  setError('');
                  setEditing(item);
                },
              },
            ]}
          />
        ),
      },
    ],
    [provinceMap],
  );

  const feedback = error ? (
    <Space orientation="vertical" size={8} style={{ width: '100%' }}>
      {error && !editing && <Alert type="error" showIcon title={error} />}
    </Space>
  ) : undefined;

  return (
    <LedgerPageShell
      compact
      title="计收组织归属"
      data-testid="revenue-organizations-page"
      filters={
        <FilterForm<OrganizationFilters>
          key={ledger.params.toString()}
          items={filterItems}
          initialValues={filters}
          loading={items === null && !error}
          aria-label="组织归属筛选"
          onSearch={(next) =>
            setFilters({ keyword: next.keyword ?? '', status: next.status ?? '' })
          }
          onReset={() => setFilters({ keyword: '', status: '' })}
        />
      }
      feedback={feedback}
      pagination={pagination}
      toolbar={
        <Space orientation="vertical" size={4} style={{ width: '100%', minWidth: 0 }}>
          {ledger.tools()}
          <Typography.Title level={5} style={{ margin: 0, fontSize: 15 }}>
            具体组织归属映射{' '}
            <Typography.Text type="secondary" className="tabular-nums" style={{ fontSize: 13 }}>
              共 {filteredItems.length} 家组织
            </Typography.Text>
          </Typography.Title>
        </Space>
      }
      overlays={
        <FormModalShell
          values={editing}
          open={Boolean(editing)}
          title="配置归属省份"
          width={680}
          okText="保存"
          cancelText="取消"
          submitting={saving}
          onOk={() => void save()}
          onCancel={() => setEditing(null)}
          data-testid="revenue-organization-modal"
        >
          {editing && (
            <Form layout="vertical">
              {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
              <div className="overlay-pair">
                <Form.Item label="组织全称" style={{ marginBottom: 12 }}>
                  <Typography.Text strong>{editing.name}</Typography.Text>
                </Form.Item>
                <Form.Item label="归属省份" style={{ marginBottom: 0 }}>
                  <Select
                    aria-label={`${editing.name}的归属省份`}
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder="未分配"
                    disabled={saving}
                    value={editing.provinceId ?? undefined}
                    options={provinces.map((province) => ({
                      value: province.id,
                      label: province.name,
                    }))}
                    onChange={(next) => setEditing({ ...editing, provinceId: next ?? null })}
                  />
                </Form.Item>
              </div>
            </Form>
          )}
        </FormModalShell>
      }
    >
      <ManagementTable<OrganizationAssignment>
        scope="RevenueOrganizationsPage"
        sticky
        size="small"
        rowKey="key"
        aria-label="计收组织归属"
        loading={items === null && !error}
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{
          emptyText: (
            <EmptyState
              onReset={
                filters.keyword || filters.status
                  ? () => setFilters({ keyword: '', status: '' })
                  : undefined
              }
            />
          ),
        }}
      />
    </LedgerPageShell>
  );
}
