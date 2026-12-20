import { projectStageLabel } from '../../shared/projects/stageMeta';
import { Alert, Space, Tabs, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { useLedgerRouteClose } from '../../shared/ui/LedgerRouteModal';
import { PROJECT_STAGE_TAG_COLORS } from '../../shared/projects/stageMeta';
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
  const navigate = useNavigate();
  const routeClose = useLedgerRouteClose();
  const { hasPermission } = usePermissions();

  const [pageActions, setPageActions] = useState<HTMLDivElement | null>(null);
  const [documentsVersion, setDocumentsVersion] = useState(0);
  const model = useProjectDetail(id);

  const detail = model.detail;
  const stageLabel = (code: string) => projectStageLabel(code, reference.stages);

  const canCollaborate = !!detail?.canCollaborate && hasPermission('projects:edit');
  const canProgress = canCollaborate && detail?.currentStageCode !== 'TERMINATED';
  const canEditProfile =
    !!detail?.canEditProfile &&
    hasPermission('projects:edit') &&
    detail?.currentStageCode !== 'TERMINATED';
  const canShowRequests =
    canCollaborate ||
    hasPermission('approval.project_stage:initiate') ||
    hasPermission('approval.project_city_change:initiate') ||
    hasPermission('approval.project_province_change:initiate');

  const handleClose = () => {
    if (routeClose) {
      routeClose();
    } else {
      void navigate('/projects', { replace: true });
    }
  };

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
      <Tag
        color={PROJECT_STAGE_TAG_COLORS[detail.currentStageCode] ?? 'default'}
        style={{ marginInlineEnd: 0 }}
      >
        {stageLabel(detail.currentStageCode)}
      </Tag>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {detail.projectCode}
      </Typography.Text>
    </Space>
  ) : (
    '项目详情'
  );

  return (
    <DetailDrawer
      open
      size={960}
      title={drawerTitle}
      aria-label="项目详情"
      loading={model.loading && !detail}
      extra={<div ref={setPageActions} style={{ display: 'flex', alignItems: 'center', gap: 6 }} />}
      onClose={handleClose}
      data-testid="project-detail-drawer"
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        {model.error && <Alert type="error" showIcon title={model.error} />}
        {model.notice && <Alert type="success" showIcon title={model.notice} />}

        {detail && (
          <>
            {canShowRequests && (
              <ProjectRequests
                project={detail}
                me={me}
                reference={reference}
                documentsVersion={documentsVersion}
                pageActions={pageActions}
              />
            )}

            <Tabs
              defaultActiveKey="overview"
              items={[
                {
                  key: 'overview',
                  label: '概览与进展',
                  children: (
                    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                      <ProjectOverviewTab
                        detail={detail}
                        reference={reference}
                        canEditProfile={canEditProfile}
                        canProgress={canProgress}
                        onDetailUpdated={(updated) => {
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
                        saving={model.saving}
                        onChangeDraft={model.setDraft}
                        onAppend={() => void model.appendProgress()}
                        onStartCorrect={model.startCorrect}
                        onCancelCorrect={model.cancelCorrect}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'documents',
                  label: '项目资料',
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
                  label: '审批与变更',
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
      </Space>
    </DetailDrawer>
  );
}
