import { LedgerViewTools } from '../../shared/ui/LedgerViewTools';
import './projectsLedger.css';
import {
  DownOutlined,
  ExportOutlined,
  PlusOutlined,
  ReloadOutlined,
  UploadOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { Alert, Button, Space, Typography, Skeleton } from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Page } from '../../shared/api/http';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { PersonalizedTable } from '../../shared/list-columns/PersonalizedTable';
import { amount } from '../../shared/ui/format';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { ProjectNationalKpis } from './components/ProjectNationalKpis';
import { ListPagination } from '../../shared/ui/ListPagination';
import { TableActionCell } from '../../shared/ui/TableActionCell';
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
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canExport = hasPermission('projects:export');
  const canImport = hasPermission('projects:import');
  const canCreate = hasPermission('projects:create');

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
    () => {
      if (query.page) setQuery({ ...query, page: 0 });
      else setReload((value) => value + 1);
    },
  );
  const listScroll = useLedgerScroll(!busy && !!data);
  const columns = useProjectColumns(reference);

  useEffect(() => {
    let active = true;
    setBusy(true);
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

  const amounts =
    data?.items.map((row) => row.totalAmount).filter((value) => Number.isFinite(value)) ?? [];
  const sum = amounts.length
    ? amounts.reduce((total, value) => total + Math.round(value * 100), 0) / 100
    : null;
  const combinedError = error || exportState.exportError;

  const headerExtra = (
    <Space orientation="horizontal" size={8} wrap>
      <Button
        icon={
          kpisCollapsed ? <DownOutlined aria-hidden="true" /> : <UpOutlined aria-hidden="true" />
        }
        aria-expanded={!kpisCollapsed}
        aria-controls="project-kpi-overview"
        onClick={() => setKpisCollapsed((collapsed) => !collapsed)}
      >
        {kpisCollapsed ? '展开阶段分布' : '收起阶段分布'}
      </Button>
      {canExport && (
        <Button
          icon={<ExportOutlined aria-hidden="true" />}
          loading={exportState.exportBusy}
          onClick={() => {
            setError('');
            exportState.openExportModal();
          }}
        >
          {exportState.exportBusy ? '提交中…' : '按当前条件导出 CSV'}
        </Button>
      )}
      {canImport && (
        <Link
          to="/projects/import"
          className={
            canCreate
              ? 'ant-btn ant-btn-default ant-btn-color-default ant-btn-variant-outlined'
              : 'ant-btn ant-btn-primary ant-btn-color-primary ant-btn-variant-solid'
          }
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <UploadOutlined />
          项目导入
        </Link>
      )}
      {canCreate && (
        <Link
          to="/projects/new"
          className="ant-btn ant-btn-primary ant-btn-color-primary ant-btn-variant-solid"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          data-testid="projects-create-link"
        >
          <PlusOutlined />
          新建项目
        </Link>
      )}
    </Space>
  );

  const feedback =
    combinedError || exportState.exportTask ? (
      <Space orientation="vertical" size={8} style={{ width: '100%' }}>
        <ProjectExportStatusBar
          task={exportState.exportTask}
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

  return (
    <LedgerPageShell
      compact
      className="projects-ledger"
      title="项目管理"
      headerExtra={headerExtra}
      data-testid="projects-page"
      kpis={
        <ProjectNationalKpis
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
      toolbar={
        <LedgerViewTools
          accountId={userId}
          route="/projects"
          query={rawParams.toString()}
          rules={ledgerRules}
          labels={{
            projectName: '项目名称',
            projectCode: '项目编号',
            stage: '阶段',
            provinceIds: '省份',
            cityIds: '地市',
          }}
          onChange={setSearchParams}
          onRefresh={() => setReload((v) => v + 1)}
          loading={busy}
        />
      }
      feedback={feedback}
      pagination={
        <ListPagination
          label="项目列表"
          page={data?.page ?? 0}
          totalPages={data?.totalPages ?? 0}
          totalElements={data?.totalElements ?? 0}
          disabled={busy}
          onPageChange={(page) => setQuery((current) => ({ ...current, page }))}
        />
      }
      overlays={
        <ProjectExportModal
          open={exportState.exportOpen}
          busy={exportState.exportBusy}
          ready={exportState.exportReady}
          error={exportState.exportError}
          selectedFields={exportState.exportFields}
          onChangeFields={exportState.setExportFields}
          onReady={exportState.setExportReady}
          onSubmit={() => void exportState.submitExport()}
          onClose={() => exportState.setExportOpen(false)}
        />
      }
    >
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
            <Typography.Title level={5} style={{ margin: 0, fontSize: 15 }}>
              项目清单{' '}
              <Typography.Text type="secondary" className="tabular-nums" style={{ fontSize: 13 }}>
                共 {data?.totalElements ?? 0} 个项目
              </Typography.Text>
              <Button
                size="small"
                type="text"
                aria-label="刷新项目清单"
                icon={<ReloadOutlined />}
                onClick={() => setReload((v) => v + 1)}
              />
            </Typography.Title>
          }
          list="PROJECTS"
          accountId={userId}
          label="项目清单"
          className="project-list-table"
          scrollLabel="项目清单表格，可横向滚动"
          rows={data?.items ?? []}
          loading={busy}
          emptyText="暂无符合条件的项目"
          scrollRef={listScroll.table}
          selection={admin ? batch : undefined}
          columns={columns}
          actions={(project) => (
            <TableActionCell
              data-testid={`project-actions-${project.id}`}
              items={[
                {
                  key: 'detail',
                  label: '详情',
                  'data-testid': `project-detail-${project.id}`,
                  onClick: () => {
                    listScroll.remember();
                    saveDraftToSession();
                    void navigate(
                      {
                        pathname: `/projects/${project.id}`,
                        search: location.search
                          ? new URLSearchParams({ from: location.search }).toString()
                          : undefined,
                      },
                      { state: { projectListReturnTo: returnTo } },
                    );
                  },
                },
              ]}
            />
          )}
        />
      </div>
    </LedgerPageShell>
  );
}
