import { usePermissions } from '../../shared/auth/PermissionContext';
import { createPortal } from 'react-dom';
import { Select } from '../../shared/ui/Select';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { projectsApi } from './api';
import type {
  InitiatorLevel,
  ProjectDetail,
  ProjectDocument,
  ProjectUser,
  ReferenceData,
} from './types';
import { Feedback } from '../../shared/ui/Feedback';
import { MajorChangeForm } from './MajorChangeForm';
import { Modal } from '../../shared/ui/Modal';

const nextStages: Record<string, string | undefined> = {
  SOLUTION_EXCHANGE: 'BIDDING',
  BIDDING: 'SIGNED',
  SIGNED: 'COLLECTION',
};
const evidencePurpose: Record<string, string | undefined> = {
  BIDDING: 'CUSTOMER_SOLUTION',
  SIGNED: 'AWARD_NOTICE',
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
  if (canCityChange || (canStage && !!project.cityId && me.cityId === project.cityId))
    availableLevels.push('CITY');
  if (canProvinceChange || (canStage && !availableLevels.length)) availableLevels.push('PROVINCE');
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
  const [contractNo, setContractNo] = useState('');
  const [signedAmount, setSignedAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState('');
  const [stageOpen, setStageOpen] = useState(false);
  const target = nextStages[project.currentStageCode];
  const materialPurpose = target ? evidencePurpose[target] : undefined;
  const evidence = documents.filter((item) => item.purposeCode === materialPurpose);
  const label = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;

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
      canStage && hasPermission('projects:view')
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

  async function submitStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !stageApproverId) return;
    setBusy(true);
    setError('');
    setRequestId('');
    try {
      const result = await projectsApi.submitStage(project.id, {
        initiatorLevel: level,
        targetStage: target,
        approverId: stageApproverId,
        stageOccurredOn: stageDate,
        ...(materialPurpose
          ? {
              evidenceDocumentId: evidenceId || undefined,
              ...(target === 'BIDDING' ? { plannedBidMonth } : {}),
            }
          : {
              contractNo: contractNo.trim(),
              signedAmount,
            }),
      });
      setRequestId(result.id);
      setStageOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '阶段推进申请失败');
    } finally {
      setBusy(false);
    }
  }

  const controls = (
    <>
      <label className="request-level">
        <span className="request-level-label">发起职责</span>
        <Select value={level} onChange={(event) => setLevel(event.target.value as InitiatorLevel)}>
          {availableLevels.map((item) => (
            <option key={item} value={item}>
              {item === 'CITY' ? '地市' : '省分'}
            </option>
          ))}
        </Select>
      </label>
      {canStage && target && (
        <button
          type="button"
          className="primary-button"
          disabled={!!requestId}
          onClick={() => {
            setPlannedBidMonth(project.plannedBidMonth?.slice(0, 7) ?? '');
            setStageOpen(true);
          }}
        >
          发起阶段推进
        </button>
      )}
    </>
  );

  return (
    <div className="panel request-panel">
      <h2>项目申请</h2>
      {pageActions ? createPortal(controls, pageActions) : controls}
      <p className="subtle">审批通过前，项目主档不变；同一项目同一时间只能有一条待审申请。</p>
      {error && <Feedback tone="error">{error}</Feedback>}
      {requestId && (
        <Feedback tone="success">
          申请已提交，正式数据等待审批。
          <Link className="secondary-button compact-button" to={`/approvals/${requestId}`}>
            查看申请
          </Link>
        </Feedback>
      )}
      {target && stageOpen && (
        <Modal title="阶段推进申请" busy={busy} onClose={() => setStageOpen(false)}>
          <form className="request-form" onSubmit={submitStage}>
            {error && <Feedback tone="error">{error}</Feedback>}
            <h3>
              阶段推进：{label(project.currentStageCode)} → {label(target)}
            </h3>
            <div className="form-grid">
              <label>
                阶段发生日期
                <input
                  type="date"
                  required
                  value={stageDate}
                  max={new Date().toLocaleDateString('en-CA')}
                  min={project.createdAt.slice(0, 10)}
                  onChange={(event) => setStageDate(event.target.value)}
                />
              </label>
              <label>
                指定审批人
                <Select
                  required
                  value={stageApproverId}
                  onChange={(event) => setStageApproverId(event.target.value)}
                >
                  <option value="">请选择接口人</option>
                  {stageApprovers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.displayName}
                    </option>
                  ))}
                </Select>
              </label>
              {target === 'BIDDING' && (
                <label>
                  拟招标月份
                  <input
                    type="month"
                    required
                    min="1000-01"
                    max="9999-12"
                    value={plannedBidMonth}
                    onChange={(event) => setPlannedBidMonth(event.target.value)}
                  />
                </label>
              )}
              {materialPurpose ? (
                <label className="span-two">
                  {target === 'BIDDING' ? '客户侧交流方案' : '中标通知书'}
                  <Select
                    required={target === 'SIGNED'}
                    value={evidenceId}
                    onChange={(event) => setEvidenceId(event.target.value)}
                  >
                    <option value="">
                      {target === 'BIDDING' ? '不附材料' : '请先在“项目资料”上传对应材料'}
                    </option>
                    {evidence.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.originalName}
                      </option>
                    ))}
                  </Select>
                </label>
              ) : (
                <>
                  <label>
                    合同编号
                    <input
                      required
                      maxLength={100}
                      value={contractNo}
                      onChange={(event) => setContractNo(event.target.value)}
                    />
                  </label>
                  <label>
                    签约金额（万元）
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={signedAmount}
                      onChange={(event) => setSignedAmount(event.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            <button
              type="submit"
              className="primary-button"
              disabled={busy || !stageApprovers.length || !!requestId}
            >
              {busy ? '提交中…' : '提交阶段推进申请'}
            </button>
          </form>
        </Modal>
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
          }}
        />
      )}
    </div>
  );
}
