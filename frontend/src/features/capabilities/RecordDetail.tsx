import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { Button, Descriptions } from 'antd';
import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { CapabilityActions as LedgerDetailActions } from './CapabilityRoute';
import { PromoteLiveButton, PromoteLiveModal } from './PromoteLiveModal';

import { usePermissions } from '../../shared/auth/PermissionContext';

import { RecordEditor } from './RecordEditor';
import { TokenPanel } from './TokenPanel';
import { base, display, Entry, Kind, Reference, root, timestamp } from './intelligenceModel';
export function RecordDetail({ kind, reference }: { kind: Kind; reference: Reference }) {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission(`capability.${kind.replaceAll('-', '_')}:edit`);
  const { id } = useParams();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const [detailParams] = useSearchParams();
  const [promotion, setPromotion] = useState(false);
  const [edit, setEdit] = useState<Entry | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Entry>(root(kind), '/' + id, { signal }),
    [kind, id],
  );
  const result = useLiveQuery(load, '详情读取失败');
  const entry = result.data;
  return (
    <section className="tabular-nums">
      {promotion && entry && (
        <PromoteLiveModal
          entry={entry}
          onClose={() => setPromotion(false)}
          onSaved={(promotedId) => {
            void navigate(
              { pathname: base(kind), search: detailParams.toString() },
              { replace: true, state: { promotedId } },
            );
          }}
        />
      )}
      <LedgerDetailActions>
        {kind === 'agents-development' && entry && !edit && (
          <PromoteLiveButton entry={entry} onClick={() => setPromotion(true)} />
        )}
        {canEdit && entry && !edit && <Button onClick={() => setEdit(entry)}>编辑</Button>}
      </LedgerDetailActions>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0,1fr)' }}>
        {result.error && <Feedback tone="error">{result.error}</Feedback>}
        {!entry && result.busy && <Loading />}
        {entry && (
          <>
            <section className="panel ledger-detail">
              {!edit && (
                <div className="page-heading">
                  <h2>基本信息</h2>
                </div>
              )}
              {edit ? (
                <RecordEditor
                  kind={kind}
                  reference={reference}
                  entry={edit}
                  inline
                  onClose={() => setEdit(null)}
                  onSaved={() => {
                    setEdit(null);
                    ledgerSaved();
                    void result.refresh();
                  }}
                />
              ) : (
                <Descriptions
                  size="small"
                  column={2}
                  styles={{ content: { overflowWrap: 'anywhere' } }}
                >
                  {reference.fields.map((field) => (
                    <Descriptions.Item
                      key={field}
                      span={
                        ['智能体功能简述', '智能体包含组件情况', '部署地点'].includes(field)
                          ? 2
                          : undefined
                      }
                      label={<> {field}</>}
                    >
                      {display(field, entry.fields[field])}
                    </Descriptions.Item>
                  ))}
                  <Descriptions.Item label={<> 更新时间（北京时间）</>}>
                    {timestamp(entry.updatedAt)}
                  </Descriptions.Item>
                </Descriptions>
              )}
            </section>
            {kind === 'agents-live' && !edit && (
              <TokenPanel agent={entry.id} onUpdated={result.refresh} />
            )}
          </>
        )}
      </div>
    </section>
  );
}
