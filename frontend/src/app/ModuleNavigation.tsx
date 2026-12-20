import { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Menu, type MenuProps } from 'antd';
import {
  AccountBookOutlined,
  AppstoreOutlined,
  DashboardOutlined,
  ProjectOutlined,
  ScheduleOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  CockpitLink,
  gewuCockpitPath,
  revenueCockpitPath,
  schedulingCockpitPath,
  wangwuCockpitPath,
} from './CockpitLink';
import { usePermissions } from '../shared/auth/PermissionContext';

type MenuItem = Required<MenuProps>['items'][number];

const DEFAULT_OPEN_KEYS = [
  'cockpit',
  'projects',
  'revenue',
  'production',
  'capability',
  'personal',
];

function resolveSelectedKey(pathname: string): string {
  if (pathname.startsWith('/workbench')) return '/workbench';
  if (pathname.startsWith('/projects')) return '/projects';
  if (pathname.startsWith('/revenue/organizations')) return '/revenue/organizations';
  if (pathname.startsWith('/revenue')) return '/revenue';
  if (pathname.startsWith('/scheduling')) return '/scheduling';
  if (pathname.startsWith('/capability/agent-reviews')) return '/capability/agent-reviews';
  if (pathname.startsWith('/capability/gewu-devices')) return '/capability/gewu-devices';
  if (pathname.startsWith('/capability/gewu')) return '/capability/gewu';
  if (pathname.startsWith('/capability/wangwu')) return '/capability/wangwu';
  if (pathname.startsWith('/capability/agents-live')) return '/capability/agents-live';
  if (pathname.startsWith('/capability/agents-development')) {
    return '/capability/agents-development';
  }
  if (pathname.startsWith('/admin/historical-snapshots')) return '/admin/historical-snapshots';
  return pathname;
}

export function ModuleNavigation({
  collapsed = false,
  reviewAccess,
  canCreate,
  canImport,
  admin,
}: {
  collapsed?: boolean;
  reviewAccess: boolean;
  canCreate: boolean;
  canImport: boolean;
  admin: boolean;
}) {
  const { pathname } = useLocation();
  const { hasPermission } = usePermissions();
  const [openKeys, setOpenKeys] = useState<string[]>(DEFAULT_OPEN_KEYS);

  void canCreate;
  void canImport;

  const items = useMemo<MenuItem[]>(() => {
    const groups: MenuItem[] = [];

    const cockpitChildren: MenuItem[] = [];
    if (hasPermission('cockpit.projects:view')) {
      cockpitChildren.push({
        key: '/workbench',
        label: (
          <NavLink to="/workbench" end>
            项目管理驾驶舱
          </NavLink>
        ),
      });
    }
    if (hasPermission('cockpit.revenue:view')) {
      cockpitChildren.push({
        key: revenueCockpitPath,
        label: (
          <CockpitLink
            path={revenueCockpitPath}
            windowName="ndi-revenue-cockpit"
            label="工业三化计收驾驶舱"
          />
        ),
      });
    }
    if (hasPermission('cockpit.scheduling:view')) {
      cockpitChildren.push({
        key: schedulingCockpitPath,
        label: (
          <CockpitLink
            path={schedulingCockpitPath}
            windowName="ndi-scheduling-cockpit"
            label="工业三化排产驾驶舱"
          />
        ),
      });
    }
    if (hasPermission('cockpit.gewu:view')) {
      cockpitChildren.push({
        key: gewuCockpitPath,
        label: (
          <CockpitLink
            path={gewuCockpitPath}
            windowName="ndi-gewu-capability-cockpit"
            label="格物能力指标驾驶舱"
          />
        ),
      });
    }
    if (hasPermission('cockpit.wangwu:view')) {
      cockpitChildren.push({
        key: wangwuCockpitPath,
        label: (
          <CockpitLink
            path={wangwuCockpitPath}
            windowName="ndi-wangwu-capability-cockpit"
            label="万悟能力指标驾驶舱"
          />
        ),
      });
    }
    if (cockpitChildren.length > 0) {
      groups.push({
        key: 'cockpit',
        icon: <DashboardOutlined />,
        label: '驾驶舱',
        children: cockpitChildren,
      });
    }

    if (hasPermission('projects:view')) {
      groups.push({
        key: 'projects',
        icon: <ProjectOutlined />,
        label: '项目管理',
        children: [
          {
            key: '/projects',
            label: (
              <NavLink to="/projects" end>
                项目列表
              </NavLink>
            ),
          },
        ],
      });
    }

    const revenueChildren: MenuItem[] = [];
    if (hasPermission('revenue:view')) {
      revenueChildren.push({
        key: '/revenue',
        label: (
          <NavLink to="/revenue" end>
            计收列表
          </NavLink>
        ),
      });
    }
    if (admin) {
      revenueChildren.push({
        key: '/revenue/organizations',
        label: <NavLink to="/revenue/organizations">组织归属省份</NavLink>,
      });
    }
    if (revenueChildren.length > 0) {
      groups.push({
        key: 'revenue',
        icon: <AccountBookOutlined />,
        label: '计收管理',
        children: revenueChildren,
      });
    }

    if (hasPermission('production:view')) {
      groups.push({
        key: 'production',
        icon: <ScheduleOutlined />,
        label: '排产管理',
        children: [
          {
            key: '/scheduling',
            label: (
              <NavLink to="/scheduling" end>
                排产计划
              </NavLink>
            ),
          },
        ],
      });
    }

    const capabilityChildren: MenuItem[] = [];
    if (reviewAccess && hasPermission('capability.agent_reviews:view')) {
      capabilityChildren.push({
        key: '/capability/agent-reviews',
        label: <NavLink to="/capability/agent-reviews">智能体评审结果</NavLink>,
      });
    }
    if (hasPermission('capability.gewu:view')) {
      capabilityChildren.push({
        key: '/capability/gewu',
        label: <NavLink to="/capability/gewu">已部署格物项目清单</NavLink>,
      });
    }
    if (hasPermission('capability.gewu_devices:view')) {
      capabilityChildren.push({
        key: '/capability/gewu-devices',
        label: <NavLink to="/capability/gewu-devices">已部署格物项目明细</NavLink>,
      });
    }
    if (hasPermission('capability.wangwu:view')) {
      capabilityChildren.push({
        key: '/capability/wangwu',
        label: <NavLink to="/capability/wangwu">万悟部署情况</NavLink>,
      });
    }
    if (hasPermission('capability.agents_live:view')) {
      capabilityChildren.push({
        key: '/capability/agents-live',
        label: <NavLink to="/capability/agents-live">已上线智能体指标追踪</NavLink>,
      });
    }
    if (hasPermission('capability.agents_development:view')) {
      capabilityChildren.push({
        key: '/capability/agents-development',
        label: <NavLink to="/capability/agents-development">开发中智能体指标追踪</NavLink>,
      });
    }
    if (capabilityChildren.length > 0) {
      groups.push({
        key: 'capability',
        icon: <AppstoreOutlined />,
        label: '能力指标管理',
        children: capabilityChildren,
      });
    }

    const personalChildren: MenuItem[] = [
      {
        key: '/account',
        label: <NavLink to="/account">个人设置</NavLink>,
      },
    ];
    if (admin) {
      personalChildren.push(
        { key: '/admin/accounts', label: <NavLink to="/admin/accounts">账号与组织</NavLink> },
        {
          key: '/admin/permissions',
          label: <NavLink to="/admin/permissions">角色权限配置</NavLink>,
        },
        {
          key: '/admin/list-columns',
          label: <NavLink to="/admin/list-columns">列表列配置</NavLink>,
        },
        {
          key: '/admin/reviewer-provinces',
          label: <NavLink to="/admin/reviewer-provinces">接口人范围</NavLink>,
        },
        { key: '/admin/inactivity', label: <NavLink to="/admin/inactivity">督办管理</NavLink> },
        {
          key: '/admin/reminder-recipients',
          label: <NavLink to="/admin/reminder-recipients">督办接收人配置</NavLink>,
        },
        { key: '/admin/backups', label: <NavLink to="/admin/backups">备份管理</NavLink> },
        {
          key: '/admin/historical-snapshots',
          label: <NavLink to="/admin/historical-snapshots">历史快照导入</NavLink>,
        },
      );
    }
    groups.push({
      key: 'personal',
      icon: <UserOutlined />,
      label: '个人中心',
      children: personalChildren,
    });

    return groups;
  }, [admin, hasPermission, reviewAccess]);

  const selectedKey = resolveSelectedKey(pathname);

  return (
    <nav aria-label="模块导航" data-testid="app-nav-menu" className="ndi-sidebar-nav">
      <Menu
        mode="inline"
        inlineCollapsed={collapsed}
        selectedKeys={[selectedKey]}
        openKeys={collapsed ? undefined : openKeys}
        onOpenChange={(keys) => setOpenKeys(keys)}
        items={items}
        inlineIndent={16}
        className="ndi-side-menu"
      />
    </nav>
  );
}
