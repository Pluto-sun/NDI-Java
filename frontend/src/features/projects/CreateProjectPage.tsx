import { ListPagination } from '../../shared/ui/ListPagination';
import { Select } from '../../shared/ui/Select';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { projectsApi } from './api';
import type {
  ProjectDraft,
  ProjectDraftData,
  ProjectDuplicateCheck,
  ProjectUser,
  ReferenceData,
} from './types';
import type { Page } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';
import { amountToCents } from '../../shared/ui/format';
import { dateTime } from '../../shared/ui/format';
import { DEFAULT_PROJECT_INDUSTRY_CODE, resolveProjectIndustries } from './projectIndustryOptions';

export function CreateProjectPage({
  me,
  reference,
}: {
  me: ProjectUser;
  reference: ReferenceData;
}) {
  const navigate = useNavigate();
  const [cityId, setCityId] = useState(
    () =>
      reference.cities.find((item) => item.id === me.cityId && !item.legacyMunicipalityCity)?.id ??
      '',
  );
  const [responsibleText, setResponsibleText] = useState('');
  const [projectName, setProjectName] = useState('');
  const [collaborationProvinceId, setCollaborationProvinceId] = useState('');
  const projectIndustries = useMemo(
    () => resolveProjectIndustries(reference.industries),
    [reference.industries],
  );
  const [customerName, setCustomerName] = useState('');
  const [industryCode, setIndustryCode] = useState(DEFAULT_PROJECT_INDUSTRY_CODE);
  const [coCreationBenchmark, setCoCreationBenchmark] = useState(false);
  const [customerNeed, setCustomerNeed] = useState('');
  const [remark, setRemark] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [plannedBidMonth, setPlannedBidMonth] = useState('');
  const [applicationScenarioCodes, setApplicationScenarioCodes] = useState<string[]>([]);
  const [signingSubjectCode, setSigningSubjectCode] = useState<'PROVINCE_SIGN' | 'DS_SIGN'>(
    'PROVINCE_SIGN',
  );
  const [initialProgress, setInitialProgress] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [drafts, setDrafts] = useState<Page<ProjectDraft> | null>(null);
  const [draftPage, setDraftPage] = useState(0);
  const [message, setMessage] = useState('');
  const [candidate, setCandidate] = useState<ProjectDuplicateCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [duplicateReason, setDuplicateReason] = useState('');
  const checkRevision = useRef(0);
  const isGroup = me.roleCodes.some((role) => ['GROUP_REVIEWER', 'DS_TECH'].includes(role));
  const isReviewer = me.roleCodes.includes('INTERFACE_REVIEWER');
  const [selectedProvince, setSelectedProvince] = useState(
    isGroup ? '' : (me.reviewerProvinceIds[0] ?? ''),
  );
  const canSelectProvince = isReviewer || isGroup;
  const provinceId = canSelectProvince ? selectedProvince : me.provinceId;
  const isCity =
    !canSelectProvince &&
    me.roleCodes.includes('CITY_REPORTER') &&
    !me.roleCodes.some((role) => role.startsWith('PROVINCE_'));
  const province = reference.provinces.find((item) => item.id === provinceId);
  const cities = reference.cities.filter(
    (item) =>
      item.provinceId === provinceId &&
      !item.legacyMunicipalityCity &&
      (!isCity || item.id === me.cityId),
  );
  const needsDistrictAssignment =
    isCity && reference.cities.some((item) => item.id === me.cityId && item.legacyMunicipalityCity);

  useEffect(() => {
    let active = true;
    projectsApi
      .drafts(draftPage)
      .then((result) => {
        if (active) setDrafts(result);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '草稿列表加载失败');
      });
    return () => {
      active = false;
    };
  }, [draftPage, me.id]);

  function formData(): ProjectDraftData {
    return {
      cityId: cityId || null,
      collaborationProvinceId,
      leaderId: '',
      responsiblePersonNames: responsibleText
        .split(/[;；\n]+/)
        .map((name) => name.trim())
        .filter(Boolean),
      projectName,
      customerName,
      industryCode,
      coCreationBenchmark,
      customerNeed,
      remark,
      totalAmount,
      cityAccountManagerName: '',
      plannedBidMonth,
      applicationScenarioCodes,
      signingSubjectCode,
      initialProgress,
      nextAction,
      categories,
      confirmNew,
      duplicateReason,
    };
  }

  async function checkDuplicate() {
    if (!cityId || projectName.trim().length < 2) return null;
    const revision = ++checkRevision.current;
    setChecking(true);
    try {
      const result = await projectsApi.duplicateCheck(cityId, projectName.trim());
      if (revision === checkRevision.current) setCandidate(result);
      return result;
    } catch (cause) {
      if (revision === checkRevision.current)
        setError(cause instanceof Error ? cause.message : '重名检查失败');
      return null;
    } finally {
      if (revision === checkRevision.current) setChecking(false);
    }
  }

  async function saveDraft() {
    setDraftBusy(true);
    setError('');
    setMessage('');
    try {
      const saved = await projectsApi.saveDraft(formData(), draftId);
      setDraftId(saved.id);
      setDraftPage(0);
      setDrafts(await projectsApi.drafts(0));
      setMessage('草稿已保存，不会进入项目统计。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '草稿保存失败');
    } finally {
      setDraftBusy(false);
    }
  }

  async function restoreDraft(draft: ProjectDraft) {
    if (!window.confirm(`载入草稿“${draft.title}”？当前未保存内容会被替换。`)) return;
    const data = draft.data;
    setDraftId(draft.id);
    const draftCity = reference.cities.find((item) => item.id === data.cityId);
    setCityId(draftCity?.legacyMunicipalityCity ? '' : (data.cityId ?? ''));
    setCollaborationProvinceId(data.collaborationProvinceId ?? '');
    if (canSelectProvince) setSelectedProvince(draftCity?.provinceId ?? '');
    const legacyLeaders =
      !data.responsiblePersonNames && data.leaderId && provinceId
        ? await projectsApi.provinceLeaders(provinceId).catch(() => [])
        : [];
    setResponsibleText(
      (
        data.responsiblePersonNames ??
        [
          legacyLeaders.find((user) => user.id === data.leaderId)?.displayName,
          data.cityAccountManagerName,
          ...(data.productSupportExpertNames ?? []),
        ].filter((name): name is string => !!name)
      ).join('；'),
    );
    setProjectName(data.projectName ?? '');
    setCustomerName(data.customerName ?? '');
    setIndustryCode(data.industryCode ?? '');
    setCustomerNeed(data.customerNeed ?? '');
    setRemark(data.remark ?? '');
    setTotalAmount(data.totalAmount ?? '');
    setPlannedBidMonth(data.plannedBidMonth ?? '');
    setApplicationScenarioCodes(data.applicationScenarioCodes ?? []);
    setSigningSubjectCode(data.signingSubjectCode === 'DS_SIGN' ? 'DS_SIGN' : 'PROVINCE_SIGN');
    setInitialProgress(data.initialProgress ?? '');
    setNextAction(data.nextAction ?? '');
    setCategories(
      data.categories && typeof data.categories === 'object' && !Array.isArray(data.categories)
        ? data.categories
        : {},
    );
    setConfirmNew(Boolean(data.confirmNew));
    setDuplicateReason(data.duplicateReason ?? '');
    setCandidate(null);
    checkRevision.current += 1;
    setChecking(false);
    setMessage(`已载入草稿“${draft.title}”。`);
    setError('');
  }

  async function deleteDraft(draft: ProjectDraft) {
    if (!window.confirm(`删除草稿“${draft.title}”？此操作不能恢复。`)) return;
    setDraftBusy(true);
    setError('');
    try {
      await projectsApi.deleteDraft(draft.id);
      if (draftId === draft.id) setDraftId(undefined);
      setDrafts(await projectsApi.drafts(draftPage));
      setMessage('草稿已删除。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '草稿删除失败');
    } finally {
      setDraftBusy(false);
    }
  }

  const categoryAmounts = useMemo(
    () =>
      Object.entries(categories).map(([categoryCode, expectedAmount]) => ({
        categoryCode,
        expectedAmount,
      })),
    [categories],
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (projectName.trim().length < 2) {
      setError('项目名称至少需要 2 个字符。');
      return;
    }
    if (
      !provinceId ||
      (cityId ? !cities.some((item) => item.id === cityId) : isCity) ||
      !responsibleText.trim()
    ) {
      setError(`请选择${province?.municipality ? '区县' : '地市'}并填写至少一位项目负责人。`);
      return;
    }
    const totalCents = amountToCents(totalAmount);
    if (totalCents === null) {
      setError('请填写不小于 0 且最多两位小数的项目总金额。');
      return;
    }
    if (
      categoryAmounts.length === 0 ||
      categoryAmounts.some((item) => amountToCents(item.expectedAmount) === null)
    ) {
      setError('至少选择一项三化类别，并填写非负金额。');
      return;
    }
    if (
      categoryAmounts.reduce((sum, item) => sum + amountToCents(item.expectedAmount)!, 0n) >
      totalCents
    ) {
      setError('三化分类金额合计不能超过项目总金额。');
      return;
    }
    const duplicate = await checkDuplicate();
    if (!duplicate) return;
    if (duplicate.status === 'STRONG_DUPLICATE') {
      setError('同地市已有相同名称的项目，请打开现有项目追加进展。');
      return;
    }
    if (duplicate.status === 'DUPLICATE_CANDIDATE' && (!confirmNew || !duplicateReason.trim())) {
      setError('发现相似项目。若仍需另建，请勾选确认并填写原因。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const responsiblePersonNames = responsibleText
        .split(/[;；\n]+/)
        .map((name) => name.trim())
        .filter(Boolean);
      const created = await projectsApi.create({
        provinceId,
        cityId: cityId || null,
        collaborationProvinceId: collaborationProvinceId || null,
        projectName,
        customerName,
        industryCode,
        // TODO(API): POST /api/v1/projects 接收 coCreationBenchmark 布尔字段（默认 false）
        coCreationBenchmark,
        customerNeed,
        constructionContentRaw: '',
        productPromotionContent: '',
        remark,
        totalAmount,
        responsiblePersonNames,
        plannedBidMonth,
        applicationScenarioCodes,
        signingSubjectCode,
        categoryAmounts,
        initialProgress,
        nextAction,
        draftId,
        confirmNew,
        duplicateReason: duplicateReason.trim(),
      });
      navigate(`/projects/${created.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创建失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="form-page project-create-page">
      <section className="panel form-panel draft-panel" aria-labelledby="project-drafts-title">
        <div className="panel-top">
          <h2 id="project-drafts-title">我的项目草稿</h2>
          <span>{drafts?.totalElements ?? 0} 条</span>
        </div>
        {!!drafts?.items.length && (
          <p className="subtle">草稿仅本人可见。载入草稿前会提示替换当前表单。</p>
        )}
        {drafts?.items.map((draft) => (
          <div className="draft-item" key={draft.id}>
            <div>
              <strong>{draft.title}</strong>
              <small>{dateTime(draft.updatedAt)}</small>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="secondary-button compact-button"
                disabled={draftBusy}
                onClick={() => restoreDraft(draft)}
              >
                继续填写
              </button>
              <button
                type="button"
                className="secondary-button compact-button danger"
                disabled={draftBusy}
                onClick={() => void deleteDraft(draft)}
              >
                删除
              </button>
            </div>
          </div>
        ))}
        {!drafts?.items.length && (
          <div className="empty-state">暂无草稿。填写过程中可随时保存。</div>
        )}
        {(drafts?.totalPages ?? 0) > 1 && (
          <ListPagination
            label="项目草稿"
            page={draftPage}
            totalPages={drafts?.totalPages ?? 0}
            totalElements={drafts?.totalElements ?? 0}
            onPageChange={setDraftPage}
          />
        )}
      </section>
      <form
        className="panel form-panel project-create-form"
        aria-labelledby="project-basics-title"
        onSubmit={submit}
      >
        <h2 id="project-basics-title">基本信息</h2>
        <div className="form-grid project-form-grid">
          <label>
            归属省分
            {canSelectProvince ? (
              <Select
                required
                value={provinceId ?? ''}
                onChange={(event) => {
                  setSelectedProvince(event.target.value);
                  setCityId('');
                  setCandidate(null);
                  setConfirmNew(false);
                  setChecking(false);
                  checkRevision.current += 1;
                }}
              >
                <option value="">请选择</option>
                {reference.provinces
                  .filter((item) => isGroup || me.reviewerProvinceIds.includes(item.id))
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </Select>
            ) : (
              <input value={province?.name ?? '未设置'} disabled />
            )}
          </label>
          <label>
            {province?.municipality ? '归属区县' : '归属地市'}
            <Select
              required={isCity}
              value={cityId}
              onChange={(event) => {
                setCityId(event.target.value);
                setCandidate(null);
                setConfirmNew(false);
                setChecking(false);
                checkRevision.current += 1;
              }}
              disabled={isCity}
            >
              <option value="">请选择</option>
              {cities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            协作省份
            <Select
              value={collaborationProvinceId}
              onChange={(event) => setCollaborationProvinceId(event.target.value)}
            >
              <option value="">未填写</option>
              {reference.provinces.map((province) => (
                <option key={province.id} value={province.id}>
                  {province.name}
                </option>
              ))}
            </Select>
          </label>
          {needsDistrictAssignment && (
            <p className="subtle span-three">
              当前账号仍归属直辖市全市，请联系管理员配置实际区县后创建项目。
            </p>
          )}
          <div className="span-two project-name-field">
            <label>
              项目名称
              <input
                required
                maxLength={200}
                value={projectName}
                onChange={(event) => {
                  setProjectName(event.target.value);
                  setCandidate(null);
                  setConfirmNew(false);
                  setChecking(false);
                  checkRevision.current += 1;
                }}
                onBlur={() => {
                  if (projectName.trim().length >= 2) void checkDuplicate();
                }}
              />
            </label>
            <button
              type="button"
              className="secondary-button"
              disabled={!cityId || projectName.trim().length < 2 || checking}
              onClick={() => void checkDuplicate()}
            >
              {checking ? '检查中…' : '检查同地市重名'}
            </button>
          </div>
          <label>
            客户名称
            <input
              maxLength={200}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
            />
          </label>
          {candidate?.status === 'NONE' && (
            <p role="status" className="subtle span-three">
              未发现同名或相似项目。
            </p>
          )}
          {candidate && candidate.candidates.length > 0 && (
            <div className="span-three duplicate-check">
              <div className="duplicate-results" role="status">
                <strong>
                  {candidate.status === 'STRONG_DUPLICATE'
                    ? '存在完全同名项目，不能重复创建'
                    : '发现相似项目，请先核对'}
                </strong>
                <ul>
                  {candidate.candidates.map((item) => (
                    <li key={item.projectId}>
                      <Link
                        className="inline-link"
                        to={`/projects/${item.projectId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {item.projectCode} · {item.projectName}
                      </Link>
                      <span>相似度 {item.similarity}%</span>
                    </li>
                  ))}
                </ul>
                {candidate.status === 'DUPLICATE_CANDIDATE' && (
                  <>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={confirmNew}
                        onChange={(event) => setConfirmNew(event.target.checked)}
                      />
                      确认仍需另建项目
                    </label>
                    {confirmNew && (
                      <label>
                        另建原因
                        <textarea
                          required
                          maxLength={2000}
                          rows={2}
                          value={duplicateReason}
                          onChange={(event) => setDuplicateReason(event.target.value)}
                        />
                      </label>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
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
            项目总金额（万元）
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={totalAmount}
              onChange={(event) => setTotalAmount(event.target.value)}
            />
          </label>
          <label className="span-two">
            客户需求
            <textarea
              required
              rows={2}
              value={customerNeed}
              onChange={(event) => setCustomerNeed(event.target.value)}
            />
          </label>
          <label>
            备注（选填）
            <textarea
              rows={2}
              maxLength={10000}
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
            />
          </label>
        </div>
        <h2>责任信息</h2>
        <div className="form-grid project-form-grid">
          <label className="span-two">
            项目负责人
            <textarea
              required
              rows={2}
              maxLength={10100}
              value={responsibleText}
              onChange={(event) => setResponsibleText(event.target.value)}
              placeholder="至少一位；多人以分号分隔，例如：张三；李四。创建后在详情配置职责与账号。"
            />
          </label>
          <label>
            签约主体
            <Select
              value={signingSubjectCode}
              onChange={(event) =>
                setSigningSubjectCode(
                  event.target.value === 'DS_SIGN' ? 'DS_SIGN' : 'PROVINCE_SIGN',
                )
              }
            >
              <option value="PROVINCE_SIGN">省分签约</option>
              <option value="DS_SIGN">数科签约</option>
            </Select>
          </label>
        </div>
        <h2>规划信息（选填）</h2>
        <div className="form-grid project-form-grid">
          <label>
            拟招标月份
            <input
              type="month"
              value={plannedBidMonth}
              onChange={(event) => setPlannedBidMonth(event.target.value)}
            />
          </label>
          <fieldset className="span-two change-fieldset">
            <legend>应用场景（可多选）</legend>
            <div className="category-grid application-scenarios-grid">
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
            </div>
          </fieldset>
        </div>
        <h2>三化分类金额</h2>
        <div className="category-grid project-category-grid">
          {reference.categories.map((item) => (
            <div className="category-item" key={item.code}>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={item.code in categories}
                  onChange={(event) =>
                    setCategories((current) => {
                      const next = { ...current };
                      if (event.target.checked) next[item.code] = '';
                      else delete next[item.code];
                      return next;
                    })
                  }
                />
                {item.label}
              </label>
              {item.code in categories && (
                <label>
                  预计金额（万元）
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={categories[item.code]}
                    onChange={(event) =>
                      setCategories((current) => ({
                        ...current,
                        [item.code]: event.target.value,
                      }))
                    }
                  />
                </label>
              )}
            </div>
          ))}
        </div>
        <h2>首条进展</h2>
        <div className="form-grid project-form-grid project-form-grid-two">
          <label>
            项目进展
            <textarea
              required
              rows={2}
              value={initialProgress}
              onChange={(event) => setInitialProgress(event.target.value)}
            />
          </label>
          <label>
            下一步动作
            <textarea
              required
              rows={2}
              value={nextAction}
              onChange={(event) => setNextAction(event.target.value)}
            />
          </label>
        </div>
        {error && <Feedback tone="error">{error}</Feedback>}
        {message && <Feedback tone="success">{message}</Feedback>}
        <div className="form-actions">
          <Link className="secondary-button" to="/projects">
            取消
          </Link>
          <button
            className="secondary-button"
            disabled={draftBusy || busy}
            type="button"
            onClick={() => void saveDraft()}
          >
            {draftBusy ? '保存中…' : draftId ? '更新草稿' : '保存草稿'}
          </button>
          <button className="primary-button" disabled={busy} type="submit">
            {busy ? '正在创建…' : '创建项目'}
          </button>
        </div>
      </form>
    </section>
  );
}
