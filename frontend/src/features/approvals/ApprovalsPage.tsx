import { Button } from 'antd';
import { AgentReviewPending } from '../../shared/capabilities/AgentReviewSignals';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { ListPagination } from '../../shared/ui/ListPagination';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { projectsApi } from '../../shared/projects/api';
import { RevenuePending } from '../../shared/revenue/RevenueSignals';
import type { ApprovalSummary, ApprovalTask, ReferenceData } from '../../shared/types';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { MessageCenterTabs } from '../../shared/ui/MessageCenterTabs';
import { Select } from '../../shared/ui/Select';

import { statusLabels } from './approvalLabels';
import { ApprovalTable } from './ApprovalTable';
export function ApprovalsPage({
  reference,
  reviewAccess = false,
}: {
  reference: ReferenceData;
  reviewAccess?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const business =
    reviewAccess && params.get('business') === 'agent-review'
      ? 'agent-review'
      : params.get('business') === 'revenue'
        ? 'revenue'
        : 'project';
  const [items, setItems] = useState<ApprovalTask[]>([]);
  const [summaries, setSummaries] = useState<ApprovalSummary[]>([]);
  const [view, setView] = useState<'inbox' | 'submitted' | 'records'>('inbox');
  const [status, setStatus] = useState<ApprovalSummary['status'] | ''>('');
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (business !== 'project') return;
    let active = true;
    setLoading(true);
    setError('');
    setItems([]);
    setSummaries([]);
    setTotalPages(0);
    setTotalElements(0);
    const source =
      view === 'inbox'
        ? projectsApi.approvalInbox(page)
        : view === 'submitted'
          ? projectsApi.submittedApprovals(page)
          : projectsApi.approvalRecords(page, status);
    source
      .then((result) => {
        if (!active) return;
        if (view === 'inbox') setItems(result.items as ApprovalTask[]);
        else setSummaries(result.items as ApprovalSummary[]);
        setTotalPages(result.totalPages);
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
  }, [page, view, status, revision, business]);
  return (
    <LedgerPageShell className="message-center">
      <MessageCenterTabs
        label="审批业务分类"
        value={business}
        onChange={(value) => {
          const next = new URLSearchParams(params);
          next.set('business', value);
          setParams(next);
        }}
        options={[
          ...(reviewAccess
            ? [{ value: 'agent-review', label: '智能体评审', description: '数智评审与退回修改' }]
            : []),
          { value: 'project', label: '项目审批', description: '阶段推进与重大变更' },
          { value: 'revenue', label: '计收审核', description: '计收认定与调整申请' },
        ]}
      />
      {business === 'agent-review' ? (
        <AgentReviewPending />
      ) : business === 'revenue' ? (
        <RevenuePending />
      ) : (
        <section className="message-section" aria-label="项目审批列表">
          <div className="message-section-heading">
            <h2 className="title-with-tip">
              项目审批
              <InfoTooltip
                content="待办仅显示指定给我的申请；查看申请记录不授予审批权限。"
                label="项目审批说明"
                align="left"
              />
            </h2>
          </div>
          <div
            style={{ display: 'flex', gap: 8, marginBottom: 12 }}
            role="group"
            aria-label="审批视图"
          >
            <Button
              htmlType="button"
              type={view === 'inbox' ? 'primary' : 'default'}
              aria-pressed={view === 'inbox'}
              onClick={() => {
                setPage(0);
                setView('inbox');
              }}
            >
              待我审批
            </Button>
            <Button
              htmlType="button"
              type={view === 'submitted' ? 'primary' : 'default'}
              aria-pressed={view === 'submitted'}
              onClick={() => {
                setPage(0);
                setView('submitted');
              }}
            >
              我发起的申请
            </Button>
            <Button
              htmlType="button"
              type={view === 'records' ? 'primary' : 'default'}
              aria-pressed={view === 'records'}
              onClick={() => {
                setPage(0);
                setView('records');
              }}
            >
              可见审批记录
            </Button>
          </div>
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
            <Loading />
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
              <div className="table-scroll">
                <ApprovalTable
                  inbox={view === 'inbox'}
                  items={items}
                  summaries={summaries}
                  reference={reference}
                />
              </div>
              {totalPages > 1 && (
                <ListPagination
                  label="审批"
                  page={page}
                  totalPages={totalPages}
                  totalElements={totalElements}
                  onPageChange={setPage}
                />
              )}
            </div>
          )}
        </section>
      )}
    </LedgerPageShell>
  );
}
