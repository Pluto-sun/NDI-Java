import { useFeedback } from '../../shared/ui/feedbackService';
import { FormModalShell } from '../../shared/ui/OverlayShell';
import { projectStageLabel } from '../../shared/projects/stageMeta';
import { Alert, Button, Col, DatePicker, Form, Row, Select, Space, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { projectsApi } from '../../shared/projects/api';
import { MajorChangeForm } from './MajorChangeForm';
import type {
  InitiatorLevel,
  ProjectDetail,
  ProjectDocument,
  ProjectUser,
  ReferenceData,
} from '../../shared/projects/types';

const NEXT_STAGES: Record<string, string | undefined> = {
  SOLUTION_EXCHANGE: 'BIDDING',
};

const EVIDENCE_PURPOSE: Record<string, string | undefined> = {
  BIDDING: 'CUSTOMER_SOLUTION',
};

export function ProjectRequests({
  project,
  me,
  reference,
  documentsVersion,
  pageActions,
}: {
  project: ProjectDetail;
  me: ProjectUser;
  reference: ReferenceData;
  documentsVersion: number;
  pageActions: HTMLDivElement | null;
}) {
  const { hasPermission } = usePermissions();
  const canStage = hasPermission('approval.project_stage:initiate');
  const canCityChange = !!project.cityId && hasPermission('approval.project_city_change:initiate');
  const canProvinceChange = hasPermission('approval.project_province_change:initiate');
  const availableLevels: InitiatorLevel[] = [];
  if (canCityChange || (canStage && !!project.cityId && me.cityId === project.cityId)) {
    availableLevels.push('CITY');
  }
  if (canProvinceChange || (canStage && !availableLevels.length)) {
    availableLevels.push('PROVINCE');
  }

  const [level, setLevel] = useState<InitiatorLevel>(availableLevels[0] ?? 'PROVINCE');
  const canChange = level === 'CITY' ? canCityChange : canProvinceChange;
  const [stageApprovers, setStageApprovers] = useState<ProjectUser[]>([]);
  const [changeApprovers, setChangeApprovers] = useState<ProjectUser[]>([]);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [stageApproverId, setStageApproverId] = useState('');
  const [stageDate, setStageDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [plannedBidMonth, setPlannedBidMonth] = useState(
    project.plannedBidMonth?.slice(0, 7) ?? '',
  );
  const [evidenceId, setEvidenceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { success } = useFeedback();
  const [requestId, setRequestId] = useState('');
  const [stageOpen, setStageOpen] = useState(false);

  const target = NEXT_STAGES[project.currentStageCode];
  const materialPurpose = target ? EVIDENCE_PURPOSE[target] : undefined;
  const evidence = documents.filter((item) => item.purposeCode === materialPurpose);
  const stageLabel = (code: string) => projectStageLabel(code, reference.stages);

  useEffect(() => {
    if (!availableLevels.length) return;
    let active = true;
    Promise.all([
      canStage
        ? projectsApi.stageApprovers(project.provinceId, project.cityId)
        : Promise.resolve([]),
      canChange
        ? projectsApi.majorChangeApprovers(project.provinceId, level, project.cityId)
        : Promise.resolve([]),
      canStage && hasPermission('opportunities:view')
        ? projectsApi.documents(project.id)
        : Promise.resolve([]),
    ])
      .then(([stageUsers, changeUsers, files]) => {
        if (!active) return;
        setStageApprovers(stageUsers);
        setChangeApprovers(changeUsers);
        setDocuments(files);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '申请选项加载失败');
      });
    return () => {
      active = false;
    };
  }, [
    project.id,
    project.provinceId,
    project.cityId,
    level,
    documentsVersion,
    canStage,
    canChange,
    availableLevels.length,
  ]);

  useEffect(() => {
    setStageApproverId('');
  }, [level]);

  if (!availableLevels.length || project.currentStageCode === 'TERMINATED') return null;

  const minDate = dayjs(project.createdAt.slice(0, 10), 'YYYY-MM-DD');
  const maxDate = dayjs(new Date().toLocaleDateString('en-CA'), 'YYYY-MM-DD');
  const disabledStageDate = (current: Dayjs) =>
    current.isBefore(minDate, 'day') || current.isAfter(maxDate, 'day');

  async function submitStage() {
    if (!target || !stageApproverId || !stageDate) {
      setError('请完整填写阶段发生日期和指定审批人。');
      return;
    }
    if (target === 'BIDDING' && !plannedBidMonth) {
      setError('请选择拟招标月份。');
      return;
    }
    setBusy(true);
    setError('');
    setRequestId('');
    try {
      const result = await projectsApi.submitStage(project.id, {
        initiatorLevel: level,
        targetStage: target,
        approverId: stageApproverId,
        stageOccurredOn: stageDate,
        evidenceDocumentId: evidenceId || undefined,
        plannedBidMonth,
      });
      setRequestId(result.id);
      success('申请已提交，正式数据等待审批。');
      setStageOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '阶段推进申请失败');
    } finally {
      setBusy(false);
    }
  }

  const controls = (
    <Space orientation="horizontal" size={6} wrap>
      <Select<InitiatorLevel>
        size="small"
        aria-label="发起职责"
        style={{ width: 84 }}
        value={level}
        options={availableLevels.map((item) => ({
          value: item,
          label: item === 'CITY' ? '地市' : '省分',
        }))}
        onChange={setLevel}
      />
      {canStage && target && (
        <Button
          type="primary"
          size="small"
          disabled={!!requestId}
          onClick={() => {
            setPlannedBidMonth(project.plannedBidMonth?.slice(0, 7) ?? '');
            setError('');
            setStageApproverId('');
            setEvidenceId('');
            setStageDate(new Date().toLocaleDateString('en-CA'));
            setStageOpen(true);
          }}
        >
          发起阶段推进
        </Button>
      )}
    </Space>
  );

  const evidenceValues = [evidenceId];
  return (
    <div style={{ marginBottom: error || requestId ? 10 : 0 }}>
      {pageActions ? createPortal(controls, pageActions) : controls}

      {error && !stageOpen && (
        <Alert type="error" showIcon title={error} style={{ marginBottom: 8 }} />
      )}
      {requestId && (
        <Link to={`/approvals/${requestId}`} className="ant-btn ant-btn-sm ant-btn-default">
          查看申请
        </Link>
      )}

      {target && (
        <FormModalShell
          values={[stageApproverId, stageDate, plannedBidMonth, evidenceValues]}
          open={stageOpen}
          title="阶段推进申请"
          width={680}
          okText={busy ? '提交中…' : '提交阶段推进申请'}
          submitting={busy}
          okDisabled={!stageApprovers.length || !!requestId}
          onOk={() => void submitStage()}
          onCancel={() => setStageOpen(false)}
        >
          <Form layout="vertical" size="small">
            {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
            <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 12 }}>
              阶段推进：{stageLabel(project.currentStageCode)} → {stageLabel(target)}
            </Typography.Title>
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item label="阶段发生日期" required>
                  <DatePicker
                    style={{ width: '100%' }}
                    allowClear={false}
                    value={stageDate ? dayjs(stageDate, 'YYYY-MM-DD') : null}
                    disabledDate={disabledStageDate}
                    onChange={(val) => setStageDate(val ? val.format('YYYY-MM-DD') : '')}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label="指定审批人" required>
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder="请选择接口人"
                    value={stageApproverId || undefined}
                    options={stageApprovers.map((user) => ({
                      value: user.id,
                      label: user.displayName,
                    }))}
                    onChange={(val) => setStageApproverId(val ?? '')}
                  />
                </Form.Item>
              </Col>
              {target === 'BIDDING' && (
                <Col span={12}>
                  <Form.Item label="拟招标月份" required>
                    <MonthPicker
                      aria-label="拟招标月份"
                      required
                      value={plannedBidMonth}
                      onChange={setPlannedBidMonth}
                    />
                  </Form.Item>
                </Col>
              )}
              <Col span={12}>
                <Form.Item label="客户侧交流方案">
                  <Select
                    allowClear
                    placeholder="不附材料"
                    value={evidenceId || undefined}
                    options={evidence.map((item) => ({
                      value: item.id,
                      label: item.originalName,
                    }))}
                    onChange={(val) => setEvidenceId(val ?? '')}
                  />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </FormModalShell>
      )}

      {canChange && (
        <MajorChangeForm
          project={project}
          level={level}
          approvers={changeApprovers}
          reference={reference}
          busy={busy}
          disabled={!!requestId}
          triggerContainer={pageActions}
          onBusyChange={setBusy}
          onSubmitted={(id) => {
            setError('');
            setRequestId(id);
            success('申请已提交，正式数据等待审批。');
          }}
        />
      )}
    </div>
  );
}
