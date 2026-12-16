import { Select } from '../../shared/ui/Select';
import { useEffect, useState, type FormEvent } from 'react';
import { projectsApi } from './api';
import type { ProjectDetail, ReferenceData } from './types';
import { Feedback } from '../../shared/ui/Feedback';
import { Modal } from '../../shared/ui/Modal';
import { DEFAULT_PROJECT_INDUSTRY_CODE, resolveProjectIndustries } from './projectIndustryOptions';

export function ProjectProfileForm({
  project,
  reference,
  onSaved,
}: {
  project: ProjectDetail;
  reference: ReferenceData;
  onSaved: (project: ProjectDetail) => void;
}) {
  const projectIndustries = resolveProjectIndustries(reference.industries);
  const initialIndustry = projectIndustries.some((item) => item.code === project.industryCode)
    ? project.industryCode
    : DEFAULT_PROJECT_INDUSTRY_CODE;
  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState(project.customerName);
  const [industryCode, setIndustryCode] = useState(initialIndustry);
  const [coCreationBenchmark, setCoCreationBenchmark] = useState(
    Boolean(project.coCreationBenchmark),
  );
  const [customerNeed, setCustomerNeed] = useState(project.customerNeed);
  const [remark, setRemark] = useState(project.remark ?? '');
  const [plannedBidMonth, setPlannedBidMonth] = useState(
    project.plannedBidMonth?.slice(0, 7) ?? '',
  );
  const [applicationScenarioCodes, setApplicationScenarioCodes] = useState(
    project.applicationScenarioCodes ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setCustomerName(project.customerName);
    setIndustryCode(
      projectIndustries.some((item) => item.code === project.industryCode)
        ? project.industryCode
        : DEFAULT_PROJECT_INDUSTRY_CODE,
    );
    setCoCreationBenchmark(Boolean(project.coCreationBenchmark));
    setCustomerNeed(project.customerNeed);
    setRemark(project.remark ?? '');
    setPlannedBidMonth(project.plannedBidMonth?.slice(0, 7) ?? '');
    setApplicationScenarioCodes(project.applicationScenarioCodes ?? []);
  }, [project]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const updated = await projectsApi.updateProfile(project.id, {
        expectedVersion: project.versionNo,
        customerName: customerName.trim(),
        industryCode,
        // TODO(API): PUT /api/v1/projects/{id}/profile 接收 coCreationBenchmark（普通编辑直接生效，不触发重大变更审批）
        coCreationBenchmark,
        customerNeed: customerNeed.trim(),
        constructionContentRaw:
          project.constructionContentRaw === project.customerNeed
            ? ''
            : project.constructionContentRaw,
        productPromotionContent: project.productPromotionContent ?? '',
        remark,
        plannedBidMonth,
        applicationScenarioCodes,
      });
      onSaved(updated);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请刷新项目后重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel">
      <div className="panel-top">
        <h2>普通信息维护</h2>
        <button type="button" className="secondary-button" onClick={() => setOpen(!open)}>
          {open ? '收起' : '编辑'}
        </button>
      </div>
      <p className="subtle">名称、金额、回退及终止需另走重大变更申请。普通信息保存后即时生效。</p>
      {open && (
        <Modal title="编辑项目普通信息" busy={busy} onClose={() => setOpen(false)}>
          <form className="inline-form" onSubmit={save}>
            {error && <Feedback tone="error">{error}</Feedback>}
            <label>
              客户名称
              <input
                maxLength={200}
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
              />
            </label>
            <label>
              所属行业
              <Select
                required
                value={industryCode}
                onChange={(event) => setIndustryCode(event.target.value)}
              >
                {projectIndustries.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              是否共创标杆
              <Select
                required
                value={coCreationBenchmark ? 'true' : 'false'}
                onChange={(event) => setCoCreationBenchmark(event.target.value === 'true')}
              >
                <option value="false">否</option>
                <option value="true">是</option>
              </Select>
            </label>
            <label>
              客户需求
              <textarea
                required
                rows={4}
                maxLength={10000}
                value={customerNeed}
                onChange={(event) => setCustomerNeed(event.target.value)}
              />
            </label>
            <label>
              备注（选填）
              <textarea
                rows={3}
                maxLength={10000}
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
              />
            </label>
            <label>
              拟招标月份（选填）
              <input
                type="month"
                value={plannedBidMonth}
                onChange={(event) => setPlannedBidMonth(event.target.value)}
              />
            </label>
            <fieldset>
              <legend>应用场景（可多选）</legend>
              {reference.applicationScenarios.map((scenario) => (
                <label className="check-label" key={scenario.code}>
                  <input
                    type="checkbox"
                    checked={applicationScenarioCodes.includes(scenario.code)}
                    onChange={(event) =>
                      setApplicationScenarioCodes((current) =>
                        event.target.checked
                          ? [...current, scenario.code]
                          : current.filter((code) => code !== scenario.code),
                      )
                    }
                  />
                  {scenario.label}
                </label>
              ))}
            </fieldset>
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存普通信息'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
