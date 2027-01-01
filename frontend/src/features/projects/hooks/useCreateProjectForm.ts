import { useLedgerSaved } from '../../../shared/ui/ledgerRefresh';
import { currentIndustryProduct } from '../../../shared/projects/industryProduct';
import { formSnapshot } from '../../../shared/ui/overlayGuard';
import { App } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import type { Page } from '../../../shared/api/http';
import { amountToCents } from '../../../shared/ui/format';
import { projectsApi } from '../../../shared/projects/api';
import { DEFAULT_PROJECT_INDUSTRY_CODE, resolveProjectIndustries } from '../projectIndustryOptions';
import type {
  ProjectDraft,
  ProjectDraftData,
  ProjectDuplicateCheck,
  ProjectUser,
  ReferenceData,
} from '../../../shared/projects/types';

export function useCreateProjectForm(me: ProjectUser, reference: ReferenceData) {
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { message: antdMessage } = App.useApp();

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
  const [industryProduct, setIndustryProduct] = useState('');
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
  const [notice, setNotice] = useState('');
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
  const selectableProvinces = useMemo(
    () => reference.provinces.filter((item) => isGroup || me.reviewerProvinceIds.includes(item.id)),
    [isGroup, me.reviewerProvinceIds, reference.provinces],
  );
  const cities = useMemo(
    () =>
      reference.cities.filter(
        (item) =>
          item.provinceId === provinceId &&
          !item.legacyMunicipalityCity &&
          (!isCity || item.id === me.cityId),
      ),
    [isCity, me.cityId, provinceId, reference.cities],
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

  function resetDuplicateState() {
    setCandidate(null);
    setConfirmNew(false);
    setChecking(false);
    checkRevision.current += 1;
  }

  function buildDraftData(): ProjectDraftData {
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
      industryProduct,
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

  const snapshot = formSnapshot([provinceId, buildDraftData(), responsibleText]);
  const [baseline, setBaseline] = useState(snapshot);

  async function checkDuplicate() {
    if (!cityId || projectName.trim().length < 2) return null;
    const revision = ++checkRevision.current;
    setChecking(true);
    try {
      const result = await projectsApi.duplicateCheck(cityId, projectName.trim());
      if (revision === checkRevision.current) setCandidate(result);
      return result;
    } catch (cause) {
      if (revision === checkRevision.current) {
        setError(cause instanceof Error ? cause.message : '重名检查失败');
      }
      return null;
    } finally {
      if (revision === checkRevision.current) setChecking(false);
    }
  }

  async function saveDraft() {
    if (busy || draftBusy) return;
    setDraftBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await projectsApi.saveDraft(buildDraftData(), draftId);
      setDraftId(saved.id);
      setBaseline(snapshot);
      setDraftPage(0);
      setDrafts(await projectsApi.drafts(0));

      antdMessage.success('草稿已保存，不会进入商机统计。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '草稿保存失败');
    } finally {
      setDraftBusy(false);
    }
  }

  async function restoreDraft(draft: ProjectDraft) {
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
    setIndustryCode(data.industryCode ?? DEFAULT_PROJECT_INDUSTRY_CODE);
    setIndustryProduct(currentIndustryProduct(data.industryProduct));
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
    resetDuplicateState();
    setNotice(`已载入草稿“${draft.title}”。`);
    setError('');
  }

  async function deleteDraft(draft: ProjectDraft) {
    setDraftBusy(true);
    setError('');
    try {
      await projectsApi.deleteDraft(draft.id);
      if (draftId === draft.id) setDraftId(undefined);
      setDrafts(await projectsApi.drafts(draftPage));

      antdMessage.success('草稿已删除。');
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

  const submitting = useRef(false);
  async function submit() {
    if (submitting.current || draftBusy) return;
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
    if (!customerNeed.trim() || !initialProgress.trim() || !nextAction.trim()) {
      setError('请完整填写客户需求、首条项目进展和下一步动作。');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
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
        industryProduct,
        customerNeed,
        constructionContentRaw: '',
        productPromotionContent: '',
        remark,
        totalAmount,
        responsiblePersonNames,
        plannedBidMonth: plannedBidMonth || null,
        applicationScenarioCodes,
        signingSubjectCode,
        categoryAmounts,
        initialProgress,
        nextAction,
        draftId,
        confirmNew,
        duplicateReason: duplicateReason.trim(),
      });
      antdMessage.success('商机已创建');
      ledgerSaved();
      void navigate({ pathname: `/opportunities/${created.id}`, search }, { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创建失败');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return {
    dirty: snapshot !== baseline,
    cityId,
    setCityId,
    responsibleText,
    setResponsibleText,
    projectName,
    setProjectName,
    collaborationProvinceId,
    setCollaborationProvinceId,
    projectIndustries,
    customerName,
    setCustomerName,
    industryCode,
    setIndustryCode,
    industryProduct,
    setIndustryProduct,
    customerNeed,
    setCustomerNeed,
    remark,
    setRemark,
    totalAmount,
    setTotalAmount,
    plannedBidMonth,
    setPlannedBidMonth,
    applicationScenarioCodes,
    setApplicationScenarioCodes,
    signingSubjectCode,
    setSigningSubjectCode,
    initialProgress,
    setInitialProgress,
    nextAction,
    setNextAction,
    categories,
    setCategories,
    error,
    busy,
    draftBusy,
    draftId,
    drafts,
    draftPage,
    setDraftPage,
    notice,
    candidate,
    checking,
    confirmNew,
    setConfirmNew,
    duplicateReason,
    setDuplicateReason,
    canSelectProvince,
    provinceId,
    setSelectedProvince,
    isCity,
    province,
    selectableProvinces,
    cities,
    needsDistrictAssignment,
    resetDuplicateState,
    checkDuplicate,
    saveDraft,
    restoreDraft,
    deleteDraft,
    submit,
  };
}
