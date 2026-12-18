import { LedgerListPage } from '../../shared/ui/LedgerListPage';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { downloadBlob } from '../../shared/util/downloadAttachment';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { Select } from '../../shared/ui/Select';
import { MultiSelect } from '../../shared/ui/MultiSelect';
import { resolveIndustryLabel, resolveProjectIndustries } from './projectIndustryOptions';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { projectFilterKey, projectsApi } from './api';
import type { ExportTask, ProjectSummary, ReferenceData } from './types';
import type { Page } from '../../shared/api/http';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { amount } from '../../shared/ui/format';
import { ProjectExportFieldPicker } from './ProjectExportFieldPicker';
import { Modal } from '../../shared/ui/Modal';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { ListPagination } from '../../shared/ui/ListPagination';
import { ProjectNationalKpis } from '../../shared/ui/ListNationalKpis';
import { usePermissions } from '../../shared/auth/PermissionContext';

const productShortNames: Record<string, string> = {
  NETWORK: '5G',
  GEWU: '格物',
  WANGWU: '万悟',
  BIG_DATA: '大数据',
};

const emptyAdvanced = {
  responsiblePersonName: '',
  opportunityDateStart: '',
  opportunityDateEnd: '',
};

export function ProjectsPage({
  reference,
  userId,
  admin,
}: {
  reference: ReferenceData;
  userId: string;
  admin: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('projects:export');
  const canImport = hasPermission('projects:import');
  const canCreate = hasPermission('projects:create');
  const location = useLocation();
  const draftKey = `ndi.project-list-draft:${userId}:/projects${location.search}`;
  const [savedDraft] = useState<Record<string, unknown> | null>(() => {
    try {
      const value: unknown = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
      return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  });
  const draftString = (key: string, fallback: string) =>
    typeof savedDraft?.[key] === 'string' ? String(savedDraft[key]) : fallback;
  const legacyCityId = searchParams.get('cityId')?.split(',').find(Boolean);
  const legacyProvinceId = legacyCityId
    ? reference.cities.find((city) => city.id === legacyCityId)?.provinceId
    : undefined;
  const query = useMemo(() => {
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
      coCreationBenchmark: searchParams.get('coCreationBenchmark') ?? '',
      signingSubjectCodes: selected('signingSubjectCodes', 'signingSubjectCode'),
      provinceIds,
      cityIds,
      ...(Object.fromEntries(
        Object.keys(emptyAdvanced).map((key) => [key, searchParams.get(key) ?? '']),
      ) as typeof emptyAdvanced),
    };
  }, [searchParams, legacyProvinceId]);
  function setQuery(value: typeof query | ((current: typeof query) => typeof query)) {
    const next = typeof value === 'function' ? value(query) : value;
    const params = new URLSearchParams();
    Object.entries(next).forEach(([key, value]) => {
      if (Array.isArray(value)) value.forEach((id) => params.append(projectFilterKey(key), id));
      else if (value !== '' && !(key === 'page' && value === 0)) params.set(key, String(value));
    });
    setSearchParams(params);
  }
  const [name, setName] = useState(draftString('projectName', query.projectName));
  const [projectCode, setProjectCode] = useState(draftString('projectCode', query.projectCode));
  const draftLocations = (key: string, fallback: string[]) => {
    const value = savedDraft?.[key];
    return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : fallback;
  };
  const [stages, setStages] = useState(draftLocations('stages', query.stages));
  const [industryCodes, setIndustryCodes] = useState(
    draftLocations('industryCodes', query.industryCodes),
  );
  const [coCreationBenchmark, setCoCreationBenchmark] = useState(
    draftString('coCreationBenchmark', query.coCreationBenchmark),
  );
  const projectIndustries = useMemo(
    () => resolveProjectIndustries(reference.industries),
    [reference.industries],
  );
  const [signingSubjectCodes, setSigningSubjectCodes] = useState(
    draftLocations('signingSubjectCodes', query.signingSubjectCodes),
  );
  const [productCodes, setProductCodes] = useState(
    draftLocations('productCodes', query.productCodes),
  );
  const [provinceIds, setProvinceIds] = useState(draftLocations('provinceIds', query.provinceIds));
  const [cityIds, setCityIds] = useState(draftLocations('cityIds', query.cityIds));
  const provinces = reference.provinces.filter((item) =>
    reference.readableProvinceIds.includes(item.id),
  );
  const cities =
    provinceIds.length === 1
      ? reference.cities.filter(
          (item) =>
            item.provinceId === provinceIds[0] && reference.readableCityIds.includes(item.id),
        )
      : [];
  const selectedCityIds = cityIds.filter((id) => cities.some((item) => item.id === id));
  const [advanced, setAdvanced] = useState({
    ...emptyAdvanced,
    ...Object.fromEntries(
      Object.keys(emptyAdvanced).map((key) => [
        key,
        draftString(key, query[key as keyof typeof emptyAdvanced]),
      ]),
    ),
  });
  const lastAppliedQuery = useRef(query);
  const invalidDateRange =
    !!advanced.opportunityDateStart &&
    !!advanced.opportunityDateEnd &&
    advanced.opportunityDateStart > advanced.opportunityDateEnd;
  useLayoutEffect(() => {
    if (lastAppliedQuery.current === query) return;
    lastAppliedQuery.current = query;
    setName(query.projectName);
    setProjectCode(query.projectCode);
    setStages(query.stages);
    setIndustryCodes(query.industryCodes);
    setCoCreationBenchmark(query.coCreationBenchmark);
    setSigningSubjectCodes(query.signingSubjectCodes);
    setProvinceIds(query.provinceIds);
    setProductCodes(query.productCodes);
    setCityIds(query.cityIds);
    setAdvanced({
      ...emptyAdvanced,
      ...Object.fromEntries(
        Object.keys(emptyAdvanced).map((key) => [key, query[key as keyof typeof emptyAdvanced]]),
      ),
    });
  }, [query]);
  const [reload, setReload] = useState(0);
  const filters = useRef<HTMLFormElement>(null);
  const keepOpenFilterVisible = useCallback(function keepOpenFilterVisible() {
    // 指标异步展开可能将已打开的筛选移出视口，在浮层判断锚点离屏前恢复可见。
    const trigger = filters.current?.querySelector(
      'button[aria-expanded="true"], select[aria-expanded="true"]',
    );
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    if (rect.bottom > window.innerHeight) trigger.scrollIntoView({ block: 'center' });
  }, []);
  const [kpisCollapsed, setKpisCollapsed] = useState(false);
  const [data, setData] = useState<Page<ProjectSummary> | null>(null);
  const [exportTask, setExportTask] = useState<ExportTask | null>(null);
  const [exportFields, setExportFields] = useState<string[] | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportReady, setExportReady] = useState(false);
  const currentFields = useRef(exportFields);
  currentFields.current = exportFields;
  const currentQuery = useRef(query);
  currentQuery.current = query;
  const [exportBusy, setExportBusy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const batch = useBatchDelete(
    admin,
    'PROJECTS',
    searchParams.toString(),
    data?.items ?? [],
    () => {
      if (query.page) setQuery({ ...query, page: 0 });
      else setReload((value) => value + 1);
    },
  );
  const returnTo = `/projects${location.search}`;
  const listScroll = useLedgerScroll(!busy && !!data);

  useEffect(() => {
    let active = true;
    setBusy(true);
    // 新查询不继续展示上一组条件的下载入口。
    setExportTask(null);
    projectsApi
      .list({ ...query, includeTerminated: true })
      .then((result) => {
        if (active) {
          setData(result);
          setError('');
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '项目加载失败');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [query, reload]);

  useEffect(() => {
    setExportTask(null);
  }, [exportFields]);

  useEffect(() => {
    if (!exportTask || !['PENDING', 'RUNNING'].includes(exportTask.status)) return;
    let active = true;
    const taskQuery = currentQuery.current;
    const taskFields = currentFields.current;
    const timer = window.setInterval(() => {
      void projectsApi
        .exportTask(exportTask.id)
        .then((result) => {
          if (active && currentQuery.current === taskQuery && currentFields.current === taskFields)
            setExportTask(result);
        })
        .catch((cause) => {
          if (active && currentQuery.current === taskQuery && currentFields.current === taskFields)
            setError(cause instanceof Error ? cause.message : '导出状态获取失败');
        });
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [exportTask]);

  async function exportCurrent() {
    if (!exportFields?.length) return;
    const appliedQuery = query;
    const appliedFields = exportFields;
    setExportBusy(true);
    setError('');
    try {
      const { page: _page, ...filter } = query;
      void _page;
      const result = await projectsApi.exportProjects(
        { ...filter, includeTerminated: true },
        appliedFields,
      );
      if (currentQuery.current === appliedQuery && currentFields.current === appliedFields) {
        setExportTask(result);
        setExportOpen(false);
      }
    } catch (cause) {
      if (currentQuery.current === appliedQuery && currentFields.current === appliedFields)
        setError(cause instanceof Error ? cause.message : '导出提交失败');
    } finally {
      setExportBusy(false);
    }
  }

  async function download() {
    if (!exportTask) return;
    const appliedQuery = query;
    const appliedFields = exportFields;
    try {
      const file = await projectsApi.exportDownload(exportTask.id);
      if (currentQuery.current === appliedQuery && currentFields.current === appliedFields)
        downloadBlob(file, `projects-${exportTask.id}.csv`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'CSV 下载失败');
    }
  }

  const label = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;
  return (
    <LedgerListPage className="project-list-page">
      <div className="page-heading project-list-heading">
        <div className="page-heading-start">
          <button
            type="button"
            className="secondary-button project-list-kpi-toggle"
            aria-expanded={!kpisCollapsed}
            aria-controls="project-kpi-overview"
            onClick={() => setKpisCollapsed((collapsed) => !collapsed)}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M3.5 6 8 10.5 12.5 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {kpisCollapsed ? '展开指标与阶段分布' : '收起指标与阶段分布'}
          </button>
        </div>
        <div className="inline-actions">
          {canExport && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setError('');
                setExportReady(false);
                setExportOpen(true);
              }}
              disabled={exportBusy}
            >
              {exportBusy ? '提交中…' : '按当前条件导出 CSV'}
            </button>
          )}
          {canImport && (
            <Link
              className={canCreate ? 'secondary-button' : 'primary-button'}
              to="/projects/import"
            >
              项目导入
            </Link>
          )}
          {canCreate && (
            <Link className="primary-button" to="/projects/new">
              新建项目
            </Link>
          )}
        </div>
      </div>
      {!kpisCollapsed && (
        <ProjectNationalKpis
          id="project-kpi-overview"
          stages={reference.stages}
          onReady={keepOpenFilterVisible}
        />
      )}
      <form
        ref={filters}
        className="filter-bar project-list-filters"
        aria-label="项目筛选"
        onSubmit={(event) => {
          event.preventDefault();
          if (invalidDateRange) {
            event.currentTarget
              .querySelector<HTMLInputElement>('input[name="opportunityDateEnd"]')
              ?.focus();
            return;
          }
          setQuery({
            sortField: query.sortField,
            sortDirection: query.sortDirection,
            page: 0,
            projectName: name,
            stages,
            projectCode,
            industryCodes,
            coCreationBenchmark,
            signingSubjectCodes,
            productCodes,
            provinceIds,
            cityIds: selectedCityIds,
            ...advanced,
          });
        }}
      >
        <label className="project-name-filter filter-w-lg">
          项目名称
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="输入项目名称"
          />
        </label>
        <MultiSelect
          className="filter-w-sm"
          label="当前阶段"
          values={stages}
          options={reference.stages.map(({ code, label }) => ({ value: code, label }))}
          onChange={setStages}
        />
        <MultiSelect
          className="filter-w-sm"
          label="签约主体"
          values={signingSubjectCodes}
          options={[
            { value: 'PROVINCE_SIGN', label: '省分签约' },
            { value: 'DS_SIGN', label: '数科签约' },
          ]}
          onChange={setSigningSubjectCodes}
        />
        <MultiSelect
          className="filter-w-sm"
          label="归属省分"
          values={provinceIds}
          options={provinces.map((item) => ({ value: item.id, label: item.name }))}
          onChange={(ids) => {
            setProvinceIds(ids);
            setCityIds((previous) =>
              ids.length === 1
                ? previous.filter((id) =>
                    reference.cities.some((city) => city.id === id && city.provinceId === ids[0]),
                  )
                : [],
            );
          }}
        />
        <MultiSelect
          className="filter-w-sm"
          label="归属地市／区县"
          values={selectedCityIds}
          disabledReason={provinceIds.length === 1 ? undefined : '请先单选省分'}
          options={cities.map((item) => ({
            value: item.id,
            label: item.legacyMunicipalityCity ? item.name + '（未细分区县）' : item.name,
          }))}
          onChange={setCityIds}
        />
        <MultiSelect
          className="filter-w-sm"
          label="产品类别"
          values={productCodes}
          options={reference.categories.map(({ code, label }) => ({ value: code, label }))}
          onChange={setProductCodes}
        />
        <label className="filter-w-md">
          项目编号
          <input
            value={projectCode}
            onChange={(event) => setProjectCode(event.target.value)}
            placeholder="输入项目编号"
          />
        </label>
        <label className="filter-w-date">
          项目日期起
          <input
            type="date"
            min="1000-01-01"
            max="9999-12-31"
            aria-invalid={invalidDateRange}
            aria-describedby="project-date-hint"
            value={advanced.opportunityDateStart}
            onChange={(event) =>
              setAdvanced({ ...advanced, opportunityDateStart: event.target.value })
            }
          />
        </label>
        <label className="filter-w-date">
          项目日期止
          <input
            type="date"
            name="opportunityDateEnd"
            min="1000-01-01"
            max="9999-12-31"
            aria-invalid={invalidDateRange}
            aria-describedby="project-date-hint"
            value={advanced.opportunityDateEnd}
            onChange={(event) =>
              setAdvanced({ ...advanced, opportunityDateEnd: event.target.value })
            }
          />
        </label>
        <p
          id="project-date-hint"
          className={invalidDateRange ? 'project-date-error' : 'sr-only'}
          role={invalidDateRange ? 'alert' : undefined}
        >
          {invalidDateRange
            ? '项目日期起不得晚于项目日期止。'
            : '按 Asia/Shanghai 自然日筛选；项目日期只在创建、导入或审批通过时更新，旧日期未恢复的项目不纳入日期范围查询。'}
        </p>
        <MultiSelect
          className="filter-w-sm"
          label="所属行业"
          values={industryCodes}
          options={projectIndustries.map(({ code, label }) => ({ value: code, label }))}
          onChange={setIndustryCodes}
        />
        <label className="filter-w-xs">
          是否共创标杆
          <Select
            aria-label="是否共创标杆"
            value={coCreationBenchmark}
            onChange={(event) => setCoCreationBenchmark(event.target.value)}
          >
            <option value="">全部</option>
            <option value="true">是</option>
            <option value="false">否</option>
          </Select>
        </label>
        <label className="filter-w-md">
          项目负责人
          <input
            maxLength={100}
            value={advanced.responsiblePersonName}
            onChange={(event) =>
              setAdvanced({ ...advanced, responsiblePersonName: event.target.value })
            }
            placeholder="按负责人姓名查找"
          />
        </label>

        <div className="inline-actions filter-actions project-filter-actions">
          <button type="submit" className="primary-button">
            查询
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              sessionStorage.removeItem(draftKey);
              setName('');
              setProjectCode('');
              setStages([]);
              setIndustryCodes([]);
              setCoCreationBenchmark('');
              setSigningSubjectCodes([]);
              setProductCodes([]);
              setProvinceIds([]);
              setCityIds([]);
              setAdvanced(emptyAdvanced);
              setQuery({
                sortField: '',
                sortDirection: '',
                page: 0,
                projectName: '',
                stages: [],
                projectCode: '',
                industryCodes: [],
                coCreationBenchmark: '',
                signingSubjectCodes: [],
                productCodes: [],
                provinceIds: [],
                cityIds: [],
                ...emptyAdvanced,
              });
            }}
          >
            重置筛选
          </button>
        </div>
      </form>
      {exportOpen && (
        <Modal title="配置项目导出" busy={exportBusy} onClose={() => setExportOpen(false)}>
          <h2 tabIndex={-1}>导出字段设置</h2>
          <ProjectExportFieldPicker
            selected={exportFields}
            onChange={setExportFields}
            onReady={setExportReady}
          />
          {error && <Feedback tone="error">{error}</Feedback>}
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={exportBusy}
              onClick={() => setExportOpen(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={exportBusy || !exportReady || !exportFields?.length}
              onClick={() => void exportCurrent()}
            >
              {exportBusy ? '提交中…' : '生成导出文件'}
            </button>
          </div>
        </Modal>
      )}
      {exportTask && (
        <div className="project-export-status">
          <span role="status">
            导出任务：{exportTask.status}
            {exportTask.status === 'COMPLETED' ? ` · ${exportTask.rowCount} 条` : ''}
            {exportTask.errorMessage ? ` · ${exportTask.errorMessage}` : ''}
          </span>
          {exportTask.status === 'COMPLETED' && (
            <button
              type="button"
              className="primary-button compact-button"
              onClick={() => void download()}
            >
              下载 CSV
            </button>
          )}
        </div>
      )}
      {error && <Feedback tone="error">{error}</Feedback>}
      {busy ? (
        <Loading />
      ) : (
        <div className="panel table-panel project-list-panel">
          <PersonalizedTable
            heading={
              <h2>
                项目清单 <span>共 {data?.totalElements ?? 0} 个项目</span>
              </h2>
            }
            list="PROJECTS"
            accountId={userId}
            label="项目清单"
            className="project-list-table"
            scrollLabel="项目清单表格，可横向滚动"
            rows={data?.items ?? []}
            scrollRef={listScroll.table}
            selection={admin ? batch : undefined}
            columns={[
              {
                id: 'name',
                label: '项目名称',
                width: 280,
                cell: (project) => <TruncatedText text={project.projectName} />,
              },
              {
                id: 'location',
                label: '归属',
                width: 190,
                cell: (project) => (
                  <TruncatedText
                    text={[
                      reference.provinces.find((item) => item.id === project.provinceId)?.name,
                      reference.cities.find((item) => item.id === project.cityId)?.name,
                    ]
                      .filter(Boolean)
                      .join(' / ')}
                  />
                ),
              },
              {
                id: 'customer',
                label: '客户',
                width: 170,
                cell: (project) => <TruncatedText text={project.customerName || '未填写'} />,
              },
              {
                id: 'stage',
                label: '阶段',
                width: 100,
                cell: (project) => (
                  <span className={`stage stage-${project.currentStageCode.toLowerCase()}`}>
                    {label(project.currentStageCode)}
                  </span>
                ),
              },
              {
                id: 'category',
                label: '类别',
                width: 140,
                cell: (project) => (
                  <TruncatedText
                    text={
                      project.categoryAmounts
                        .map(({ categoryCode }) => productShortNames[categoryCode] ?? categoryCode)
                        .join('、') || '—'
                    }
                  />
                ),
              },
              {
                id: 'signing-subject',
                label: '签约主体',
                width: 110,
                cell: (project) =>
                  project.signingSubjectCode === 'DS_SIGN' ? '数科签约' : '省分签约',
              },
              {
                id: 'total',
                label: '预计总金额',
                width: 112,
                cellClassName: 'number',
                cell: (project) => <TruncatedText text={amount(project.totalAmount)} />,
              },
              {
                id: 'owners',
                label: '项目负责人',
                width: 175,
                cell: (project) => (
                  <TruncatedText
                    text={
                      project.responsiblePersons?.map((person) => person.name).join('；') || '—'
                    }
                  />
                ),
              },
              {
                id: 'month',
                label: '项目所属月份',
                width: 120,
                cell: (project) => project.attributionMonth?.slice(0, 7) ?? '—',
              },
              {
                id: 'industry',
                label: '行业',
                width: 120,
                cell: (project) => (
                  <TruncatedText
                    text={resolveIndustryLabel(project.industryCode, reference.industries)}
                  />
                ),
              },
              {
                id: 'co-creation-benchmark',
                label: '是否共创标杆',
                width: 110,
                cell: (project) => (project.coCreationBenchmark ? '是' : '否'),
              },
            ]}
            actions={(project) => (
              <Link
                className="secondary-button compact-button"
                aria-label={`详情：${project.projectName}`}
                to={{
                  pathname: `/projects/${project.id}`,
                  search: location.search
                    ? new URLSearchParams({ from: location.search }).toString()
                    : undefined,
                }}
                state={{ projectListReturnTo: returnTo }}
                onClick={() => {
                  listScroll.remember();
                  sessionStorage.setItem(
                    draftKey,
                    JSON.stringify({
                      projectName: name,
                      stages,
                      projectCode,
                      industryCodes,
                      coCreationBenchmark,
                      signingSubjectCodes,
                      productCodes,
                      provinceIds,
                      cityIds: selectedCityIds,
                      ...advanced,
                    }),
                  );
                }}
              >
                详情
              </Link>
            )}
          />
          {data?.items.length === 0 && <div className="empty-state">暂无符合条件的项目</div>}
          <ListPagination
            label="项目列表"
            page={data?.page ?? 0}
            totalPages={data?.totalPages ?? 0}
            totalElements={data?.totalElements ?? 0}
            onPageChange={(page) => setQuery((current) => ({ ...current, page }))}
          />
        </div>
      )}
    </LedgerListPage>
  );
}
