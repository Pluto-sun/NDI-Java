import { hasLedgerFilters } from '../../shared/ui/ledgerFilters';
import { FormModalShell, StatusTag, statusTone } from '../../shared/ui/OverlayShell';
import { useFeedback } from '../../shared/ui/feedbackService';
import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { ActionLink, ActionButton } from '../../shared/ui/ActionButton';
import { groupedAmount } from '../../shared/ui/format';
import { StatusTabs } from '../../shared/ui/StatusTabs';
import { fitVisibleColumn } from './visibleColumn';
import '../../shared/ui/managementLedger.css';
import './capabilityLedger.css';
import { CapabilityViewTools } from './CapabilityViewTools';
import {
  useCapabilityQuery,
  useCapabilityList,
  useCapabilityPageCorrection,
} from './useCapabilityQuery';
import { Input as AntInput, Skeleton } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { jsonBody } from '../../shared/api/http';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { Feedback } from '../../shared/ui/Feedback';
import { FilterForm } from '../../shared/ui/FilterForm';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { TruncatedText } from '../../shared/ui/TruncatedText';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { DraftDeleteDialog } from './ReviewDecision';

import { usePermissions } from '../../shared/auth/PermissionContext';
import { LedgerPagination, ledgerSizeProps } from '../../shared/ui/LedgerPagination';
import { Select } from '../../shared/ui/Select';

import { ApplicationForm } from './ApplicationForm';
import {
  api,
  base,
  Entry,
  Reference,
  resultFields,
  root,
  states,
  timestamp,
  View,
} from './reviewModel';
export function ReviewList({ reference, accountId }: { reference: Reference; accountId: string }) {
  const [params, setParams] = useCapabilityQuery('agent-reviews');
  const query = params.toString(),
    view = params.get('view') ?? 'REVIEWED',
    page = Number(params.get('page') ?? 0);
  const [search, setSearch] = useState(params.get('search') ?? ''),
    [province, setProvince] = useState(params.get('provinceId') ?? ''),
    [creating, setCreating] = useState(false),
    [deleting, setDeleting] = useState<Entry | null>(null);
  const { success } = useFeedback();
  const load = useCallback(
    (signal: AbortSignal) =>
      api<{ items: Entry[]; totalElements: number; totalPages: number }>('?' + query, { signal }),
    [query],
  );
  useEffect(() => {
    setSearch(params.get('search') ?? '');
    setProvince(params.get('provinceId') ?? '');
  }, [query]);
  const result = useCapabilityList(load, '评审记录加载失败');
  useCapabilityPageCorrection(result.data);
  const scroll = useLedgerScroll(accountId, !!result.data);
  const navigate = useNavigate();
  const fieldValue = (e: Entry, k: string) =>
    k === '评审材料是否提交'
      ? e.materialSubmitted
        ? '是'
        : '否'
      : k === '省分'
        ? (reference.provinces.find((p) => p.id === e.provinceId)?.name ?? '—')
        : k === '更新时间'
          ? timestamp(e.updatedAt)
          : k === '状态'
            ? states[e.status]
            : e.fields[k] || e.result[k] || '—';
  const fields = [
    '接口人',
    '省分',
    '合同编号',
    '智能体应用项目名称',
    '最终客户名称',
    '项目状态',
    '申请认定金额（万元）',
    '评审材料是否提交',
    ...resultFields,
    '状态',
    '更新时间',
  ];
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('capability.agent_reviews:export');
  const canImport = hasPermission('capability.agent_reviews:import');
  const canCreate = hasPermission('capability.agent_reviews:create');
  const canDelete = hasPermission('capability.agent_reviews:delete') && view === 'DRAFT';
  const batch = useBatchDelete(
    canDelete,
    'AGENT_REVIEWS',
    query,
    result.data?.items ?? [],
    (removed) => {
      if (
        page > 0 &&
        result.data &&
        result.data.totalElements - removed <= page * Number(params.get('size') ?? 20)
      ) {
        const next = new URLSearchParams(params);
        next.set('page', String(page - 1));
        setParams(next);
      } else return result.refresh();
    },
  );
  const viewTools = <CapabilityViewTools kind={'agent-reviews'} accountId={accountId} />;
  return (
    <LedgerPageShell
      compact
      data-testid="capability-list"
      className="tabular-nums capability-ledger"
      title="智能体评审结果"
      headerExtra={
        <div className="inline-actions">
          {canExport && <CsvExportButton root={root} query={query} filename="智能体评审结果" />}
          {reference.canImport && canImport && (
            <ActionLink kind="import" to={base + '/import'}>
              评审结果导入
            </ActionLink>
          )}
          {reference.canCreate && canCreate && (
            <ActionButton kind="create" onClick={() => setCreating(true)}>
              新增申请
            </ActionButton>
          )}
        </div>
      }
    >
      <div className="capability-content" ref={fitVisibleColumn}>
        <StatusTabs
          label="评审记录视图"
          activeKey={view}
          items={[
            { key: 'REVIEWED', label: '正式评审结果' },
            { key: 'DRAFT', label: '草稿／退回' },
            ...(hasPermission('approvals:view')
              ? [{ key: 'PENDING_REVIEW', label: '待评审' }]
              : []),
          ]}
          onChange={(v) => {
            const next = new URLSearchParams(params);
            next.set('view', v);
            next.delete('page');
            setParams(next);
          }}
        />
        <FilterForm
          aria-label={'评审筛选'}
          defaultVisibleCount={4}
          loading={result.busy}
          onReset={() => {
            setSearch('');
            setProvince('');
            setParams(withLedgerSize(params, new URLSearchParams({ view })));
          }}
          onSearch={() => {
            const next = new URLSearchParams(params);
            next.delete('page');
            search ? next.set('search', search) : next.delete('search');
            province ? next.set('provinceId', province) : next.delete('provinceId');
            setParams(next);
          }}
          items={[
            {
              type: 'custom',
              name: '省分',
              label: '省分',
              render: () => (
                <div style={{ minWidth: 0 }}>
                  <Select value={province} onChange={(e) => setProvince(e.target.value)}>
                    <option value="">全部省分</option>
                    {reference.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </div>
              ),
            },
            {
              type: 'custom',
              name: '合同／项目名称',
              label: '合同／项目名称',
              render: () => (
                <div style={{ minWidth: 0 }}>
                  <AntInput
                    aria-label="合同／项目名称"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              ),
            },
          ]}
        />
        {result.busy && result.data && <Skeleton active paragraph={{ rows: 2 }} title={false} />}
        {result.busy && !result.data && viewTools}
        {result.error && <Feedback tone="error">{result.error}</Feedback>}
        <section style={{ minHeight: 280, minWidth: 0 }}>
          {result.busy && !result.data ? (
            <Skeleton active paragraph={{ rows: 8 }} title={false} />
          ) : (
            <PersonalizedTable
              resetEmpty={
                hasLedgerFilters(params)
                  ? () => {
                      setSearch('');
                      setProvince('');
                      setParams(withLedgerSize(params, new URLSearchParams({ view })));
                    }
                  : undefined
              }
              fixedLayout
              heading={
                <>
                  <h2>
                    智能体评审记录 <span>共 {result.data?.totalElements ?? 0} 条</span>
                  </h2>
                  {viewTools}
                </>
              }
              list="AGENT_REVIEWS"
              accountId={accountId}
              label="智能体评审记录"
              className="agent-review-table"
              scrollLabel="可滚动的智能体评审记录"
              scrollRef={scroll.table}
              rows={result.data?.items ?? []}
              selection={canDelete ? batch : undefined}
              columns={fields.map((k) => ({
                id: k,
                label: k,
                className: k.includes('金额') ? 'review-money' : undefined,
                align: k.includes('金额') ? 'right' : undefined,
                width: ['接口人', '省分', '状态', '项目状态', '智能体状态'].includes(k)
                  ? 96
                  : k.includes('项目名称')
                    ? 220
                    : k === '评审说明'
                      ? 144
                      : k === '更新时间'
                        ? 168
                        : k === '是否通过评阅'
                          ? 112
                          : k === '评审材料是否提交'
                            ? 134
                            : 160,
                cell: (e: Entry) =>
                  k === '状态' ? (
                    <StatusTag tone={statusTone(e.status)}>{states[e.status]}</StatusTag>
                  ) : (
                    <TruncatedText
                      twoLines
                      text={k.includes('金额') ? groupedAmount(fieldValue(e, k)) : fieldValue(e, k)}
                    />
                  ),
              }))}
              actionWidth={
                canDelete && result.data?.items.some((item) => item.canDeleteDraft) ? 116 : 72
              }
              actions={(item) => (
                <TableActionCell
                  items={[
                    {
                      key: 'details',
                      label: '详情',
                      onClick: () => {
                        scroll.remember();
                        navigate(
                          { pathname: base + '/' + item.id, search: scroll.state.listSearch },
                          { state: scroll.state },
                        );
                      },
                    },
                    {
                      key: 'delete',
                      label: '删除草稿',
                      danger: true,
                      hidden: !(canDelete && item.canDeleteDraft),
                      onClick: () => setDeleting(item),
                    },
                  ]}
                />
              )}
            />
          )}
          <LedgerPagination
            label="评审结果"
            page={page}
            {...ledgerSizeProps(params, setParams)}
            totalElements={result.data?.totalElements ?? 0}
            onPageChange={(p) => {
              const next = new URLSearchParams(params);
              next.set('page', String(p));
              setParams(next);
            }}
          />
        </section>
        {creating && (
          <FormModalShell
            open
            footer={null}
            width={960}
            title="新增评审申请"

            onCancel={() => setCreating(false)}
          >
            <ApplicationForm
              reference={reference}
              onCancel={() => setCreating(false)}
              save={async (input) => {
                const v = await api<View>('', { method: 'POST', ...jsonBody(input) });
                success('申请草稿已保存');
                void navigate({
                  pathname: base + '/' + v.entry.id,
                  search: scroll.state.listSearch,
                });
              }}
            />
          </FormModalShell>
        )}
        {deleting && (
          <DraftDeleteDialog
            entry={deleting}
            close={() => setDeleting(null)}
            deleted={async () => {
              setDeleting(null);
              success('草稿已删除');
              if (page > 0 && result.data?.items.length === 1) {
                const next = new URLSearchParams(params);
                next.set('page', String(page - 1));
                setParams(next);
              } else await result.refresh();
            }}
          />
        )}
      </div>
    </LedgerPageShell>
  );
}
