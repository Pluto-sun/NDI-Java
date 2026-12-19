import { Button, Descriptions } from 'antd';
import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { CapabilityActions as LedgerDetailActions } from './CapabilityRoute';
import { GewuDeviceDetails } from './GewuDeviceDetails';

import { usePermissions } from '../../shared/auth/PermissionContext';

import { DeploymentEditor } from './DeploymentEditor';
import { api, Deployment, optional, primary, Reference } from './deploymentModel';
export function GewuDeploymentDetailPage() {
  const { hasPermission } = usePermissions();
  const { id = '' } = useParams();
  const [editing, setEditing] = useState<Deployment | null>(null);
  const load = useCallback((signal: AbortSignal) => api<Deployment>(`/${id}`, { signal }), [id]);
  const loadReference = useCallback(
    (signal: AbortSignal) => api<Reference>('/reference-data', { signal }),
    [],
  );
  const result = useLiveQuery(load, '部署详情加载失败');
  const reference = useLiveQuery(loadReference, '组织目录加载失败');
  const item = result.data;
  return (
    <section className="tabular-nums">
      <LedgerDetailActions>
        {item && reference.data && !editing && hasPermission('capability.gewu:edit') && (
          <Button onClick={() => setEditing(item)}>编辑</Button>
        )}
      </LedgerDetailActions>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0,1fr)' }}>
        {(result.error || reference.error) && (
          <Feedback tone="error">{result.error || reference.error}</Feedback>
        )}
        {!item && result.busy && <Loading />}
        {item && (
          <section className="panel ledger-detail">
            <div className="page-heading">
              <h2>{editing ? '编辑格物部署' : '部署信息'}</h2>
            </div>
            {editing && reference.data ? (
              <DeploymentEditor
                reference={reference.data}
                item={editing}
                inline
                onClose={() => setEditing(null)}
                onSaved={() => {
                  setEditing(null);
                  void result.refresh();
                }}
              />
            ) : (
              <Descriptions
                bordered
                size="small"
                column={2}
                styles={{ content: { overflowWrap: 'anywhere' } }}
              >
                {[...primary, ...optional].map((field) => (
                  <Descriptions.Item
                    key={field}
                    span={field === '备注' ? 2 : undefined}
                    label={<> {field}</>}
                  >
                    {item.fields[field] || '—'}
                  </Descriptions.Item>
                ))}
              </Descriptions>
            )}
          </section>
        )}
        {item && hasPermission('capability.gewu_devices:view') && (
          <GewuDeviceDetails parent={item.id} />
        )}
      </div>
    </section>
  );
}
