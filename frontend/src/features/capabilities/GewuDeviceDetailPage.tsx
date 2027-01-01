import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { Button, Descriptions } from 'antd';
import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { jsonBody, requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { Feedback } from '../../shared/ui/Feedback';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { CapabilityActions as LedgerDetailActions } from './CapabilityRoute';
import { Device, Reference, root } from './deviceListModel';
import { DeviceEditor } from './DeviceEditor';
import { DeviceFiles } from './DeviceFiles';
import { deviceFields } from './deviceModel';
export function GewuDeviceDetailPage() {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.gewu_devices:edit');
  const canDelete = hasPermission('capability.gewu_devices:delete');
  const { id } = useParams();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const listPath = '/capability/gewu-devices';
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([
        requestAt<{
          device: Device;
          parentFields: Record<string, string>;
          canMaintain: boolean;
          canDelete: boolean;
        }>(root, '/' + id, { signal }),
        requestAt<Reference>(root, '/reference-data', { signal }),
      ]),
    [id],
  );
  const result = useLiveQuery(load, '设备详情加载失败'),
    [editing, setEditing] = useState(false);
  const item = result.data?.[0].device;
  const deletion = useBatchDelete(
    canDelete && !!result.data?.[0].canDelete,
    'GEWU_DEVICE',
    id ?? '',
    item ? [item] : [],
    () => {
      ledgerSaved();
      return navigate({ pathname: listPath, search: params.toString() }, { replace: true });
    },
    true,
  );
  return (
    <section className="tabular-nums">
      {!editing && (
        <LedgerDetailActions>
          {canDelete && result.data?.[0].canDelete && item && (
            <Button danger onClick={() => deletion.deleteOne(item)}>
              删除明细
            </Button>
          )}
          {canEdit && result.data?.[0].canMaintain && item && (
            <Button type="primary" onClick={() => setEditing(true)}>
              编辑明细
            </Button>
          )}
        </LedgerDetailActions>
      )}
      {deletion.toolbar}
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0,1fr)' }}>
        {result.error && <Feedback tone="error">{result.error}</Feedback>}
        {item && !editing && (
          <section className="panel">
            <h2>{item.fields['接入设备名称']}</h2>
            <Descriptions
              size="small"
              column={2}
              styles={{ content: { overflowWrap: 'anywhere' } }}
            >
              {['接口人', '所属省分', '所属地市', '客户名称', '项目名称', '所属行业'].map((k) => (
                <Descriptions.Item key={k} label={<> {k}</>}>
                  {result.data![0].parentFields[k] || '—'}
                </Descriptions.Item>
              ))}
              <Descriptions.Item label={<> 统计月份</>}> {item.month}</Descriptions.Item>
              {deviceFields.map((f) => (
                <Descriptions.Item
                  key={f}
                  span={f === '物模型 TDL' || f === '主要工艺' ? 2 : undefined}
                  label={<> {f}</>}
                >
                  {item.fields[f] || '—'}
                </Descriptions.Item>
              ))}
            </Descriptions>
            <DeviceFiles
              endpoint={`/api/v1/capability/gewu-deployments/${item.deploymentId}/devices/${item.id}/files`}
              editable={canEdit && !!result.data?.[0].canMaintain}
            />
          </section>
        )}
        {editing && item && (
          <DeviceEditor
            item={item}
            onClose={() => setEditing(false)}
            save={async (input) => {
              await requestAt(
                `/api/v1/capability/gewu-deployments/${item.deploymentId}/devices`,
                '/' + item.id,
                { method: 'PUT', ...jsonBody({ version: item.version, device: input }) },
              );
              setEditing(false);
              ledgerSaved();
              await result.refresh();
            }}
          />
        )}
      </div>
    </section>
  );
}
