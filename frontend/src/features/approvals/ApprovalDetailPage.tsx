import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { ConversionFacts } from './ConversionFacts';
import { useFeedback } from '../../shared/ui/feedbackService';
import {
  StatusTag,
  statusTone,
  OverlayActions,
  DetailDrawerShell,
} from '../../shared/ui/OverlayShell';
import { Alert, Button, Table } from 'antd';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { useLedgerRouteClose } from '../../shared/ui/LedgerRouteModal';
import { ApprovalFacts } from './ApprovalFacts';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ApprovalDecisionDialog,
  ApprovalOpinionField,
} from '../../shared/approval/ApprovalDecisionDialog';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { projectsApi } from '../../shared/projects/api';
import { changeFieldLabels, changeValue } from '../../shared/projects/majorChangeFields';
import { openProjectDocument } from '../../shared/projects/openDocument';
import type {
  ApprovalSummary,
  ProjectDocument,
  ProjectUser,
  ReferenceData,
} from '../../shared/types';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';

import { statusLabels, title } from './approvalLabels';
export function ApprovalDetailPage({
  me,
  reference,
}: {
  me: ProjectUser;
  reference: ReferenceData;
}) {
  const { hasPermission } = usePermissions();
  const ledgerSaved = useLedgerSaved();
  const close = useLedgerRouteClose();
  const { id } = useParams();
  const [item, setItem] = useState<ApprovalSummary | null>(null);
  const [opinion, setOpinion] = useState('');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [evidence, setEvidence] = useState<ProjectDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { success } = useFeedback();

  const loadRevision = useRef(0);
  const load = useCallback(async () => {
    if (!id) return;
    const revision = ++loadRevision.current;
    setError('');
    try {
      const request = await projectsApi.approval(id);
      if (revision !== loadRevision.current) return;
      setItem(request);
      if (request.evidenceDocumentId) {
        const files = await projectsApi.documents(request.projectId);
        if (revision === loadRevision.current)
          setEvidence(files.find((file) => file.id === request.evidenceDocumentId) ?? null);
      }
    } catch (cause) {
      if (revision === loadRevision.current)
        setError(cause instanceof Error ? cause.message : '申请加载失败');
    }
  }, [id]);
  useEffect(() => {
    void load();
    return () => {
      loadRevision.current += 1;
    };
  }, [load]);

  const retiredStage =
    item?.status === 'PENDING' &&
    (item.targetStageCode === 'SIGNED' || item.targetStageCode === 'COLLECTION');

  async function decide(approved: boolean) {
    if (approved && retiredStage) return;
    if (!id) return;
    // 用户决策后，初始化请求不得覆盖校验提示或审批结果。
    loadRevision.current += 1;
    if (!approved && !opinion.trim()) {
      setError('驳回必须填写审核意见。');
      return;
    }
    setBusy(true);
    setError('');

    try {
      const result = await projectsApi.decide(id, approved, opinion.trim());
      setItem(result);
      ledgerSaved();
      refreshNotificationCounts();
      success(approved ? '审批已通过，项目正式数据已更新。' : '申请已驳回，项目正式数据未变化。');
    } catch (cause) {
      await load();
      setError(cause instanceof Error ? cause.message : '审批失败，请刷新申请后重试');
    } finally {
      setBusy(false);
    }
  }

  async function openEvidence() {
    if (!item || !evidence) return;
    try {
      await openProjectDocument(item.projectId, evidence.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '材料打开失败');
    }
  }

  async function withdraw() {
    if (!id || busy || item?.status !== 'PENDING') return;
    loadRevision.current += 1;
    setBusy(true);
    setError('');
    try {
      const result = await projectsApi.withdraw(id);
      setItem((current) =>
        current
          ? { ...current, status: result.status, decidedAt: result.decidedAt, canReview: false }
          : null,
      );
      success('申请已撤销。');
      setWithdrawOpen(false);
      ledgerSaved();
      refreshNotificationCounts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '撤销失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DetailDrawerShell open title="审批详情" size={860} onClose={close ?? undefined}>
      {error && <Feedback tone="error">{error}</Feedback>}

      {!item && !error && <Loading />}
      {item && (
        <div className="panel approval-detail">
          {retiredStage && (
            <Alert
              showIcon
              type="warning"
              title="原签约流程已停用，请驳回或撤销申请，通过转正式项目重提。"
            />
          )}
          <div className="approval-header">
            <div>
              <span className="eyebrow">
                {String(item.requestType) === 'CONVERSION'
                  ? '转正式项目'
                  : item.requestType === 'STAGE_ADVANCEMENT'
                    ? '阶段推进'
                    : '重大变更'}
              </span>
              <h2 aria-label="申请详情" className="title-with-tip">
                {title(item, reference)}
                <InfoTooltip
                  content="审批通过前不更改项目正式数据。"
                  label="审批生效说明"
                  align="left"
                />
              </h2>
            </div>
            <StatusTag tone={statusTone(item.status)}>{statusLabels[item.status]}</StatusTag>
          </div>
          <ConversionFacts item={item} />
          <ApprovalFacts
            item={item}
            evidence={evidence}
            openEvidence={openEvidence}
            status={statusLabels[item.status]}
          />
          {!!item.fieldChanges?.length && (
            <div className="table-scroll" data-testid="approvals-field-changes-table">
              <Table
                aria-label="重大变更字段对照"
                size="small"
                style={{ minHeight: 120, fontVariantNumeric: 'tabular-nums' }}
                pagination={false}
                tableLayout="fixed"
                scroll={{ x: 720 }}
                locale={{ emptyText: '暂无数据' }}
                rowKey={(field) => field.fieldCode}
                dataSource={item.fieldChanges}
                columns={[
                  {
                    title: '变更字段',
                    key: '变更字段',
                    width: 144,
                    render: (_, field) => <>{changeFieldLabels[field.fieldCode]}</>,
                  },
                  {
                    title: '提交时原值',
                    key: '提交时原值',
                    render: (_, field) => (
                      <>{changeValue(field.fieldCode, field.originalValue, reference)}</>
                    ),
                  },
                  {
                    title: '申请目标值',
                    key: '申请目标值',
                    render: (_, field) => (
                      <>{changeValue(field.fieldCode, field.proposedValue, reference)}</>
                    ),
                  },
                ]}
              />
            </div>
          )}
          {item.status === 'PENDING' && item.canReview && (
            <form
              id="approval-detail-page"
              className="request-form"
              onSubmit={(event) => {
                event.preventDefault();
                void decide(true);
              }}
            >
              <ApprovalOpinionField
                label="审核意见（通过时可选，驳回时必填）"
                value={opinion}
                onChange={setOpinion}
              />
              <OverlayActions values={opinion} busy={busy}>
                <Button
                  data-testid="approval-detail-reject-btn"
                  htmlType="button"
                  disabled={busy}
                  onClick={() => void decide(false)}
                >
                  驳回申请
                </Button>
                <Button
                  data-testid="approval-detail-approve-btn"
                  form="approval-detail-page"
                  htmlType="submit"
                  type="primary"
                  disabled={retiredStage || busy || (!!item.evidenceDocumentId && !evidence)}
                >
                  {busy ? '处理中…' : '审批通过'}
                </Button>
              </OverlayActions>
            </form>
          )}
          {item.status === 'PENDING' &&
            item.initiatorId === me.id &&
            hasPermission('opportunities:edit') && (
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  justifyContent: 'flex-end',
                  marginBlock: 12,
                }}
              >
                <Button
                  data-testid="approval-detail-withdraw-btn"
                  htmlType="button"
                  disabled={busy}
                  onClick={() => setWithdrawOpen(true)}
                >
                  撤销申请
                </Button>
              </div>
            )}
          {withdrawOpen && (
            <ApprovalDecisionDialog
              title="撤销审批申请"
              heading="确认撤销这条待审申请？"
              description="撤销后不能继续审批，申请记录仍会保留。如需再次申请，请新建申请。"
              busy={busy}
              error={error}
              onClose={() => setWithdrawOpen(false)}
              onConfirm={withdraw}
              cancelLabel="保留申请"
              confirmLabel="确认撤销"
            />
          )}
        </div>
      )}
    </DetailDrawerShell>
  );
}
