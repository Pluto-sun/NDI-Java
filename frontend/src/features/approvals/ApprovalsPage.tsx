import { usePermissions } from '../../shared/auth/PermissionContext';
import { FormalProjectApprovalsPanel } from './FormalProjectApprovalsPanel';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { StatusTabs } from '../../shared/ui/StatusTabs';
import { Skeleton } from 'antd';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button } from 'antd';
import { AgentReviewPending } from '../../shared/capabilities/AgentReviewSignals';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';

import { useEffect, useState } from 'react';

import { projectsApi } from '../../shared/projects/api';
import { RevenuePending } from '../../shared/revenue/RevenueSignals';
import type { ApprovalSummary, ApprovalTask, ReferenceData } from '../../shared/types';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { MessageCenterTabs } from '../../shared/ui/MessageCenterTabs';
import { Select } from '../../shared/ui/Select';

import { statusLabels } from './approvalLabels';
import { ApprovalTable } from './ApprovalTable';
export function ApprovalsPage({
  accountId,
  reference,
  reviewAccess = false,
}: {
  accountId: string;
  reference: ReferenceData;
  reviewAccess?: boolean;
}) {
  const { hasAnyPermission } = usePermissions();
  const hasRule = (rule: string) =>
    hasAnyPermission('approval.' + rule + ':initiate', 'approval.' + rule + ':approve');
  const options = [
    ...(reviewAccess
      ? [{ value: 'agent-review', label: '智能体评审', description: '数智评审与退回修改' }]
      : []),
    ...(['project_stage', 'project_province_change', 'project_city_change'].some(hasRule)
      ? [{ value: 'project', label: '商机审批', description: '阶段推进、重大变更与转正式项目' }]
      : []),
    ...(hasRule('revenue_recognition')
      ? [{ value: 'revenue', label: '计收审核', description: '计收认定与调整申请' }]
      : []),
    ...(hasRule('formal_project')
      ? [{ value: 'formal', label: '正式项目审批', description: '正式项目新增、编辑与批次审批' }]
      : []),
  ];
  const ledger = useManagementLedger(accountId, {
    business: options.map((item) => item.value),
    view: ['inbox', 'submitted', 'records'],
    revenueView: ['pending', 'mine', 'history'],
    status: ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'CONFLICT'],
  });
  const params = ledger.params;
  const setParams = ledger.change;
  const business =
    options.find((o) => o.value === params.get('business'))?.value ??
    options.find((o) => o.value === 'project')?.value ??
    options[0]?.value;
  const [items, setItems] = useState<ApprovalTask[]>([]);
  const [summaries, setSummaries] = useState<ApprovalSummary[]>([]);
  const view = ledger.get('view', 'inbox');
  const setView = (value: string) => ledger.set('view', value);
  const status = ledger.get('status') as ApprovalSummary['status'] | '';
  const setStatus = (value: string) => ledger.set('status', value);
  const [revision, setRevision] = useState(0);
  const page = Number(ledger.get('page', '0'));
  const setPage = (value: number) => ledger.set('page', value);
  const [totalElements, setTotalElements] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const scroll = useLedgerScroll(accountId, !loading && business === 'project');
  useEffect(() => {
    if (business !== 'project') return;
    let active = true;
    setLoading(true);
    setError('');
    setItems([]);
    setSummaries([]);
    setTotalElements(0);
    const source =
      view === 'inbox'
        ? projectsApi.approvalInbox(page, ledger.pageSize)
        : view === 'submitted'
          ? projectsApi.submittedApprovals(page, ledger.pageSize)
          : projectsApi.approvalRecords(page, status, ledger.pageSize);
    source
      .then((result) => {
        if (!active) return;
        if (view === 'inbox') setItems(result.items as ApprovalTask[]);
        else setSummaries(result.items as ApprovalSummary[]);
        setTotalElements(result.totalElements);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '待办加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, ledger.pageSize, view, status, revision, business]);
  return (
    <LedgerPageShell
      title="审批待办"
      compact
      className="settings-ledger management-ledger message-center"
    >
      {ledger.tools(() => setRevision((v) => v + 1), loading && business === 'project')}
      <MessageCenterTabs
        label="审批业务分类"
        value={business}
        onChange={(value) => {
          const next = new URLSearchParams(params);
          next.set('business', value);
          next.delete('page');
          setParams(next);
        }}
        options={options}
      />
      {!business ? (
        <span>暂无可访问的审批组</span>
      ) : business === 'formal' ? (
        <FormalProjectApprovalsPanel refreshRevision={revision} />
      ) : business === 'agent-review' ? (
        <AgentReviewPending refreshRevision={revision} />
      ) : business === 'revenue' ? (
        <RevenuePending refreshRevision={revision} />
      ) : (
        <section className="message-section" aria-label="商机审批列表">
          <div className="message-section-heading">
            <h2 className="title-with-tip">
              商机审批
              <InfoTooltip
                content="待办仅显示指定给我的申请；查看申请记录不授予审批权限。"
                label="商机审批说明"
                align="left"
              />
            </h2>
          </div>
          <StatusTabs
            label="审批视图"
            activeKey={view}
            items={[
              { key: 'inbox', label: '待我审批' },
              { key: 'submitted', label: '我发起的申请' },
              { key: 'records', label: '可见审批记录' },
            ]}
            onChange={(v) => {
              setPage(0);
              setView(v);
            }}
          />
          {view === 'records' && (
            <label className="message-status-filter">
              审批记录状态
              <Select
                aria-label="审批记录状态"
                value={status}
                onChange={(event) => {
                  setPage(0);
                  setStatus(event.target.value as typeof status);
                }}
              >
                <option value="">全部状态</option>
                {Object.entries(statusLabels).map(([code, text]) => (
                  <option value={code} key={code}>
                    {text}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {error && (
            <Feedback tone="error">
              {error}
              <Button htmlType="button" onClick={() => setRevision((value) => value + 1)}>
                重新加载审批列表
              </Button>
            </Feedback>
          )}
          {loading ? (
            <Skeleton active paragraph={{ rows: 8 }} />
          ) : (
            <div className="panel table-panel">
              <div className="panel-top">
                <strong>
                  {view === 'inbox'
                    ? '待审批申请'
                    : view === 'submitted'
                      ? '我发起的申请'
                      : '可见审批记录'}
                </strong>
                <span>共 {totalElements} 条</span>
              </div>
              <div className="table-scroll" ref={scroll.table}>
                <ApprovalTable
                  remember={scroll.remember}
                  resetEmpty={view === 'records' && status ? () => setStatus('') : undefined}
                  inbox={view === 'inbox'}
                  items={items}
                  summaries={summaries}
                  reference={reference}
                />
              </div>
              <LedgerPagination
                label="审批"
                page={page}
                pageSize={ledger.pageSize}
                onSizeChange={ledger.setPageSize}
                totalElements={totalElements}
                onPageChange={setPage}
              />
            </div>
          )}
        </section>
      )}
    </LedgerPageShell>
  );
}
