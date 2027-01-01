import { hasLedgerFilters } from '../../shared/ui/ledgerFilters';
import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { ActionLink, ActionButton } from '../../shared/ui/ActionButton';
import { fitVisibleColumn } from './visibleColumn';
import '../../shared/ui/managementLedger.css';
import './capabilityLedger.css';

import { CapabilityViewTools } from './CapabilityViewTools';
import {
  useCapabilityQuery,
  useCapabilityList,
  useCapabilityPageCorrection,
} from './useCapabilityQuery';
import { Skeleton } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { requestAt, type Page } from '../../shared/api/http';
import {
  PersonalizedTable,
  type BusinessColumn,
} from '../../shared/list-columns/PersonalizedTable';
import { CsvExportButton } from '../../shared/ui/CsvExportButton';
import { Feedback } from '../../shared/ui/Feedback';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination, ledgerSizeProps } from '../../shared/ui/LedgerPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { filterPage } from '../../shared/ui/ledgerFilters';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { PromoteLiveButton, PromoteLiveModal, PromotionFeedback } from './PromoteLiveModal';
import { RecordCell } from './RecordCell';
import { RecordFilters } from './RecordFilters';

import { usePermissions } from '../../shared/auth/PermissionContext';

import { RecordEditor, recordNames } from './RecordEditor';
import {
  base,
  display,
  Entry,
  intelligenceTitles,
  Kind,
  Reference,
  root,
  timestamp,
} from './intelligenceModel';
export function RecordList({
  kind,
  reference,
  admin,
  accountId,
}: {
  kind: Kind;
  reference: Reference;
  admin: boolean;
  accountId: string;
}) {
  const [params, setParams] = useCapabilityQuery(kind);
  const query = params.toString();

  const [promotion, setPromotion] = useState<Entry | null>(null);
  const [promotedId, setPromotedId] = useState('');
  const location = useLocation();
  const successId = promotedId;
  const [editor, setEditor] = useState<'new' | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => requestAt<Page<Entry>>(root(kind), '?' + query, { signal }),
    [kind, query],
  );
  const listing = useCapabilityList(load, '清单加载失败');
  const incomingPromotion = (location.state as { promotedId?: string } | null)?.promotedId;
  useEffect(() => {
    if (incomingPromotion) {
      setPromotedId(incomingPromotion);
      void listing.refresh();
    }
  }, [incomingPromotion, listing.refresh]);
  const data = listing.data;
  useCapabilityPageCorrection(data);
  const listScroll = useLedgerScroll(accountId, !!data);
  const register = {
    wangwu: 'WANGWU',
    'agents-live': 'AGENTS_LIVE',
    'agents-development': 'AGENTS_DEVELOPMENT',
  } as const;
  const batch = useBatchDelete(admin, register[kind], query, data?.items ?? [], async (removed) => {
    if (data?.page && data.totalElements - removed <= data.page * data.size)
      setParams(filterPage(params, data.page - 1));
    else await listing.refresh();
  });
  const listFields = reference.fields;
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const permPrefix =
    kind === 'wangwu'
      ? 'capability.wangwu'
      : kind === 'agents-live'
        ? 'capability.agents_live'
        : 'capability.agents_development';
  const canExport = hasPermission(`${permPrefix}:export`);
  const canImport = hasPermission(`${permPrefix}:import`);
  const canCreate = hasPermission(`${permPrefix}:create`);
  const viewTools = <CapabilityViewTools kind={kind} accountId={accountId} />;
  return (
    <LedgerPageShell
      compact
      data-testid="capability-list"
      className="tabular-nums capability-ledger"
      title={intelligenceTitles[kind]}
      headerExtra={
        <div style={{ display: 'flex', gap: 4, alignItems: 'center', whiteSpace: 'nowrap' }}>
          {canExport && (
            <CsvExportButton root={root(kind)} query={query} filename={intelligenceTitles[kind]} />
          )}
          {canImport && (
            <ActionLink kind="import" to={base(kind) + '/import'}>
              Excel 导入
            </ActionLink>
          )}
          {canCreate && (
            <ActionButton kind="create" onClick={() => setEditor('new')}>
              新增{recordNames[kind]}
            </ActionButton>
          )}
        </div>
      }
    >
      <div className="capability-content" ref={fitVisibleColumn}>
        {successId && <PromotionFeedback id={successId} />}
        {promotion && (
          <PromoteLiveModal
            entry={promotion}
            onClose={() => setPromotion(null)}
            onSaved={(id) => {
              setPromotion(null);
              setPromotedId(id);
              void listing.refresh();
            }}
          />
        )}

        {params.has('year') && (
          <div data-testid="agent-year-filter">
            {params.get('year')} 年 ·{' '}
            {kind === 'agents-development'
              ? '开发开始月份'
              : params.get('yearBasis') === 'token'
                ? 'Token 用量月份'
                : '上线月份'}
          </div>
        )}
        <RecordFilters kind={kind} reference={reference} loading={listing.busy} />
        {listing.busy && listing.data && <Skeleton active paragraph={{ rows: 2 }} title={false} />}
        {!data && viewTools}
        {listing.error && <Feedback tone="error">{listing.error}</Feedback>}
        {!data && listing.busy && <Skeleton active paragraph={{ rows: 8 }} title={false} />}
        {data && (
          <section style={{ minHeight: 280, minWidth: 0 }} aria-busy={listing.busy}>
            <PersonalizedTable
              fixedLayout

              resetEmpty={
                hasLedgerFilters(params) ? () => setParams(withLedgerSize(params)) : undefined
              }
              heading={
                <>
                  <h2>
                    {kind === 'wangwu' ? '部署记录' : '智能体记录'}
                    <span>共 {data.totalElements} 条</span>
                  </h2>
                  {viewTools}
                </>
              }
              list={register[kind]}
              accountId={accountId}
              label={intelligenceTitles[kind]}
              className="two-line-register"
              scrollRef={listScroll.table}
              scrollClassName="gewu-scroll"
              scrollLabel="能力指标明细"
              rows={data.items}
              actionWidth={
                kind === 'agents-development' &&
                data.items.some((item) => item.promotionAllowed) &&
                hasPermission('capability.agents_development:edit') &&
                hasPermission('capability.agents_live:create')
                  ? 116
                  : 72
              }
              selection={admin ? batch : undefined}
              columns={[
                ...listFields.map<BusinessColumn<Entry>>((field) => ({
                  id: field,
                  label: field,
                  width: [
                    '具体名称',
                    '智能体名称',
                    '应用项目名称',
                    '最终客户名称',
                    '智能体功能简述',
                  ].includes(field)
                    ? 220
                    : field.length > 8
                      ? 180
                      : 128,
                  cell: (item) => <RecordCell text={display(field, item.fields[field])} />,
                })),
                {
                  id: 'updated-at',
                  label: '更新时间',
                  width: 180,
                  cell: (item) => <RecordCell text={timestamp(item.updatedAt)} />,
                },
              ]}
              actions={(item) => (
                <div
                  style={{ display: 'flex', gap: 4, alignItems: 'center', whiteSpace: 'nowrap' }}
                >
                  {kind === 'agents-development' && (
                    <PromoteLiveButton inline entry={item} onClick={() => setPromotion(item)} />
                  )}
                  <TableActionCell
                    items={[
                      {
                        key: 'details',
                        label: '详情',
                        onClick: () => {
                          listScroll.remember();
                          navigate(
                            {
                              pathname: base(kind) + '/' + item.id,
                              search: listScroll.state.listSearch,
                            },
                            { state: listScroll.state },
                          );
                        },
                      },
                    ]}
                  />
                </div>
              )}
            />
            <LedgerPagination
              label={intelligenceTitles[kind]}
              page={data.page}
              {...ledgerSizeProps(params, setParams)}
              totalElements={data.totalElements}
              disabled={listing.busy}
              onPageChange={(page) => setParams(filterPage(params, page))}
            />
          </section>
        )}
        {editor && (
          <RecordEditor
            kind={kind}
            reference={reference}
            onClose={() => setEditor(null)}
            onSaved={() => {
              setEditor(null);
              void listing.refresh();
            }}
          />
        )}
      </div>
    </LedgerPageShell>
  );
}
