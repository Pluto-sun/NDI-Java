import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  CockpitLink,
  gewuCockpitPath,
  wangwuCockpitPath,
  revenueCockpitPath,
  schedulingCockpitPath,
} from './CockpitLink';
import { NotificationNavLinks } from '../features/approvals/NotificationNavLinks';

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
  actorId,
  reviewAccess,
  canCreate,
  canImport,
  admin,
}: {
  actorId: string;
  reviewAccess: boolean;
  canCreate: boolean;
  canImport: boolean;
  admin: boolean;
}) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="模块导航">
      <MenuGroup title="驾驶舱" active={pathname.startsWith('/workbench')}>
        <NavLink to="/workbench" end>
          项目管理驾驶舱
        </NavLink>
        <CockpitLink
          path={revenueCockpitPath}
          windowName="ndi-revenue-cockpit"
          label="计收驾驶舱"
        />
        <CockpitLink
          path={schedulingCockpitPath}
          windowName="ndi-scheduling-cockpit"
          label="排产驾驶舱"
        />
        <CockpitLink
          path={gewuCockpitPath}
          windowName="ndi-gewu-capability-cockpit"
          label="格物能力指标驾驶舱"
        />
        <CockpitLink
          path={wangwuCockpitPath}
          windowName="ndi-wangwu-capability-cockpit"
          label="万悟能力指标驾驶舱"
        />
        <NavLink to="/workbench/capability">能力指标驾驶舱</NavLink>
      </MenuGroup>
      <MenuGroup title="项目管理" active={pathname.startsWith('/projects')}>
        <NavLink to="/projects" end>
          项目列表
        </NavLink>
        {(canCreate || canImport) && <NavLink to="/projects/new">项目创建</NavLink>}
      </MenuGroup>
      <MenuGroup title="计收管理" active={pathname.startsWith('/revenue')}>
        <NavLink to="/revenue" end>
          计收列表
        </NavLink>
        {admin && <NavLink to="/revenue/organizations">组织归属省份</NavLink>}
      </MenuGroup>
      <MenuGroup title="排产管理" active={pathname.startsWith('/scheduling')}>
        <NavLink to="/scheduling" end>
          排产计划
        </NavLink>
      </MenuGroup>
      <MenuGroup title="能力指标管理" active={pathname.startsWith('/capability')}>
        {reviewAccess && <NavLink to="/capability/agent-reviews">智能体评审结果</NavLink>}
        <NavLink to="/capability/gewu">已部署格物项目清单</NavLink>
        <NavLink to="/capability/gewu-devices">已部署格物项目明细</NavLink>
        <NavLink to="/capability/wangwu">万悟部署情况</NavLink>
        <NavLink to="/capability/agents-live">已上线智能体指标追踪</NavLink>
        <NavLink to="/capability/agents-development">开发中智能体指标追踪</NavLink>
      </MenuGroup>
      <MenuGroup title="消息与审批" active={/^\/(notifications|approvals)/.test(pathname)}>
        <NotificationNavLinks actorId={actorId} />
      </MenuGroup>
      <MenuGroup title="个人中心" active={pathname === '/account' || pathname.startsWith('/admin')}>
        <NavLink to="/account">个人设置</NavLink>
        {admin && (
          <>
            <NavLink to="/admin/accounts">账号与组织</NavLink>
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
