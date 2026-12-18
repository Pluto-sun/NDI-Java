import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { useMemo } from 'react';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Select } from '../../shared/ui/Select';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { LedgerListPage } from '../../shared/ui/LedgerListPage';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { RecognitionForm } from './RevenueDetailPage';
import { MonthMultiSelect, MultiSelect } from '../../shared/ui/MultiSelect';
import { filterPage, useLedgerFilterDraft } from '../../shared/ui/ledgerFilters';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { revenueText } from './format';
import {
  changeSourceField,
  integratedAreaName,
  revenueProjectStatuses,
  sourceFieldOptions,
} from './sourceOptions';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { RevenueFieldsForm } from './RevenueFieldsForm';
import { revenueApi, stateLabels, money, type Reference, type Listing, type Entry } from './api';
import './revenue.css';
import { ListPagination } from '../../shared/ui/ListPagination';
import { RevenueNationalKpis } from '../../shared/ui/ListNationalKpis';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { usePermissions } from '../../shared/auth/PermissionContext';
export { RevenueDetailPage } from './RevenueDetailPage';
const message = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请稍后重试');

export function RevenueListPage({ admin, accountId }: { admin: boolean; accountId: string }) {
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('revenue:export');
  const canImport = hasPermission('revenue:import');
  const canCreate = hasPermission('revenue:create');
  const canInitiate = hasPermission('approval.revenue_recognition:initiate');
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const draft = useLedgerFilterDraft(query);
  const [reference, setReference] = useState<Reference | null>(null),
    [data, setData] = useState<Listing | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [recognizing, setRecognizing] = useState<Entry | null>(null);
  const [notice, setNotice] = useState('');
  const listScroll = useLedgerScroll(!loading && !!data);
  const batch = useBatchDelete(admin, 'REVENUE', query, data?.items ?? [], () => {
    if (data?.page && data.items.length) setParams(filterPage(params, 0));
    else setReload((value) => value + 1);
  });
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([revenueApi.reference(), revenueApi.list(new URLSearchParams(query))])
      .then(([r, d]) => {
        if (active) {
          setReference(r);
          setData(d);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, reload]);
  return (
    <LedgerListPage className="revenue-list-page">
      <div className="page-heading revenue-list-heading">
        <div className="inline-actions">
          {canExport && (
            <CsvExportButton root="/api/v1/revenue/entries" query={query} filename="计收列表" />
          )}
          {canImport && (
            <Link className="secondary-button" to="/revenue/import">
              计收导入
            </Link>
          )}
          {canCreate && (
            <Link className="primary-button" to="/revenue/new">
              新增计收
            </Link>
          )}
        </div>
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <RevenueNationalKpis />
      <form
        className="filter-bar revenue-list-filters"
        aria-label="计收筛选"
        onSubmit={(e) => {
          e.preventDefault();
          setParams(draft.apply());
        }}
      >
        <MonthMultiSelect
          className="filter-w-sm"
          label="费用账期"
          values={[...new Set([...draft.values('month'), ...draft.values('feeMonth')])]}
          onChange={(values) => {
            draft.change('feeMonth', []);
            draft.change('month', values);
          }}
        />
        <MultiSelect
          className="filter-w-xs"
          label="三化分类"
          values={draft.values('category')}
          options={['网络化', '数字化', '智能化'].map((label) => ({ value: label, label }))}
          onChange={(values) => draft.change('category', values)}
        />
        <MultiSelect
          className="filter-w-sm"
          label="省份／具体组织"
          values={draft.values('province')}
          options={[
            ...(reference?.filterProvinces ?? reference?.provinces ?? []).map(({ id, name }) => ({
              value: id,
              label: name,
            })),
            ...(reference?.specialSources === false
              ? []
              : [
                  { value: 'ORGANIZATION', label: '具体组织' },
                  { value: 'DS_TECH', label: '数科' },
                  { value: 'UNASSIGNED', label: '未归属' },
                ]),
          ]}
          onChange={(values) => draft.change('province', values)}
        />
        <label className="filter-w-md">
          地市／组织
          <input
            value={draft.text('organization')}
            maxLength={300}
            placeholder="输入地市或组织名称"
            onChange={(event) => draft.change('organization', event.target.value)}
          />
        </label>
        <MultiSelect
          className="filter-w-sm"
          label="办理状态"
          values={draft.values('state')}
          options={Object.entries(stateLabels).map(([value, label]) => ({ value, label }))}
          onChange={(values) => draft.change('state', values)}
        />
        <label className="revenue-search filter-w-lg">
          项目／客户／合同／条款
          <input
            value={draft.text('search')}
            maxLength={300}
            placeholder="输入项目、客户、合同或条款关键词"
            onChange={(e) => draft.change('search', e.target.value)}
          />
        </label>
        <div className="inline-actions filter-actions revenue-filter-actions">
          <button className="primary-button" disabled={loading}>
            查询
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              draft.reset();
              setParams({});
            }}
          >
            重置
          </button>
        </div>
      </form>
      {recognizing && reference && (
        <RecognitionForm
          entry={recognizing}
          reference={reference}
          onClose={() => setRecognizing(null)}
          onSaved={() => {
            setRecognizing(null);
            setNotice('认定申请已提交');
            setReload((current) => current + 1);
          }}
        />
      )}
      {data ? (
        <>
          <section className="revenue-summary" aria-label="当前筛选汇总" aria-busy={loading}>
            <div>
              <span>明细数</span>
              <strong>{data.summary.total}</strong>
            </div>
            <div>
              <span>未认定（含待审）</span>
              <strong>{data.summary.unrecognized}</strong>
            </div>
            <div>
              <span>已认定（含修改待审）</span>
              <strong>{data.summary.recognized}</strong>
            </div>
            <div>
              <span>待审核</span>
              <strong>{data.summary.pending}</strong>
            </div>
            <div className="revenue-summary-amount">
              <span>生效认定金额（元）</span>
              <strong>{money(data.summary.recognizedAmount)}</strong>
            </div>
          </section>
          <section
            className="panel revenue-list-panel"
            aria-labelledby="revenue-list-title"
            aria-busy={loading}
          >
            <PersonalizedTable
              heading={
                <h2 id="revenue-list-title">
                  计收明细 <span>共 {data.totalElements} 条 · 元</span>
                </h2>
              }
              list="REVENUE"
              accountId={accountId}
              label="计收明细清单"
              className="revenue-list-table"
              scrollClassName="revenue-list-scroll"
              scrollLabel="计收明细横向滚动区域"
              rows={data.items}
              scrollRef={listScroll.table}
              actionWidth={data.items.some((entry) => entry.canRecognize) ? 132 : 76}
              selection={admin ? batch : undefined}
              columns={[
                {
                  id: 'fee-month',
                  label: '费用账期',
                  width: 90,
                  cell: (e) => <TruncatedText text={revenueText(e.feeMonth)} />,
                },
                {
                  id: 'province',
                  label: '省份',
                  width: 90,
                  cell: (e) => <TruncatedText text={revenueText(e.source['省份名称'])} />,
                  title: (e) => (!e.source['省份名称'] ? '未归属' : undefined),
                },
                {
                  id: 'city',
                  label: '地市／组织',
                  width: 150,
                  cell: (e) => <TruncatedText text={revenueText(e.source['地市/组织名称'])} />,
                },
                {
                  id: 'source-project',
                  label: '来源项目',
                  width: 240,
                  cellClassName: 'revenue-project-name',
                  cell: (e) => <TruncatedText text={revenueText(e.source['项目名称'])} />,
                },
                {
                  id: 'category',
                  label: '三化分类',
                  width: 88,
                  cell: (e) => <TruncatedText text={revenueText(e.source['三化分类'])} />,
                },
                {
                  id: 'customer',
                  label: '客户',
                  width: 160,
                  cell: (e) => (
                    <TruncatedText
                      text={revenueText(e.source['客户名称'] || e.source['自然客户名称'])}
                    />
                  ),
                },
                {
                  id: 'contract',
                  label: '合同编号',
                  width: 150,
                  cell: (e) => <TruncatedText text={revenueText(e.contractNo)} />,
                },
                {
                  id: 'clause',
                  label: '条款编号',
                  width: 72,
                  cell: (e) => <TruncatedText text={revenueText(e.clauseNo)} />,
                },
                {
                  id: 'clause-amount',
                  label: '条款金额（元）',
                  width: 200,
                  className: 'revenue-numeric',
                  cell: (e) => money(e.clauseAmount),
                },
                {
                  id: 'source-amount',
                  label: '来源本月计收（元）',
                  width: 200,
                  className: 'revenue-numeric',
                  cell: (e) => money(e.sourceAmount),
                },
                {
                  id: 'recognized-amount',
                  label: '认定金额（元）',
                  width: 200,
                  className: 'revenue-numeric',
                  cellClassName: 'revenue-recognized-amount',
                  cell: (e) => money(e.recognition?.amount),
                },
                {
                  id: 'reported-project',
                  label: '通报项目名称',
                  width: 220,
                  cell: (e) => (
                    <TruncatedText text={revenueText(e.recognition?.reportedProjectName)} />
                  ),
                },
                {
                  id: 'integrated-province',
                  label: '对应省分（集成）',
                  width: 135,
                  cell: (e) => (
                    <TruncatedText
                      text={revenueText(integratedAreaName(e.recognition, reference))}
                    />
                  ),
                },
                {
                  id: 'state',
                  label: '办理状态',
                  width: 120,
                  cell: (e) => (
                    <span
                      className={`status-badge revenue-state revenue-state-${e.state.toLowerCase()}`}
                    >
                      {stateLabels[e.state]}
                    </span>
                  ),
                },
              ]}
              actions={(e) => (
                <div className="admin-row-actions">
                  <Link
                    className="secondary-button compact-button"
                    title={`查看计收详情：${e.source['项目名称'] || e.contractNo || e.feeMonth || '未填写费用账期'}`}
                    onClick={listScroll.remember}
                    to={`/revenue/${e.id}?from=${encodeURIComponent('/revenue' + (query ? '?' + query : ''))}`}
                  >
                    详情
                  </Link>
                  {canInitiate && e.canRecognize && (
                    <button
                      type="button"
                      className="secondary-button compact-button"
                      disabled={loading || !reference}
                      onClick={() => {
                        setNotice('');
                        setRecognizing(e);
                      }}
                    >
                      认定
                    </button>
                  )}
                </div>
              )}
            />
            {data.items.length === 0 && (
              <div className="empty-state">
                <strong>暂无符合条件的计收明细</strong>
                <p>请调整筛选条件，或重置后查看全部记录。</p>
              </div>
            )}
            <ListPagination
              label="计收列表"
              disabled={loading}
              page={data.page}
              totalPages={data.totalPages}
              totalElements={data.totalElements}
              onPageChange={(page) => {
                setParams(filterPage(params, page));
              }}
            />
          </section>
        </>
      ) : (
        !error && <Loading />
      )}
    </LedgerListPage>
  );
}
export function NewRevenuePage() {
  const { hasPermission } = usePermissions();
  const canImport = hasPermission('revenue:import');
  const canRecognizeDirectly = hasPermission('revenue:direct_recognize');
  const [recognition, setRecognition] = useState<Record<string, string>>({});
  const [approverId, setApproverId] = useState('');

  const navigate = useNavigate();
  const [reference, setReference] = useState<Reference | null>(null),
    [values, setValues] = useState<Record<string, string>>({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    revenueApi
      .reference()
      .then((r) => {
        if (active) setReference(r);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const area = recognition['对应省分（集成）'] || '';
      const provinceId = reference?.provinces.find((p) => p.name === area)?.id ?? null;
      const entry = await revenueApi.create(
        values,
        recognition['认定金额']?.trim()
          ? {
              amount: recognition['认定金额'],
              reportedProjectName: recognition['通报项目名称'] || '',
              projectStatus: recognition['项目状态'] || '',
              integratedProvinceId: provinceId,
              integratedOrganization: provinceId ? null : area || null,
            }
          : null,
        approverId || undefined,
      );
      navigate(`/revenue/${entry.id}`);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form-page">
      <LedgerDetailActions>
        {canImport && (
          <Link className="secondary-button" to="/revenue/import">
            计收导入
          </Link>
        )}
      </LedgerDetailActions>
      {error && <Feedback tone="error">{error}</Feedback>}
      {reference?.canCreate ? (
        <form className="panel form-panel" onSubmit={submit}>
          <p className="subtle">
            新增支持数字化、智能化；网络化仅管理员和集团可导入。填写认定金额时须补齐其余认定信息；未填金额保存为未认定。
          </p>
          <RevenueFieldsForm
            reference={reference}
            values={values}
            onChange={(k, v) => setValues((old) => ({ ...old, [k]: v }))}
          />
          <section className="revenue-optional">
            <h2>认定信息（选填）</h2>
            <div className="facts-form facts-form-wide-label">
              {['认定金额', '通报项目名称', '项目状态', '对应省分（集成）'].map((field) => (
                <label key={field} className="facts-form-item">
                  <span className="facts-form-label">{field}</span>
                  <span className="facts-form-control">
                    {field === '认定金额' || field === '通报项目名称' ? (
                      <input
                        value={recognition[field] ?? ''}
                        onChange={(e) =>
                          setRecognition((old) => ({ ...old, [field]: e.target.value }))
                        }
                        required={field !== '认定金额' && !!recognition['认定金额']}
                        inputMode={field === '认定金额' ? 'decimal' : undefined}
                      />
                    ) : (
                      <Select
                        value={recognition[field] ?? ''}
                        required={!!recognition['认定金额']}
                        onChange={(e) =>
                          setRecognition((old) => ({ ...old, [field]: e.target.value }))
                        }
                      >
                        {[
                          '',
                          ...(field === '项目状态'
                            ? revenueProjectStatuses
                            : [
                                ...reference.provinces.map((p) => p.name),
                                ...reference.integratedOrganizations,
                              ]),
                        ].map((v) => (
                          <option key={v} value={v}>
                            {v || '请选择'}
                          </option>
                        ))}
                      </Select>
                    )}
                  </span>
                </label>
              ))}
            </div>
            {!canRecognizeDirectly && !!recognition['认定金额'] && (
              <CreationApprover value={approverId} onChange={setApproverId} />
            )}
            <p className="subtle">
              {canRecognizeDirectly
                ? '完整有效的认定信息保存后直接生效。'
                : '认定信息由指定审核人审核通过后生效。'}
            </p>
          </section>
          <div className="dialog-actions">
            <button className="primary-button" disabled={busy}>
              {busy ? '保存中…' : '创建计收明细'}
            </button>
          </div>
        </form>
      ) : reference ? (
        <Feedback tone="error">当前账号不能创建或导入计收。</Feedback>
      ) : (
        !error && <Loading />
      )}
    </div>
  );
}
export function ImportRevenuePage() {
  const [approverId, setApproverId] = useState('');
  const importApi = useMemo(
    () => tabularImportApi('/api/v1/revenue/entries', () => ({ approverId: approverId || null })),
    [approverId],
  );

  const [reference, setReference] = useState<Reference | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    revenueApi
      .importReference()
      .then((value) => {
        if (active) setReference(value);
      })
      .catch((cause) => {
        if (active) setError(message(cause));
      });
    return () => {
      active = false;
    };
  }, [revision]);
  if (error)
    return (
      <Feedback tone="error">
        {error}
        <button className="text-button" onClick={() => setRevision((value) => value + 1)}>
          重新加载导入字典
        </button>
      </Feedback>
    );
  if (!reference) return <Loading />;
  return (
    <ImportWizardPage
      config={{
        api: importApi,
        beforeConfirm: !reference.directRecognition ? (
          <CreationApprover value={approverId} onChange={setApproverId} optional />
        ) : undefined,
        title: '计收',
        province: {
          field: '省份名称',
          secondaryField: '对应省分（集成）',
          names: reference.provinces.map(({ name }) => name),
          cityField: '地市/组织名称',
        },
        amountUnit: '元',
        emptyValueLabel: '--',
        backTo: '/revenue',
        fieldOptions: (field, values) =>
          field === '对应省分（集成）'
            ? [
                '',
                ...reference.provinces.map((province) => province.name),
                ...reference.integratedOrganizations,
              ]
            : field === '项目状态'
              ? ['', ...revenueProjectStatuses]
              : sourceFieldOptions(field, values, reference, 'import'),
        changeRowField: (values, field, value) =>
          changeSourceField(values, field, value, reference),
        amountFields: ['条款金额', '产品本月计收不含税额/标品含税收入', '认定金额'],
        rowTitleFields: ['项目名称', '自然客户名称', '合同编号', '条款编号'],
        rowLocationFields: ['省份名称', '地市/组织名称'],
        rowFieldGroups: [
          {
            title: '账期与归属',
            fields: [
              '月账期',
              '费用账期',
              '省份名称',
              '地市/组织名称',
              '系统分类',
              '三化分类',
              '是否工业',
            ],
          },
          {
            title: '项目与客户',
            fields: [
              '业务号码/项目编号',
              '项目名称',
              '客户名称',
              '自然客户id',
              '自然客户名称',
              '项目经理ID',
              '项目经理',
            ],
          },
          {
            title: '合同与产品',
            fields: [
              '合同编号',
              '条款编号',
              '合同名称',
              '审签日期',
              '产品线',
              '产品线名称',
              '产品编码',
              '产品名称',
              '一级行业编码',
              '一级行业名称',
              '二级行业编码',
              '二级行业名称',
              '三级行业编码',
              '三级行业名称',
              '四级行业编码',
              '四级行业名称',
            ],
          },
          {
            title: '金额与认定',
            fields: [
              '条款金额',
              '税率',
              '产品本月计收不含税额/标品含税收入',
              '认定金额',
              '通报项目名称',
              '项目状态',
              '对应省分（集成）',
            ],
          },
        ],
        noDuplicateMessage:
          '网络化不参与重复校验；数字化、智能化按费用账期、合同编号、条款编号、业务号码/项目编号、自然客户名称、产品编码六字段判重，选填键为空仍参与判重。',
        uploadHint:
          '金额以元填写，四舍五入到分，支持负数冲减。必填费用账期、省份、产品名称和三化分类；数字化、智能化还须填写合同编号。网络化仅管理员和集团可导入。填写有效认定金额时，数字化、智能化须同时补齐通报项目名称、项目状态及对应省分（集成）。接口人须选择审核人。',
        previewHint: '金额依次显示条款金额、来源计收金额和认定金额，入库时四舍五入到分。',
      }}
    />
  );
}

function CreationApprover({
  value,
  onChange,
  optional = false,
}: {
  value: string;
  onChange: (id: string) => void;
  optional?: boolean;
}) {
  const [options, setOptions] = useState<{ id: string; displayName: string }[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    revenueApi
      .creationApprovers()
      .then((items) => {
        if (active) setOptions(items);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="form-grid">
      <label>
        指定审核人{optional ? '（所选行包含认定金额时必选）' : ' *'}
        <Select value={value} required={!optional} onChange={(e) => onChange(e.target.value)}>
          <option value="">请选择审核人</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.displayName}
            </option>
          ))}
        </Select>
      </label>
      {error && <Feedback tone="error">{error}</Feedback>}
    </div>
  );
}
