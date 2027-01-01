import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { useFeedback } from '../../shared/ui/feedbackService';
import { StatusTag, statusTone } from '../../shared/ui/OverlayShell';
import { Button, Descriptions, Timeline } from 'antd';
import { useCallback, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { jsonBody } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { AppModal } from '../../shared/ui/AppModal';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { CapabilityActions as LedgerDetailActions } from './CapabilityRoute';
import { DraftDeleteDialog } from './ReviewDecision';

import { usePermissions } from '../../shared/auth/PermissionContext';
import { CapabilityAttachments } from './CapabilityAttachments';

import { ApplicationForm } from './ApplicationForm';
import { DecisionForm } from './ReviewDecision';
import {
  api,
  appFields,
  base,
  Reference,
  resultFields,
  root,
  states,
  timestamp,
  View,
} from './reviewModel';
export function ReviewDetail({ reference }: { reference: Reference }) {
  const { id = '' } = useParams();
  const location = useLocation();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.agent_reviews:edit');
  const canDelete = hasPermission('capability.agent_reviews:delete');
  const [deleting, setDeleting] = useState(false);
  const load = useCallback((signal: AbortSignal) => api<View>('/' + id, { signal }), [id]);
  const result = useLiveQuery(load, '评审记录加载失败');
  const { success } = useFeedback();
  const [editing, setEditing] = useState(false),
    [action, setAction] = useState<'submit' | 'review' | 'return' | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const v = result.data,
    e = v?.entry;
  const back = location.search;
  return (
    <section className="ledger-detail-page agent-review-detail">
      <LedgerDetailActions>
        {canEdit && v?.canEdit && !editing && (
          <Button onClick={() => setEditing(true)}>编辑申请</Button>
        )}
        {canEdit && e && ['DRAFT', 'RETURNED'].includes(e.status) && !editing && (
          <Button type="primary" onClick={() => setAction('submit')}>
            提交评审
          </Button>
        )}
        {canDelete && e?.canDeleteDraft && !editing && (
          <Button htmlType="button" danger onClick={() => setDeleting(true)}>
            删除草稿
          </Button>
        )}
        {v?.canReview && (
          <>
            <Button onClick={() => setAction('return')}>退回修改</Button>
            <Button type="primary" onClick={() => setAction('review')}>
              完成评审
            </Button>
          </>
        )}
      </LedgerDetailActions>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0,1fr)' }}>
        <div className="page-heading">
          <strong className="review-detail-title" title={e?.fields['智能体应用项目名称']}>
            {e?.fields['智能体应用项目名称'] || '评审申请'}
          </strong>
          {e && <StatusTag tone={statusTone(e.status)}>{states[e.status]}</StatusTag>}
        </div>
        {(result.error || error) && <Feedback tone="error">{result.error || error}</Feedback>}

        {!v && <Loading />}
        {v && (
          <>
            <section className="panel">
              {!editing && <h2>申请信息</h2>}
              {editing ? (
                <ApplicationForm
                  reference={reference}
                  entry={v.entry}
                  onCancel={() => setEditing(false)}
                  save={async (input) => {
                    await api('/' + id, {
                      method: 'PUT',
                      ...jsonBody({ version: v.entry.version, application: input }),
                    });
                    setEditing(false);
                    success('申请草稿已保存');
                    ledgerSaved();
                    await result.refresh();
                  }}
                />
              ) : (
                <Descriptions
                  size="small"
                  column={2}
                  styles={{ content: { overflowWrap: 'anywhere' } }}
                >
                  <Descriptions.Item label={<> 省分</>}>
                    {reference.provinces.find((p) => p.id === v.entry.provinceId)?.name ?? '—'}
                  </Descriptions.Item>
                  {appFields.map((k) => (
                    <Descriptions.Item
                      key={k}
                      span={k === '智能体应用项目名称' || k === '最终客户名称' ? 2 : undefined}
                      label={<> {k}</>}
                    >
                      {v.entry.fields[k] || '—'}
                    </Descriptions.Item>
                  ))}
                  <Descriptions.Item label={<> 评审材料是否提交</>}>
                    {v.materialSubmitted ? '是' : '否'}
                  </Descriptions.Item>
                  <Descriptions.Item label={<> 创建时间</>}>
                    {timestamp(v.entry.createdAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label={<> 更新时间</>}>
                    {timestamp(v.entry.updatedAt)}
                  </Descriptions.Item>
                </Descriptions>
              )}
            </section>
            {v.entry.status === 'REVIEWED' && (
              <section className="panel">
                <h2>正式评审结果</h2>
                {v.entry.historicalImport && (
                  <p className="subtle">历史导入结果，未虚构业务评审人。</p>
                )}
                <Descriptions
                  size="small"
                  column={2}
                  styles={{ content: { overflowWrap: 'anywhere' } }}
                >
                  {resultFields.map((k) => (
                    <Descriptions.Item
                      key={k}
                      span={k === '评审说明' ? 2 : undefined}
                      label={<> {k}</>}
                    >
                      {v.entry.result[k] || '—'}
                    </Descriptions.Item>
                  ))}
                </Descriptions>
              </section>
            )}
            <section className="panel">
              <CapabilityAttachments
                endpoint={root + '/' + id + '/materials'}
                files={v.materials}
                editable={canEdit && v.canEdit}
                refresh={result.refresh}
                label="评审材料"
              />
            </section>
            <section className="panel">
              <h2>操作历史</h2>
              <Timeline
                items={v.history.map((h) => ({
                  content: (
                    <>
                      <strong>
                        {(
                          {
                            DRAFT_CREATED: '创建草稿',
                            APPLICATION_UPDATED: '更新申请',
                            SUBMITTED: '提交评审',
                            RETURNED: '退回修改',
                            WITHDRAWN: '已撤销',
                            REVIEWED: '完成评审',
                            HISTORICAL_IMPORTED: '历史导入',
                            MATERIAL_UPLOADED: '上传材料',
                            MATERIAL_REMOVED: '删除材料',
                          } as Record<string, string>
                        )[h.action] ?? h.action}
                      </strong>
                      <time>{String(h.created_at).replace('T', ' ')}</time>
                      {h.action === 'RETURNED' && (
                        <p>
                          {typeof h.detail === 'string'
                            ? JSON.parse(h.detail).reason
                            : (h.detail as { reason: string }).reason}
                        </p>
                      )}
                    </>
                  ),
                }))}
              />
            </section>
          </>
        )}
      </div>
      {deleting && e && (
        <DraftDeleteDialog
          entry={e}
          close={() => setDeleting(false)}
          deleted={() => {
            refreshNotificationCounts();
            ledgerSaved();
            void navigate({ pathname: base, search: back || '?view=DRAFT' }, { replace: true });
          }}
        />
      )}
      {action &&
        v &&
        (action === 'submit' ? (
          <AppModal
            open
            title="确认提交评审"
            okText="确认提交"
            submitting={busy}
            onCancel={() => setAction(null)}
            onOk={async () => {
              setBusy(true);
              setError('');
              try {
                await api('/' + id + '/submit', {
                  method: 'POST',
                  ...jsonBody({ version: v.entry.version }),
                });
                setAction(null);
                success('已提交数智评审');
                refreshNotificationCounts();
                ledgerSaved();
                await result.refresh();
              } catch (e) {
                setError(e instanceof Error ? e.message : '提交失败');
              } finally {
                setBusy(false);
              }
            }}
          >
            <p>提交后申请和材料将锁定，等待数智评审。无需材料也可提交。</p>
            {error && <Feedback tone="error">{error}</Feedback>}
          </AppModal>
        ) : (
          <DecisionForm
            action={action}
            requestedAmount={v.entry.fields['申请认定金额（万元）']}
            close={() => setAction(null)}
            save={async (data) => {
              await api('/' + id + '/' + action, {
                method: 'POST',
                ...jsonBody({ version: v.entry.version, ...data }),
              });
              setAction(null);
              success(action === 'review' ? '评审已完成' : '已退回修改');
              refreshNotificationCounts();
              ledgerSaved();
              await result.refresh();
            }}
          />
        ))}
    </section>
  );
}
