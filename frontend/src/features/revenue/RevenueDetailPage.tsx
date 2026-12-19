import { Alert, Button, Card, Descriptions, Space, Tabs, Tag, Typography } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ApprovalDecisionDialog } from '../../shared/approval/ApprovalDecisionDialog';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import type { ProjectUser } from '../../shared/types';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { dateTime } from '../../shared/ui/format';
import { useLedgerRouteClose } from '../../shared/ui/LedgerRouteModal';
import {
  revenueApi,
  stateLabels,
  type Approval,
  type Entry,
  type History,
  type Reference,
} from './api';
import { RecognitionFormModal } from './components/RecognitionFormModal';
import { REVENUE_STATE_TAG_COLORS } from './components/RevenueColumns';
import {
  detailText,
  RecognitionDescriptions,
  RevenueHistorySection,
  RevenueRequestsSection,
} from './components/RevenueDetailSections';
import { RevenueSourceForm, type SourcePermissions } from './RevenueSourceForm';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '操作失败，请稍后重试';

const longRevenueFields = new Set(['项目名称', '合同名称', '产品名称', '客户名称', '自然客户名称']);

export function RevenueDetailPage({ me }: { me: ProjectUser }) {
  const { hasPermission } = usePermissions();
  const canApprove = hasPermission('approval.revenue_recognition:approve');
  const canInitiate = hasPermission('approval.revenue_recognition:initiate');
  const canEdit = hasPermission('revenue:edit');

  const { id = '' } = useParams();
  const navigate = useNavigate();
  const routeClose = useLedgerRouteClose();

  const [entry, setEntry] = useState<Entry | null>(null);
  const [reference, setReference] = useState<Reference | null>(null);
  const [requests, setRequests] = useState<Approval[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [sourcePermissions, setSourcePermissions] = useState<SourcePermissions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [sourceEditing, setSourceEditing] = useState(false);
  const [decision, setDecision] = useState<{ request: Approval; kind: string } | null>(null);
  const [opinion, setOpinion] = useState('');
  const [busy, setBusy] = useState(false);
  const loadRevision = useRef(0);

  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    setLoading(true);
    try {
      const [e, r, a, h, sourceRights] = await Promise.all([
        revenueApi.detail(id),
        revenueApi.reference(),
        revenueApi.requests(id),
        revenueApi.history(id),
        revenueApi.sourcePermissions(id),
      ]);
      if (loadRevision.current !== revision) return;
      setEntry(e);
      setReference(r);
      setRequests(a);
      setHistory(h);
      setSourcePermissions(sourceRights);
      setError('');
    } finally {
      if (loadRevision.current === revision) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setEntry(null);
    void load().catch((cause) => setError(errorMessage(cause)));
    return () => {
      loadRevision.current += 1;
    };
  }, [load]);

  async function decide() {
    if (!entry || !decision) return;
    setBusy(true);
    try {
      await revenueApi.decide(entry, decision.request, decision.kind, opinion);
      setDecision(null);
      setNotice('审批操作已完成');
      refreshNotificationCounts();
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const handleClose = () => {
    if (routeClose) routeClose();
    else void navigate('/revenue', { replace: true });
  };

  const openDecision = (request: Approval, kind: string) => {
    setError('');
    setOpinion('');
    setDecision({ request, kind });
  };

  const decisionSubject =
    decision?.request.requestType === 'SOURCE_CHANGE' ? '计收来源修改申请' : '计收认定申请';

  const drawerTitle = entry ? (
    <Space orientation="horizontal" size={8} wrap>
      <Typography.Text strong ellipsis={{ tooltip: true }} style={{ maxWidth: 420, fontSize: 15 }}>
        {entry.source['项目名称'] || entry.contractNo || '计收详情'}
      </Typography.Text>
      <Tag
        color={REVENUE_STATE_TAG_COLORS[entry.state] ?? 'default'}
        style={{ marginInlineEnd: 0 }}
      >
        {stateLabels[entry.state] ?? entry.state}
      </Tag>
      <Typography.Text type="secondary" className="tabular-nums" style={{ fontSize: 12 }}>
        月账期 {entry.month}
      </Typography.Text>
    </Space>
  ) : (
    '计收详情'
  );

  const drawerExtra = (
    <Space orientation="horizontal" size={8}>
      {canEdit && sourcePermissions?.canEdit && !sourceEditing && (
        <Button
          size="small"
          onClick={() => {
            setNotice('');
            setSourceEditing(true);
          }}
        >
          修改来源信息
        </Button>
      )}
      {canInitiate && entry?.canRecognize && !sourceEditing && (
        <Button size="small" type="primary" onClick={() => setEditing(true)}>
          {entry.recognition ? '修改认定' : '首次认定'}
        </Button>
      )}
    </Space>
  );

  return (
    <DetailDrawer
      open
      size={920}
      title={drawerTitle}
      extra={drawerExtra}
      loading={loading && !entry}
      onClose={handleClose}
      data-testid="revenue-detail-drawer"
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        {error && !decision && <Alert type="error" showIcon title={error} />}
        {notice && <Alert type="success" showIcon title={notice} />}

        {entry && reference && (
          <>
            <Tabs
              defaultActiveKey="overview"
              items={[
                {
                  key: 'overview',
                  label: '来源与认定',
                  children: (
                    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                      <Card
                        size="small"
                        variant="outlined"
                        title={sourceEditing ? '修改来源信息' : '来源信息'}
                        extra={
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            金额单位：元
                          </Typography.Text>
                        }
                      >
                        {sourceEditing && sourcePermissions ? (
                          <RevenueSourceForm
                            inline
                            entry={entry}
                            reference={reference}
                            permissions={sourcePermissions}
                            onClose={() => setSourceEditing(false)}
                            onSaved={(saved) => {
                              setSourceEditing(false);
                              setNotice(
                                sourcePermissions.approvalRequired
                                  ? saved.pendingRequestId
                                    ? '来源修改申请已提交'
                                    : '来源信息未发生变化'
                                  : '来源信息已保存',
                              );
                              void load().catch((cause) => setError(errorMessage(cause)));
                            }}
                          />
                        ) : (
                          <Descriptions
                            size="small"
                            bordered
                            column={2}
                            items={reference.fields.map((field) => {
                              const text = detailText(entry.source[field]);
                              const full = longRevenueFields.has(field) || text.length > 28;
                              return {
                                key: field,
                                label: field,
                                span: full ? 2 : 1,
                                children: text,
                              };
                            })}
                          />
                        )}
                      </Card>

                      <Card
                        size="small"
                        variant="outlined"
                        title={
                          <span role="heading" aria-level={3}>
                            当前生效认定
                          </span>
                        }
                        extra={
                          entry.recognizedAt ? (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              生效时间：{dateTime(entry.recognizedAt)}
                            </Typography.Text>
                          ) : undefined
                        }
                      >
                        <RecognitionDescriptions value={entry.recognition} reference={reference} />
                      </Card>
                    </Space>
                  ),
                },
                {
                  key: 'requests',
                  label: `审核申请（${requests.length}）`,
                  children: (
                    <RevenueRequestsSection
                      requests={requests}
                      reference={reference}
                      currentUserId={me.id}
                      canApprove={canApprove}
                      onOpenDecision={openDecision}
                    />
                  ),
                },
                {
                  key: 'history',
                  label: `认定修改历史（${history.length}）`,
                  children: <RevenueHistorySection history={history} reference={reference} />,
                },
              ]}
            />

            {editing && (
              <RecognitionFormModal
                entry={entry}
                reference={reference}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  setNotice('认定申请已提交');
                  void load().catch((cause) => setError(errorMessage(cause)));
                }}
              />
            )}

            {decision && (
              <ApprovalDecisionDialog
                title={
                  decision.kind === 'WITHDRAWN'
                    ? `撤销${decisionSubject}`
                    : decision.kind === 'APPROVED'
                      ? `通过${decisionSubject}`
                      : `驳回${decisionSubject}`
                }
                description={
                  decision.request.requestType === 'SOURCE_CHANGE'
                    ? '审核通过后替换来源信息，生效认定信息保持原值。'
                    : '待审值只有审核通过后才会替换当前认定结果。'
                }
                busy={busy}
                error={error}
                onClose={() => setDecision(null)}
                onConfirm={decide}
                opinion={{
                  value: opinion,
                  onChange: setOpinion,
                  required: decision.kind === 'REJECTED',
                }}
              />
            )}
          </>
        )}
      </Space>
    </DetailDrawer>
  );
}
