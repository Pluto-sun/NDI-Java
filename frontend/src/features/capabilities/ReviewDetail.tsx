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
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.agent_reviews:edit');
  const canDelete = hasPermission('capability.agent_reviews:delete');
  const canInitiate = hasPermission('approval.agent_review:initiate');
  const canApprove = hasPermission('approval.agent_review:approve');
  const [deleting, setDeleting] = useState(false);
  const load = useCallback((signal: AbortSignal) => api<View>('/' + id, { signal }), [id]);
  const result = useLiveQuery(load, '评审记录加载失败');
  const [editing, setEditing] = useState(false),
    [action, setAction] = useState<'submit' | 'review' | 'return' | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const v = result.data,
    e = v?.entry;
  const back = new URLSearchParams(location.search).get('from') ?? location.state?.listSearch ?? '';
  return (
    <section className="ledger-detail-page agent-review-detail">
      <LedgerDetailActions>
        {canEdit && v?.canEdit && !editing && (
          <Button onClick={() => setEditing(true)}>编辑申请</Button>
        )}
        {canInitiate && e && ['DRAFT', 'RETURNED'].includes(e.status) && !editing && (
          <Button type="primary" onClick={() => setAction('submit')}>
            提交评审
          </Button>
        )}
        {canDelete && e?.canDeleteDraft && !editing && (
          <Button htmlType="button" danger onClick={() => setDeleting(true)}>
            删除草稿
          </Button>
        )}
        {canApprove && v?.canReview && (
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
          {e && <span className="status-tag">{states[e.status]}</span>}
        </div>
        {(result.error || error) && <Feedback tone="error">{result.error || error}</Feedback>}
        {notice && <Feedback tone="success">{notice}</Feedback>}
        {!v && <Loading />}
        {v && (
          <>
            <section className="panel">
              <h2>申请信息</h2>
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
                    setNotice('申请草稿已保存');
                    await result.refresh();
                  }}
                />
              ) : (
                <Descriptions
                  bordered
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
                  bordered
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
            void navigate({ pathname: base, search: back || '?view=DRAFT' }, { replace: true });
          }}
        />
      )}
      {action &&
        v &&
        (action === 'submit' ? (
          <AppModal
            open
            footer={null}
            width={960}
            title="确认提交评审"
            submitting={busy}
            onCancel={() => setAction(null)}
          >
            <p>提交后申请和材料将锁定，等待数智评审。无需材料也可提交。</p>
            <Button
              type="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  await api('/' + id + '/submit', {
                    method: 'POST',
                    ...jsonBody({ version: v.entry.version }),
                  });
                  setAction(null);
                  setNotice('已提交数智评审');
                  refreshNotificationCounts();
                  await result.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : '提交失败');
                  setAction(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              确认提交
            </Button>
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
              setNotice(action === 'review' ? '评审已完成' : '已退回修改');
              refreshNotificationCounts();
              await result.refresh();
            }}
          />
        ))}
    </section>
  );
}
