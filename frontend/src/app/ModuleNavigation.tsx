import { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Menu, type MenuProps } from 'antd';
import {
  AccountBookOutlined,
  AppstoreOutlined,
  DashboardOutlined,
  ProjectOutlined,
  ScheduleOutlined,
  SettingOutlined,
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

function resolveSelectedKey(pathname: string): string {
  if (pathname === '/external/gewu') return gewuCockpitPath;
  if (pathname.startsWith('/projects/merges')) return '/projects/merges';
  if (pathname.startsWith('/projects/governance')) return '/projects/governance';
  if (pathname.startsWith('/projects')) return '/projects';
  if (pathname.startsWith('/opportunities')) return '/opportunities';
  if (pathname.startsWith('/benchmarks')) return '/benchmarks';
  if (pathname.startsWith('/admin/digital-product-mappings')) {
    return '/admin/digital-product-mappings';
  }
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

  void canCreate;
  void canImport;

  const items = useMemo<MenuItem[]>(() => {
    const groups: MenuItem[] = [];

    const cockpitChildren: MenuItem[] = [];
    if (hasPermission('cockpit.projects:view')) {
      cockpitChildren.push({
        key: '/workbench',
        label: <CockpitLink path="/workbench" label="商机驾驶舱" />,
      });
    }
    if (hasPermission('cockpit.revenue:view')) {
      cockpitChildren.push({
        key: revenueCockpitPath,
        label: <CockpitLink path={revenueCockpitPath} label="工业三化计收驾驶舱" />,
      });
    }
    if (hasPermission('cockpit.scheduling:view')) {
      cockpitChildren.push({
        key: schedulingCockpitPath,
        label: <CockpitLink path={schedulingCockpitPath} label="工业三化排产驾驶舱" />,
      });
    }
    if (hasPermission('cockpit.gewu:view')) {
      cockpitChildren.push({
        key: gewuCockpitPath,
        label: <CockpitLink path={gewuCockpitPath} label="格物能力指标驾驶舱" />,
      });
    }
    if (hasPermission('cockpit.wangwu:view')) {
      cockpitChildren.push({
        key: wangwuCockpitPath,
        label: <CockpitLink path={wangwuCockpitPath} label="万悟能力指标驾驶舱" />,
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

    const projectChildren: MenuItem[] = [];
    if (hasPermission('projects:view')) {
      projectChildren.push({
        key: '/projects',
        label: (
          <NavLink to="/projects" end>
            项目列表
          </NavLink>
        ),
      });
    }
    if (hasPermission('projects.merges:view')) {
      projectChildren.push({
        key: '/projects/merges',
        label: (
          <NavLink to="/projects/merges" end data-testid="nav-projects-merges">
            合并记录
          </NavLink>
        ),
      });
    }
    if (hasPermission('projects.governance:view')) {
      projectChildren.push({
        key: '/projects/governance',
        label: (
          <NavLink to="/projects/governance" end data-testid="nav-projects-governance">
            异常计收治理
          </NavLink>
        ),
      });
    }
    if (hasPermission('opportunities:view')) {
      projectChildren.push({
        key: '/opportunities',
        label: (
          <NavLink to="/opportunities" end>
            商机列表
          </NavLink>
        ),
      });
    }
    if (hasPermission('benchmarks:view')) {
      projectChildren.push({
        key: '/benchmarks',
        label: (
          <NavLink to="/benchmarks" end>
            标杆项目分配
          </NavLink>
        ),
      });
    }
    if (projectChildren.length > 0) {
      groups.push({
        key: 'projects',
        icon: <ProjectOutlined />,
        label: '项目管理',
        children: projectChildren,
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

    if (admin)
      groups.push({
        key: 'system',
        label: '系统管理',
        icon: <SettingOutlined />,
        children: [
          {
            key: '/admin/feedback',
            label: (
              <NavLink to="/admin/feedback" data-testid="feedback-admin-link">
                意见收集
              </NavLink>
            ),
          },
        ],
      });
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
          key: '/admin/approval-policies',
          label: (
            <NavLink to="/admin/approval-policies" data-testid="nav-admin-approval-policies">
              审批规则配置
            </NavLink>
          ),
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
    if (hasPermission('digital_mappings:view')) {
      personalChildren.push({
        key: '/admin/digital-product-mappings',
        label: <NavLink to="/admin/digital-product-mappings">数字化产品映射字典</NavLink>,
      });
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
  // 根路径和登录页可能先挂载侧栏，等权限守卫确定实际菜单项再初始化。
  const [openKeys, setOpenKeys] = useState<string[]>();
  if (!openKeys) {
    const group = items.find(
      (item) =>
        item && 'children' in item && item.children?.some((child) => child?.key === selectedKey),
    );
    if (group?.key) setOpenKeys([String(group.key)]);
  }

  return (
    <nav aria-label="模块导航" data-testid="app-nav-menu" className="ndi-sidebar-nav">
      <Menu
        mode="inline"
        inlineCollapsed={collapsed}
        selectedKeys={[selectedKey]}
        openKeys={collapsed ? undefined : (openKeys ?? [])}
        onOpenChange={(keys) => {
          if (!collapsed) setOpenKeys(keys);
        }}
        items={items}
        inlineIndent={16}
        className="ndi-side-menu"
      />
    </nav>
  );
}
