import { useFeedback, confirmDanger } from '../../shared/ui/feedbackService';
import { Button, Descriptions, Table } from 'antd';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { jsonBody, requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { AppModal } from '../../shared/ui/AppModal';
import { FilterForm } from '../../shared/ui/FilterForm';
import { TableActionCell } from '../../shared/ui/TableActionCell';

import { Feedback, Loading } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { ListPagination } from '../../shared/ui/ListPagination';
import { MonthPicker } from '../../shared/ui/MonthPicker';

import { DeviceEditor } from './DeviceEditor';
import { DeviceFiles } from './DeviceFiles';
import { Device, deviceFields, Listing } from './deviceModel';
export function GewuDeviceDetails({ parent }: { parent: string }) {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.gewu_devices:edit');
  const canDelete = hasPermission('capability.gewu_devices:delete');
  const root = `/api/v1/capability/gewu-deployments/${parent}/devices`;
  const [params, setParams] = useSearchParams();
  const month = params.get('deviceMonth') ?? '',
    page = Number(params.get('devicePage') ?? 0);
  const { success } = useFeedback();
  const [filter, setFilter] = useState(month),
    [editing, setEditing] = useState<Device | null | undefined>(),
    [deleting, setDeleting] = useState<Device | null>(null),
    [viewing, setViewing] = useState<Device | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const load = useCallback(
    (signal: AbortSignal) =>
      requestAt<Listing>(root, '?' + new URLSearchParams({ month, page: String(page) }), {
        signal,
      }),
    [root, month, page],
  );
  const result = useLiveQuery(load, '设备明细加载失败');
  const newDevice = params.get('device') === 'new';
  function closeEditor() {
    setEditing(undefined);
    if (newDevice) {
      const next = new URLSearchParams(params);
      next.delete('device');
      setParams(next, { replace: true });
    }
  }
  const update = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  return (
    <section className="panel device-detail-panel">
      <div className="panel-top">
        <h2 className="title-with-tip">
          设备明细
          <InfoTooltip content="独立登记每月设备，不回写部署汇总。" label="设备明细登记说明" />
        </h2>
        {canEdit && result.data?.canMaintain && (
          <Button type="primary" onClick={() => setEditing(null)}>
            新增明细
          </Button>
        )}
      </div>
      <FilterForm
        searchText="查询明细"
        loading={result.busy}
        items={[
          {
            type: 'custom',
            name: 'month',
            label: '统计月份',
            render: () => (
              <div>
                <MonthPicker value={filter} onChange={setFilter} aria-label="统计月份筛选" />
              </div>
            ),
          },
        ]}
        onSearch={() => update({ deviceMonth: filter, devicePage: '' })}
        onReset={() => {
          setFilter('');
          update({ deviceMonth: '', devicePage: '' });
        }}
      />
      {(result.error || error) && <Feedback tone="error">{result.error || error}</Feedback>}
      {result.busy && !result.data && <Loading />}
      <Table<Device>
        aria-label="格物设备明细"
        size="small"
        pagination={false}
        rowKey="id"
        dataSource={result.data?.items}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: '统计月份', dataIndex: 'month' },
          ...[
            '接入设备名称',
            '当月新增接入设备数量',
            '设备厂商名称',
            '设备是否可直接连网',
            '设备连网方式',
            '接入协议（平台侧）',
            '接入协议（设备侧）',
            '日均数据采集量（条）',
            '使用物模型名称',
          ].map((field, i) => ({
            title: [
              '接入设备名称',
              '当月新增数量',
              '设备厂商',
              '连网',
              '连网方式',
              '平台侧协议',
              '设备侧协议',
              '日均数据采集量',
              '物模型',
            ][i],
            key: field,
            ellipsis: true,
            width: 152,
            render: (_: unknown, d: Device) => d.fields[field] || '—',
          })),
          {
            title: '操作',
            key: 'actions',
            fixed: 'end',
            width:
              canEdit && result.data?.canMaintain
                ? canDelete && result.data?.canDelete
                  ? 148
                  : 116
                : canDelete && result.data?.canDelete
                  ? 116
                  : 72,
            render: (_, d) => (
              <TableActionCell
                items={[
                  { key: 'view', label: '查看', onClick: () => setViewing(d) },
                  {
                    key: 'edit',
                    label: '修改',
                    hidden: !(canEdit && result.data?.canMaintain),
                    onClick: () => setEditing(d),
                  },
                  {
                    key: 'delete',
                    label: '删除',
                    danger: true,
                    hidden: !(canDelete && result.data?.canDelete),
                    onClick: () => setDeleting(d),
                  },
                ]}
              />
            ),
          },
        ]}
      />
      {result.data && (
        <ListPagination
          label="设备明细"
          page={page}
          totalPages={result.data.totalPages}
          totalElements={result.data.totalElements}
          onPageChange={(p) => update({ devicePage: String(p) })}
        />
      )}
      {canEdit && result.data?.canMaintain && (editing !== undefined || newDevice) && (
        <DeviceEditor
          item={editing ?? null}
          onClose={closeEditor}
          save={async (input) => {
            await requestAt(root, editing ? '/' + editing.id : '', {
              method: editing ? 'PUT' : 'POST',
              ...jsonBody(editing ? { version: editing.version, device: input } : input),
            });
            closeEditor();
            await result.refresh();
          }}
        />
      )}
      {viewing && (
        <AppModal
          open
          footer={null}
          width={960}
          title="设备明细详情"
          onCancel={() => setViewing(null)}
        >
          <Descriptions
            bordered
            size="small"
            column={2}
            styles={{ content: { overflowWrap: 'anywhere' } }}
          >
            <Descriptions.Item label={<> 统计月份</>}> {viewing.month}</Descriptions.Item>
            {deviceFields.map((f) => (
              <Descriptions.Item
                key={f}
                span={f === '物模型 TDL' || f === '主要工艺' ? 2 : undefined}
                label={<> {f}</>}
              >
                {viewing.fields[f] || '—'}
              </Descriptions.Item>
            ))}
          </Descriptions>
          <DeviceFiles
            endpoint={root + '/' + viewing.id + '/files'}
            editable={canEdit && !!result.data?.canMaintain}
          />
        </AppModal>
      )}
      {deleting && (
        <AppModal
          open
          {...confirmDanger('确认删除设备明细')}
          submitting={busy}
          onCancel={() => setDeleting(null)}
          onOk={async () => {
            setBusy(true);
            setError('');
            try {
              await requestAt(root, `/${deleting.id}?version=${deleting.version}`, {
                method: 'DELETE',
              });
              setDeleting(null);
              success('设备明细已删除');
              await result.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : '删除失败');
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>确认删除 {deleting.fields['接入设备名称']} 及其附件？</p>
          {error && <Feedback tone="error">{error}</Feedback>}
        </AppModal>
      )}
    </section>
  );
}
export { DeviceEditor } from './DeviceEditor';
export { DeviceFiles } from './DeviceFiles';
export { deviceFields } from './deviceModel';
