import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  CockpitLink,
  gewuCockpitPath,
  wangwuCockpitPath,
  revenueCockpitPath,
  schedulingCockpitPath,
} from './CockpitLink';
import { usePermissions } from '../shared/auth/PermissionContext';

function MenuGroup({
  title,
  active,
  children,
}: {
  title: string;
  active: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  return (
    <section className={`nav-module${active ? ' nav-module-active' : ''}`}>
      <button
        className="nav-module-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span>{title}</span>
        <span aria-hidden="true">{expanded ? '⌄' : '›'}</span>
      </button>
      {expanded && <div className="nav-module-children">{children}</div>}
    </section>
  );
}
export function ModuleNavigation({
  reviewAccess,
  canCreate,
  canImport,
  admin,
}: {
  reviewAccess: boolean;
  canCreate: boolean;
  canImport: boolean;
  admin: boolean;
}) {
  const { pathname } = useLocation();
  const { hasPermission } = usePermissions();

  const showCockpitProjects = hasPermission('cockpit.projects:view');
  const showCockpitRevenue = hasPermission('cockpit.revenue:view');
  const showCockpitScheduling = hasPermission('cockpit.scheduling:view');
  const showCockpitGewu = hasPermission('cockpit.gewu:view');
  const showCockpitWangwu = hasPermission('cockpit.wangwu:view');
  const showCockpitGroup =
    showCockpitProjects ||
    showCockpitRevenue ||
    showCockpitScheduling ||
    showCockpitGewu ||
    showCockpitWangwu;

  const showProjectsList = hasPermission('projects:view');
  const showProjectsEntry =
    showProjectsList &&
    ((canCreate && hasPermission('projects:create')) ||
      (canImport && hasPermission('projects:import')));
  const showProjectsGroup = showProjectsList || showProjectsEntry;

  const showRevenueList = hasPermission('revenue:view');
  const showRevenueGroup = showRevenueList || admin;

  const showProductionList = hasPermission('production:view');

  const showAgentReviews = reviewAccess && hasPermission('capability.agent_reviews:view');
  const showGewu = hasPermission('capability.gewu:view');
  const showGewuDevices = hasPermission('capability.gewu_devices:view');
  const showWangwu = hasPermission('capability.wangwu:view');
  const showAgentsLive = hasPermission('capability.agents_live:view');
  const showAgentsDev = hasPermission('capability.agents_development:view');
  const showCapabilityGroup =
    showAgentReviews ||
    showGewu ||
    showGewuDevices ||
    showWangwu ||
    showAgentsLive ||
    showAgentsDev;

  return (
    <nav aria-label="模块导航">
      {showCockpitGroup && (
        <MenuGroup title="驾驶舱" active={pathname.startsWith('/workbench')}>
          {showCockpitProjects && (
            <NavLink to="/workbench" end>
              项目管理驾驶舱
            </NavLink>
          )}
          {showCockpitRevenue && (
            <CockpitLink
              path={revenueCockpitPath}
              windowName="ndi-revenue-cockpit"
              label="工业三化计收驾驶舱"
            />
          )}
          {showCockpitScheduling && (
            <CockpitLink
              path={schedulingCockpitPath}
              windowName="ndi-scheduling-cockpit"
              label="排产驾驶舱"
            />
          )}
          {showCockpitGewu && (
            <CockpitLink
              path={gewuCockpitPath}
              windowName="ndi-gewu-capability-cockpit"
              label="格物能力指标驾驶舱"
            />
          )}
          {showCockpitWangwu && (
            <CockpitLink
              path={wangwuCockpitPath}
              windowName="ndi-wangwu-capability-cockpit"
              label="万悟能力指标驾驶舱"
            />
          )}
        </MenuGroup>
      )}
      {showProjectsGroup && (
        <MenuGroup title="项目管理" active={pathname.startsWith('/projects')}>
          {showProjectsList && (
            <NavLink to="/projects" end>
              项目列表
            </NavLink>
          )}
          {showProjectsEntry && <NavLink to="/projects/new">项目创建</NavLink>}
        </MenuGroup>
      )}
      {showRevenueGroup && (
        <MenuGroup title="计收管理" active={pathname.startsWith('/revenue')}>
          {showRevenueList && (
            <NavLink to="/revenue" end>
              计收列表
            </NavLink>
          )}
          {admin && <NavLink to="/revenue/organizations">组织归属省份</NavLink>}
        </MenuGroup>
      )}
      {showProductionList && (
        <MenuGroup title="排产管理" active={pathname.startsWith('/scheduling')}>
          <NavLink to="/scheduling" end>
            排产计划
          </NavLink>
        </MenuGroup>
      )}
      {showCapabilityGroup && (
        <MenuGroup title="能力指标管理" active={pathname.startsWith('/capability')}>
          {showAgentReviews && <NavLink to="/capability/agent-reviews">智能体评审结果</NavLink>}
          {showGewu && <NavLink to="/capability/gewu">已部署格物项目清单</NavLink>}
          {showGewuDevices && <NavLink to="/capability/gewu-devices">已部署格物项目明细</NavLink>}
          {showWangwu && <NavLink to="/capability/wangwu">万悟部署情况</NavLink>}
          {showAgentsLive && <NavLink to="/capability/agents-live">已上线智能体指标追踪</NavLink>}
          {showAgentsDev && (
            <NavLink to="/capability/agents-development">开发中智能体指标追踪</NavLink>
          )}
        </MenuGroup>
      )}
      <MenuGroup title="个人中心" active={pathname === '/account' || pathname.startsWith('/admin')}>
        <NavLink to="/account">个人设置</NavLink>
        {admin && (
          <>
            <NavLink to="/admin/accounts">账号与组织</NavLink>
            <NavLink to="/admin/permissions">角色权限配置</NavLink>
            <NavLink to="/admin/list-columns">列表列配置</NavLink>
            <NavLink to="/admin/reviewer-provinces">接口人范围</NavLink>
            <NavLink to="/admin/inactivity">督办管理</NavLink>
            <NavLink to="/admin/reminder-recipients">督办接收人配置</NavLink>
            <NavLink to="/admin/backups">备份管理</NavLink>
            <NavLink to="/admin/historical-snapshots">历史快照导入</NavLink>
          </>
        )}
      </MenuGroup>
    </nav>
  );
}
