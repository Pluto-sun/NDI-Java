import { currentIndustryProduct, industryProducts } from '../../../shared/projects/industryProduct';
import { cleanLedgerQuery, type LedgerRules } from '../../../shared/ui/ledgerState';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { projectFilterKey } from '../../../shared/projects/api';
import type { ReferenceData } from '../../../shared/projects/types';

export const projectLedgerRules: LedgerRules = {
  projectName: 'text',
  projectCode: 'text',
  responsiblePersonName: 'text',
  stages: 'id',
  stage: 'id',
  industryCodes: 'id',
  industryCode: 'id',
  signingSubjectCodes: 'id',
  signingSubjectCode: 'id',
  productCodes: 'id',
  provinceIds: 'id',
  provinceId: 'id',
  cityIds: 'id',
  cityId: 'id',
  stageMode: ['active', 'all'],
  industryProduct: industryProducts,
  coCreationBenchmark: ['true', 'false'],
  opportunityDateStart: 'date',
  opportunityDateEnd: 'date',
  sortField: 'id',
  sortDirection: ['asc', 'desc', 'ASC', 'DESC'],
};

export interface ProjectFilterValues {
  projectName: string;
  projectCode: string;
  stages: string[];
  industryCodes: string[];
  industryProduct: string;
  coCreationBenchmark: string;
  signingSubjectCodes: string[];
  productCodes: string[];
  provinceIds: string[];
  cityIds: string[];
  responsiblePersonName: string;
  opportunityDateStart: string;
  opportunityDateEnd: string;
}

export interface ProjectListQuery extends ProjectFilterValues {
  stageMode?: string;
  page: number;
  sortField: string;
  sortDirection: string;
}

export const EMPTY_PROJECT_FILTERS: ProjectFilterValues = {
  projectName: '',
  projectCode: '',
  stages: [],
  industryCodes: [],
  industryProduct: '',
  coCreationBenchmark: '',
  signingSubjectCodes: [],
  productCodes: [],
  provinceIds: [],
  cityIds: [],
  responsiblePersonName: '',
  opportunityDateStart: '',
  opportunityDateEnd: '',
};

function readDraft(draftKey: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function useProjectQuery(reference: ReferenceData, userId: string) {
  const [rawParams, setSearchParams] = useSearchParams();
  const ledgerRules = useMemo<LedgerRules>(
    () => ({
      ...projectLedgerRules,
      stages: reference.stages.map((s) => s.code),
      stage: reference.stages.map((s) => s.code),
      provinceIds: reference.readableProvinceIds,
      provinceId: reference.readableProvinceIds,
      cityIds: reference.readableCityIds,
      cityId: reference.readableCityIds,
      signingSubjectCodes: ['PROVINCE_SIGN', 'DS_SIGN'],
      signingSubjectCode: ['PROVINCE_SIGN', 'DS_SIGN'],
    }),
    [reference],
  );
  const searchParams = useMemo(
    () => cleanLedgerQuery(rawParams.toString(), ledgerRules).params,
    [rawParams, ledgerRules],
  );
  const location = useLocation();
  const draftKey = `ndi.project-list-draft:${userId}:/opportunities${location.search}`;

  const legacyCityId = searchParams.get('cityId')?.split(',').find(Boolean);
  const legacyProvinceId = legacyCityId
    ? reference.cities.find((city) => city.id === legacyCityId)?.provinceId
    : undefined;

  const query = useMemo<ProjectListQuery>(() => {
    const selected = (field: string, legacy: string) => [
      ...new Set(
        [...searchParams.getAll(field), ...searchParams.getAll(legacy)]
          .flatMap((value) => value.split(','))
          .filter(Boolean),
      ),
    ];
    const provinceIds = selected('provinceIds', 'provinceId');
    const cityIds = selected('cityIds', 'cityId');
    if (!provinceIds.length && legacyProvinceId) provinceIds.push(legacyProvinceId);
    return {
      sortField: searchParams.get('sortField') ?? '',
      sortDirection: searchParams.get('sortDirection') ?? '',
      productCodes: searchParams.getAll('productCodes'),
      page: Math.max(0, Math.min(100000, Number(searchParams.get('page')) || 0)),
      projectName: searchParams.get('projectName') ?? '',
      stages: selected('stages', 'stage'),
      projectCode: searchParams.get('projectCode') ?? '',
      industryCodes: selected('industryCodes', 'industryCode'),
      stageMode: searchParams.get('stageMode') ?? '',
      industryProduct: currentIndustryProduct(searchParams.get('industryProduct')),
      coCreationBenchmark: searchParams.get('coCreationBenchmark') ?? '',
      signingSubjectCodes: selected('signingSubjectCodes', 'signingSubjectCode'),
      provinceIds,
      cityIds,
      responsiblePersonName: searchParams.get('responsiblePersonName') ?? '',
      opportunityDateStart: searchParams.get('opportunityDateStart') ?? '',
      opportunityDateEnd: searchParams.get('opportunityDateEnd') ?? '',
    };
  }, [searchParams, legacyProvinceId]);

  const setQuery = useCallback(
    (
      value: ProjectListQuery | ((current: ProjectListQuery) => ProjectListQuery),
      appliedDraft?: ProjectFilterValues,
    ) => {
      const next = typeof value === 'function' ? value(query) : value;
      const params = new URLSearchParams();
      const size = searchParams.get('size');
      if (size) params.set('size', size);
      Object.entries(next).forEach(([key, entry]) => {
        if (Array.isArray(entry)) {
          entry.forEach((id) => params.append(projectFilterKey(key), id));
        } else if (entry !== '' && !(key === 'page' && entry === 0)) {
          params.set(key, String(entry));
        }
      });
      if (appliedDraft) {
        const search = params.toString();
        sessionStorage.setItem(
          `ndi.project-list-draft:${userId}:/opportunities${search ? `?${search}` : ''}`,
          JSON.stringify(appliedDraft),
        );
      }
      setSearchParams(params);
    },
    [query, searchParams, setSearchParams, userId],
  );

  const restoreDraft = () => {
    const savedDraft = readDraft(draftKey);
    const draftString = (key: keyof ProjectFilterValues, fallback: string) =>
      typeof savedDraft?.[key] === 'string' ? String(savedDraft[key]) : fallback;
    const draftArray = (key: keyof ProjectFilterValues, fallback: string[]) => {
      const value = savedDraft?.[key];
      return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : fallback;
    };
    return {
      projectName: draftString('projectName', query.projectName),
      projectCode: draftString('projectCode', query.projectCode),
      stages: draftArray('stages', query.stages),
      industryCodes: draftArray('industryCodes', query.industryCodes),
      industryProduct: currentIndustryProduct(
        draftString('industryProduct', query.industryProduct),
      ),
      coCreationBenchmark: draftString('coCreationBenchmark', query.coCreationBenchmark),
      signingSubjectCodes: draftArray('signingSubjectCodes', query.signingSubjectCodes),
      productCodes: draftArray('productCodes', query.productCodes),
      provinceIds: draftArray('provinceIds', query.provinceIds),
      cityIds: draftArray('cityIds', query.cityIds),
      responsiblePersonName: draftString('responsiblePersonName', query.responsiblePersonName),
      opportunityDateStart: draftString('opportunityDateStart', query.opportunityDateStart),
      opportunityDateEnd: draftString('opportunityDateEnd', query.opportunityDateEnd),
    };
  };
  const [draftFilters, updateDraftFilters] = useState<ProjectFilterValues>(restoreDraft);
  // Persist user edits synchronously; restoration must never write an old draft to a new URL/account.
  const setDraftFilters = useCallback(
    (next: ProjectFilterValues) => {
      sessionStorage.setItem(draftKey, JSON.stringify(next));
      updateDraftFilters(next);
    },
    [draftKey],
  );

  const lastAppliedQuery = useRef({ query, userId });
  useLayoutEffect(() => {
    if (lastAppliedQuery.current.query === query && lastAppliedQuery.current.userId === userId)
      return;
    lastAppliedQuery.current = { query, userId };
    // A background list also sees the detail URL; restore the draft for the returning URL.
    updateDraftFilters(restoreDraft());
  }, [query, userId, draftKey]);

  const applyFilters = useCallback(
    (next: ProjectFilterValues) => {
      updateDraftFilters(next);
      setQuery(
        {
          stageMode: query.stageMode,
          sortField: query.sortField,
          sortDirection: query.sortDirection,
          page: 0,
          ...next,
        },
        next,
      );
    },
    [query.stageMode, query.sortDirection, query.sortField, setQuery],
  );

  const resetFilters = useCallback(() => {
    sessionStorage.removeItem(draftKey);
    updateDraftFilters(EMPTY_PROJECT_FILTERS);
    setQuery(
      {
        sortField: '',
        sortDirection: '',
        page: 0,
        ...EMPTY_PROJECT_FILTERS,
      },
      EMPTY_PROJECT_FILTERS,
    );
  }, [draftKey, setQuery]);

  const saveDraftToSession = useCallback(() => {
    sessionStorage.setItem(draftKey, JSON.stringify(draftFilters));
  }, [draftFilters, draftKey]);

  return {
    query,
    setQuery,
    setSearchParams,
    rawParams,
    ledgerRules,
    searchParams,
    location,
    draftFilters,
    setDraftFilters,
    applyFilters,
    resetFilters,
    saveDraftToSession,
    returnTo: `/opportunities${location.search}`,
  };
}
