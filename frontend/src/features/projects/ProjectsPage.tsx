import { useLedgerRevision } from '../../shared/ui/ledgerRefresh';
import { ConvertToFormalProjectModal } from './ConvertToFormalProjectModal';
import { hasLedgerFilters } from '../../shared/ui/ledgerFilters';
import { ActionLink, ActionButton } from '../../shared/ui/ActionButton';
import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import './projectsLedger.css';
import { DownOutlined, ExportOutlined, UpOutlined } from '@ant-design/icons';
import { Alert, Segmented, Button, Space, Typography, Skeleton } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Page } from '../../shared/api/http';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { amount } from '../../shared/ui/format';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { ProjectNationalKpis } from './components/ProjectNationalKpis';
import { LedgerPagination, ledgerSizeProps } from '../../shared/ui/LedgerPagination';
import { OpportunityActions } from './components/OpportunityActions';
import { useBatchDelete } from '../../shared/ui/useBatchDelete';
import { useLedgerScroll } from '../../shared/ui/useLedgerScroll';
import { projectsApi } from '../../shared/projects/api';
import { useProjectColumns } from './components/ProjectColumns';
import { ProjectExportModal, ProjectExportStatusBar } from './components/ProjectExportModal';
import { ProjectFilterBar } from './components/ProjectFilterBar';
import { useProjectExport } from './hooks/useProjectExport';
import { useProjectQuery } from './hooks/useProjectQuery';
import type { ProjectSummary, ReferenceData } from '../../shared/projects/types';

export function ProjectsPage({
  reference,
  userId,
  admin,
}: {
  reference: ReferenceData;
  userId: string;
  admin: boolean;
}) {
  const ledgerRevision = useLedgerRevision();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('opportunities:export');
  const canImport = hasPermission('opportunities:import');
  const canCreate = hasPermission('opportunities:create');

  const {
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
    returnTo,
  } = useProjectQuery(reference, userId);

  const exportState = useProjectExport(query);
  const [converting, setConverting] = useState<ProjectSummary | null>(null);
  const [reload, setReload] = useState(0);
  const [kpisCollapsed, setKpisCollapsed] = useState(true);
  const [data, setData] = useState<Page<ProjectSummary> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  const batch = useBatchDelete(
    admin,
    'PROJECTS',
    searchParams.toString(),
    data?.items ?? [],
    (removed) => {
      if (
        query.page &&
        data &&
        data.totalElements - removed <= query.page * Number(searchParams.get('size') ?? 20)
      )
        setQuery({ ...query, page: query.page - 1 });
      setReload((value) => value + 1);
    },
  );
  const listScroll = useLedgerScroll(userId, !busy && !!data);
  const columns = useProjectColumns(reference);
  const canEdit = hasPermission('opportunities:edit');
  function openDetail(id: string, editOpportunity = false) {
    listScroll.remember();
    saveDraftToSession();
    void navigate(
      { pathname: `/opportunities/${id}`, search: location.search },
      { state: { projectListReturnTo: returnTo, editOpportunity } },
    );
  }

  useEffect(() => {
    let active = true;
    setBusy(true);
    queueMicrotask(() => {
      if (!active) return;
      projectsApi
        .list({ ...query, includeTerminated: true }, Number(searchParams.get('size') ?? 20))
        .then((result) => {
          if (active) {
            setData(result);
            setError('');
          }
        })
        .catch((cause) => {
          if (active) setError(cause instanceof Error ? cause.message : '商机加载失败');
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    });
    return () => {
      active = false;
    };
  }, [query, reload, searchParams, ledgerRevision]);

  const amounts =
    data?.items.map((row) => row.totalAmount).filter((value) => Number.isFinite(value)) ?? [];
  const sum = amounts.length
    ? amounts.reduce((total, value) => total + Math.round(value * 100), 0) / 100
    : null;
  const combinedError = error || exportState.exportError;

  const headerExtra = (
    <Space orientation="horizontal" size={8} wrap>
      <ActionButton
        kind="secondary"
        icon={
          kpisCollapsed ? <DownOutlined aria-hidden="true" /> : <UpOutlined aria-hidden="true" />
        }
        aria-expanded={!kpisCollapsed}
        aria-controls="project-kpi-overview"
        onClick={() => setKpisCollapsed((collapsed) => !collapsed)}
      >
        {kpisCollapsed ? '展开阶段分布' : '收起阶段分布'}
      </ActionButton>
      {canExport && (
        <ActionButton
          kind="export"
          aria-label="导出"
          icon={<ExportOutlined aria-hidden="true" />}
          loading={exportState.exportBusy}
          disabled={busy || !!error}
          data-testid="projects-export-btn"
          onClick={() => {
            setError('');
            exportState.openExportModal();
          }}
        >
          {exportState.exportBusy ? '提交中…' : '导出'}
        </ActionButton>
      )}
      {canImport && (
        <ActionLink
          kind="import"
          to={{ pathname: '/opportunities/import', search: location.search }}
        >
          商机导入
        </ActionLink>
      )}
      {canCreate && (
        <ActionLink
          kind="create"
          onClick={listScroll.remember}
          to={{ pathname: '/opportunities/new', search: location.search }}
          data-testid="opportunities-create-link"
        >
          新建商机
        </ActionLink>
      )}
    </Space>
  );

  const feedback =
    combinedError || exportState.exportTask ? (
      <Space orientation="vertical" size={8} style={{ width: '100%' }}>
        <ProjectExportStatusBar
          task={exportState.exportTask}
          downloading={exportState.downloading}
          onDownload={() => void exportState.downloadExport()}
        />
        {combinedError && (
          <Alert
            type="error"
            showIcon
            title={combinedError}
            action={
              error ? (
                <Button size="small" onClick={() => setReload((v) => v + 1)}>
                  重试
                </Button>
              ) : undefined
            }
          />
        )}
      </Space>
    ) : undefined;

  const viewTools = (
    <LedgerViewTools
      accountId={userId}
      route="/opportunities"
      query={rawParams.toString()}
      rules={ledgerRules}
      onChange={setSearchParams}
    />
  );
  return (
    <LedgerPageShell
      compact
      className="projects-ledger"
      title="商机列表"
      headerExtra={headerExtra}
      data-testid="projects-page"
      kpis={
        <ProjectNationalKpis
          revision={reload}
          showStages={!kpisCollapsed}
          id="project-kpi-overview"
          stages={reference.stages}
          data-testid="projects-national-kpis"
        />
      }
      filters={
        <ProjectFilterBar
          reference={reference}
          values={draftFilters}
          loading={busy}
          onChangeDraft={setDraftFilters}
          onSearch={applyFilters}
          onReset={resetFilters}
        />
      }
      selectionAlert={
        admin && batch.selectedCount > 0
          ? {
              count: batch.selectedCount,
              onClear: batch.clearSelection,
              'data-testid': 'projects-selection-alert',
            }
          : null
      }
      feedback={feedback}
      pagination={
        <LedgerPagination
          label="商机列表"
          page={data?.page ?? 0}
          {...ledgerSizeProps(searchParams, setSearchParams)}
          totalElements={data?.totalElements ?? 0}
          disabled={busy}
          onPageChange={(page) => setQuery((current) => ({ ...current, page }))}
        />
      }
      overlays={
        <>
          <ConvertToFormalProjectModal
            reference={reference}
            opportunity={converting}
            onClose={() => setConverting(null)}
          />
          <ProjectExportModal
            open={exportState.exportOpen}
            busy={exportState.exportBusy}
            ready={exportState.exportReady}
            error={exportState.exportError}
            selectedFields={exportState.exportFields}
            onChangeFields={exportState.setExportFields}
            onReady={exportState.setExportReady}
            onSubmit={exportState.submitExport}
            onClose={() => exportState.setExportOpen(false)}
          />
        </>
      }
    >
      {(busy || !!error) && viewTools}
      {busy && <Skeleton active paragraph={{ rows: 8 }} />}
      <div hidden={busy || !!error}>
        <PersonalizedTable
          sticky
          summary={
            data?.items.length ? (
              <strong className="tabular-nums">
                本页合计（当前筛选，本页 {data.items.length} 条）　预计总金额 {amount(sum)} 万元
              </strong>
            ) : undefined
          }
          heading={
            <>
              <Space size={10} wrap>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  共 <strong className="tabular-nums">{data?.totalElements ?? 0}</strong> 条商机
                </Typography.Text>
                {viewTools}
              </Space>
              <Segmented
                size="small"
                style={{ marginLeft: 'auto' }}
                value={query.stages.length || query.stageMode === 'all' ? 'all' : 'active'}
                options={[
                  { label: '跟进中（方案交流 / 招投标）', value: 'active' },
                  { label: '全部阶段', value: 'all' },
                ]}
                onChange={(value) =>
                  setQuery(
                    { ...query, stages: [], stageMode: String(value), page: 0 },
                    { ...draftFilters, stages: [] },
                  )
                }
              />
            </>
          }
          list="PROJECTS"
          accountId={userId}
          label="商机清单"
          className="project-list-table"
          scrollLabel="商机清单表格，可横向滚动"
          rows={data?.items ?? []}
          loading={busy}
          resetEmpty={hasLedgerFilters(searchParams) ? resetFilters : undefined}
          scrollRef={listScroll.table}
          selection={admin ? batch : undefined}
          columns={columns}
          actionWidth={canEdit ? 148 : 72}
          actions={(project) => (
            <OpportunityActions
              {...{ project, canEdit, canConvert: canEdit, openDetail, setConverting }}
            />
          )}
        />
      </div>
    </LedgerPageShell>
  );
}
