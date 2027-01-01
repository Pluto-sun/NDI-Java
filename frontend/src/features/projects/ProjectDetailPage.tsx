import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { ConvertToFormalProjectModal } from './ConvertToFormalProjectModal';
import { CopyOutlined } from '@ant-design/icons';
import { projectStageLabel } from '../../shared/projects/stageMeta';
import { Alert, Button, Space, Tabs, Typography, theme } from 'antd';
import { useState, useRef, useId } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import {
  DetailDrawerShell,
  FormFooter,
  StatusTag,
  statusTone,
  useDirtyFormGuard,
} from '../../shared/ui/OverlayShell';
import { ProjectProfileForm } from './ProjectProfileForm';
import { useLedgerRouteClose } from '../../shared/ui/LedgerRouteModal';

import { ProjectOverviewTab } from './components/ProjectOverviewTab';
import { ProjectProgressTab } from './components/ProjectProgressTab';
import { useProjectDetail } from './hooks/useProjectDetail';
import { ProjectDocuments } from './ProjectDocuments';
import { ProjectHistory } from './ProjectHistory';
import { ProjectInactivityAuditPanel } from '../../shared/projects/ProjectInactivityAuditPanel';
import { ProjectOperationAuditPanel } from './ProjectOperationAuditPanel';
import { ProjectRequests } from './ProjectRequests';
import type { ProjectUser, ReferenceData } from '../../shared/projects/types';

export function ProjectDetailPage({
  reference,
  me,
}: {
  reference: ReferenceData;
  me: ProjectUser;
}) {
  const { id } = useParams();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const routeClose = useLedgerRouteClose();
  const { hasPermission } = usePermissions();

  const [pageActions, setPageActions] = useState<HTMLDivElement | null>(null);
  const [documentsVersion, setDocumentsVersion] = useState(0);
  const model = useProjectDetail(id);

  const location = useLocation();
  const [editingId, setEditingId] = useState<string | undefined>(() =>
    location.state?.editOpportunity ? id : undefined,
  );
  const [converting, setConverting] = useState(false);
  const [profileDirty, setProfileDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancelEdit = useRef<(() => void) | null>(null);
  const formId = useId();
  const { token } = theme.useToken();
  const detail = model.detail;
  const stageLabel = (code: string) => projectStageLabel(code, reference.stages);

  const canCollaborate = !!detail?.canCollaborate && hasPermission('opportunities:edit');
  const canProgress = canCollaborate && detail?.currentStageCode !== 'TERMINATED';
  const canEditProfile =
    !!detail?.canEditProfile &&
    hasPermission('opportunities:edit') &&
    detail?.currentStageCode !== 'TERMINATED';
  const editing = canEditProfile && !!detail && editingId === detail.id;
  const cancel = () => cancelEdit.current?.();
  const canShowRequests = hasPermission('opportunities:edit');

  const handleClose = () => {
    if (routeClose) {
      routeClose();
    } else {
      void navigate('/opportunities', { replace: true });
    }
  };

  const progressId = useId();
  const [activeTab, setActiveTab] = useState('overview');
  const hasDraft = model.dirty;
  const closeDrawer = useDirtyFormGuard(hasDraft, model.saving, handleClose);
  const cancelProgress = useDirtyFormGuard(hasDraft, model.saving, model.cancelCorrect, false);
  const drawerTitle = detail ? (
    <Space orientation="horizontal" size={8} wrap>
      <Typography.Text
        role="heading"
        aria-level={2}
        strong
        ellipsis={{ tooltip: true }}
        style={{ maxWidth: 420, fontSize: 15 }}
      >
        {detail.projectName}
      </Typography.Text>
      <StatusTag tone={statusTone(detail.currentStageCode)}>
        {stageLabel(detail.currentStageCode)}
      </StatusTag>
      <Typography.Text
        type="secondary"
        copyable={{
          text: detail.projectCode,
          icon: <CopyOutlined style={{ color: token.colorTextQuaternary }} />,
        }}
        style={{ fontSize: 12 }}
      >
        {detail.projectCode}
      </Typography.Text>
    </Space>
  ) : (
    '商机详情'
  );

  return (
    <DetailDrawerShell
      maskClosable={!profileDirty && !hasDraft && !busy && !model.saving}
      open
      size={920}
      title={drawerTitle}
      aria-label="商机详情"
      loading={model.loading && !detail}
      extra={
        editing ? (
          '编辑商机普通信息'
        ) : (
          <Space>
            {detail && detail.currentStageCode !== 'TERMINATED' && canShowRequests && (
              <Button
                data-testid="opportunity-detail-convert-btn"
                onClick={() => setConverting(true)}
              >
                转正式项目
              </Button>
            )}
            {canEditProfile && (
              <Button onClick={() => setEditingId(detail?.id)}>编辑普通信息</Button>
            )}
            <div ref={setPageActions} style={{ display: 'flex', alignItems: 'center', gap: 6 }} />
          </Space>
        )
      }
      onClose={editing ? cancel : closeDrawer}
      footer={
        editing ? (
          <FormFooter form={formId} busy={busy} onCancel={cancel} submit="保存普通信息" />
        ) : (
          <Space>
            {activeTab === 'overview' && canProgress && (hasDraft || model.correcting) ? (
              <FormFooter
                form={progressId}
                busy={model.saving}
                onCancel={cancelProgress}
                submit={model.correcting ? '提交更正' : '追加进展'}
                cancel={model.correcting ? '取消更正' : '取消'}
              />
            ) : (
              <Button onClick={closeDrawer}>关闭</Button>
            )}
          </Space>
        )
      }
      data-testid="project-detail-drawer"
    >
      <ConvertToFormalProjectModal
        reference={reference}
        opportunity={converting && detail ? detail : null}
        onClose={() => setConverting(false)}
      />
      {editing && detail && (
        <ProjectProfileForm
          onDirty={setProfileDirty}
          project={detail}
          reference={reference}
          formId={formId}
          busy={busy}
          setBusy={setBusy}
          cancelRef={cancelEdit}
          onCancel={() => setEditingId(undefined)}
          onSaved={(updated) => {
            ledgerSaved();
            model.setDetail(updated);
            refreshNotificationCounts();
            setEditingId(undefined);
          }}
        />
      )}
      <div hidden={editing}>
        {model.error && <Alert type="error" showIcon title={model.error} />}

        {detail && (
          <>
            {canShowRequests && (
              <ProjectRequests
                project={detail}
                reference={reference}
                documentsVersion={documentsVersion}
                pageActions={pageActions}
              />
            )}

            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={[
                {
                  key: 'overview',
                  label: '概览与进展',
                  children: (
                    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                      <ProjectOverviewTab
                        detail={detail}
                        reference={reference}

                        canProgress={canProgress}
                        onDetailUpdated={(updated) => {
                          ledgerSaved();
                          model.setDetail(updated);
                          refreshNotificationCounts();
                        }}
                      />
                      <ProjectProgressTab
                        reference={reference}
                        terminated={detail.currentStageCode === 'TERMINATED'}
                        canProgress={canProgress}
                        progress={model.progress}
                        milestones={model.milestones}
                        draft={model.draft}
                        correcting={model.correcting}
                        formId={progressId}
                        onChangeDraft={model.setDraft}
                        onAppend={() => void model.appendProgress()}
                        onStartCorrect={model.startCorrect}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'documents',
                  label: '商机资料',
                  children: (
                    <ProjectDocuments
                      projectId={detail.id}
                      readOnly={!canCollaborate || detail.currentStageCode === 'TERMINATED'}
                      onChanged={() => setDocumentsVersion((value) => value + 1)}
                    />
                  ),
                },
                {
                  key: 'history',
                  label: '审批与意见',
                  children: <ProjectHistory projectId={detail.id} me={me} reference={reference} />,
                },
                {
                  key: 'audit',
                  label: '审计记录',
                  children: (
                    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                      <ProjectOperationAuditPanel
                        key={`operation-${detail.id}`}
                        projectId={detail.id}
                        revision={model.progress.length + detail.versionNo}
                      />
                      <ProjectInactivityAuditPanel
                        key={detail.id}
                        projectId={detail.id}
                        revision={model.progress.length + detail.versionNo}
                      />
                    </Space>
                  ),
                },
              ]}
            />
          </>
        )}
      </div>
    </DetailDrawerShell>
  );
}
