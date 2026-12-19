import type { ReactNode } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { AgentReviewPages } from '../features/capabilities/AgentReviewPages';
import {
  GewuDeviceDetailPage,
  GewuDevicesPage,
  ImportGewuDevicesPage,
} from '../features/capabilities/GewuDevicesPage';
import { IntelligencePages, intelligenceTitles } from '../features/capabilities/IntelligencePages';
import type { CurrentProjectUser } from '../shared/types';
import { LedgerRouteModal } from '../shared/ui/LedgerRouteModal';
import { GewuUnavailablePage } from './GewuUnavailablePage';
import {
  GewuDeploymentDetailPage,
  GewuDeploymentsPage,
  ImportGewuDeploymentsPage,
} from './lazyPages';

export interface CapabilityRouteOptions {
  me: CurrentProjectUser;
  can: (permissionKey: string) => boolean;
  fallbackRoute: string;
}

export function renderCapabilityRoutes({
  me,
  can,
  fallbackRoute,
}: CapabilityRouteOptions): ReactNode[] {
  const guard = (allowed: boolean, element: ReactNode) =>
    allowed ? element : <Navigate to={fallbackRoute} replace />;

  const gewuListBg = can('capability.gewu:view') ? (
    <GewuDeploymentsPage accountId={me.id} admin={can('capability.gewu:delete')} />
  ) : null;
  const gewuDevicesListBg = can('capability.gewu_devices:view') ? (
    <GewuDevicesPage accountId={me.id} />
  ) : null;
  const agentReviewsListBg = can('capability.agent_reviews:view') ? (
    <AgentReviewPages mode="list" accountId={me.id} />
  ) : null;

  const reviewRoutes = (['list', 'import', 'detail'] as const).map((reviewMode) => (
    <Route
      key={`review-${reviewMode}`}
      path={
        '/capability/agent-reviews' +
        (reviewMode === 'list' ? '' : reviewMode === 'import' ? '/import' : '/:id')
      }
      element={guard(
        can(
          reviewMode === 'import'
            ? 'capability.agent_reviews:import'
            : 'capability.agent_reviews:view',
        ),
        reviewMode === 'list' ? (
          <AgentReviewPages mode="list" accountId={me.id} />
        ) : (
          <LedgerRouteModal
            title={reviewMode === 'import' ? '评审结果导入' : '智能体评审详情'}
            fallbackPath="/capability/agent-reviews"
            background={agentReviewsListBg}
          >
            <AgentReviewPages key={reviewMode} mode={reviewMode} accountId={me.id} />
          </LedgerRouteModal>
        ),
      )}
    />
  ));

  const intelligenceRoutes = (
    Object.keys(intelligenceTitles) as (keyof typeof intelligenceTitles)[]
  ).flatMap((kind) => {
    const permPrefix =
      kind === 'wangwu'
        ? 'capability.wangwu'
        : kind === 'agents-live'
          ? 'capability.agents_live'
          : 'capability.agents_development';
    const intelligenceBg = can(`${permPrefix}:view`) ? (
      <IntelligencePages
        key={`${kind}-bg`}
        kind={kind}
        mode="list"
        accountId={me.id}
        admin={can(`${permPrefix}:delete`)}
      />
    ) : null;
    return [
      <Route
        key={kind}
        path={`/capability/${kind}`}
        element={guard(
          can(`${permPrefix}:view`),
          <IntelligencePages
            key={kind}
            kind={kind}
            mode="list"
            accountId={me.id}
            admin={can(`${permPrefix}:delete`)}
          />,
        )}
      />,
      <Route
        key={`${kind}-import`}
        path={`/capability/${kind}/import`}
        element={guard(
          can(`${permPrefix}:import`),
          <LedgerRouteModal
            title={`${intelligenceTitles[kind]}导入`}
            fallbackPath={`/capability/${kind}`}
            background={intelligenceBg}
          >
            <IntelligencePages key={`${kind}-import`} kind={kind} mode="import" />
          </LedgerRouteModal>,
        )}
      />,
      <Route
        key={`${kind}-detail`}
        path={`/capability/${kind}/:id`}
        element={guard(
          can(`${permPrefix}:view`),
          <LedgerRouteModal
            title={`${intelligenceTitles[kind]}详情`}
            fallbackPath={`/capability/${kind}`}
            background={intelligenceBg}
          >
            <IntelligencePages key={`${kind}-detail`} kind={kind} mode="detail" />
          </LedgerRouteModal>,
        )}
      />,
    ];
  });

  return [
    ...reviewRoutes,
    <Route
      key="external-gewu"
      path="/external/gewu/"
      element={guard(can('cockpit.gewu:view'), <GewuUnavailablePage />)}
    />,
    <Route
      key="capability-root"
      path="/capability"
      element={<Navigate replace to="/capability/gewu" />}
    />,
    <Route
      key="capability-gewu"
      path="/capability/gewu"
      element={guard(
        can('capability.gewu:view'),
        <GewuDeploymentsPage accountId={me.id} admin={can('capability.gewu:delete')} />,
      )}
    />,
    <Route
      key="capability-gewu-devices"
      path="/capability/gewu-devices"
      element={guard(can('capability.gewu_devices:view'), <GewuDevicesPage accountId={me.id} />)}
    />,
    <Route
      key="capability-gewu-devices-import"
      path="/capability/gewu-devices/import"
      element={guard(
        can('capability.gewu_devices:import'),
        <LedgerRouteModal
          contentOwnsModal
          title="设备明细导入"
          fallbackPath="/capability/gewu-devices"
          background={gewuDevicesListBg}
        >
          <ImportGewuDevicesPage />
        </LedgerRouteModal>,
      )}
    />,
    <Route
      key="capability-gewu-devices-detail"
      path="/capability/gewu-devices/:id"
      element={guard(
        can('capability.gewu_devices:view'),
        <LedgerRouteModal
          title="设备明细详情"
          fallbackPath="/capability/gewu-devices"
          background={gewuDevicesListBg}
        >
          <GewuDeviceDetailPage />
        </LedgerRouteModal>,
      )}
    />,
    <Route
      key="capability-gewu-import"
      path="/capability/gewu/import"
      element={guard(
        can('capability.gewu:import'),
        <LedgerRouteModal
          contentOwnsModal
          title="格物部署导入"
          fallbackPath="/capability/gewu"
          background={gewuListBg}
        >
          <ImportGewuDeploymentsPage />
        </LedgerRouteModal>,
      )}
    />,
    <Route
      key="capability-gewu-detail"
      path="/capability/gewu/:id"
      element={guard(
        can('capability.gewu:view'),
        <LedgerRouteModal
          title="格物部署详情"
          fallbackPath="/capability/gewu"
          background={gewuListBg}
        >
          <GewuDeploymentDetailPage />
        </LedgerRouteModal>,
      )}
    />,
    ...intelligenceRoutes,
  ];
}
