import { FeedbackBox } from '../features/feedback/FeedbackBox';
import { usePermissions } from '../shared/auth/PermissionContext';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Avatar, Dropdown, Button, Layout, Modal } from 'antd';
import { LogoutOutlined, SwapOutlined, UserOutlined } from '@ant-design/icons';
import type { AuthenticationMode } from '../features/auth/api';
import { TopbarMessageCenter } from '../features/approvals/TopbarMessageCenter';
import type { CurrentProjectUser } from '../shared/types';
import { ProjectStageTabs } from '../shared/ui/ProjectStageTabs';

const { Header } = Layout;

export interface AppHeaderProps {
  me: CurrentProjectUser;
  mode: AuthenticationMode | null;
  title?: string;
  canViewApprovals: boolean;
  canViewNotifications: boolean;
  loggingOut: boolean;
  confirmLogout: boolean;
  logoutError: string;
  onOpenLogoutConfirm: () => void;
  onCloseLogoutConfirm: () => void;
  onConfirmLogout: () => Promise<void>;
  onSwitchActor: () => void;
}

export function AppHeader({
  me,
  mode,
  title,
  canViewApprovals,
  canViewNotifications,
  loggingOut,
  confirmLogout,
  logoutError,
  onOpenLogoutConfirm,
  onCloseLogoutConfirm,
  onConfirmLogout,
  onSwitchActor,
}: AppHeaderProps) {
  const location = useLocation();
  const { fallbackRoute } = usePermissions();
  const navigate = useNavigate();

  const revenueListRoute = location.pathname === '/revenue' || location.pathname === '/revenue/';
  const hasStages = location.pathname === '/workbench';
  const stage = new URLSearchParams(location.search).get('stage') ?? '';

  return (
    <>
      <Header
        className={
          revenueListRoute
            ? 'topbar revenue-list-topbar ndi-antd-header ndi-antd-scope'
            : 'topbar ndi-antd-header ndi-antd-scope'
        }
        data-testid="app-header"
      >
        <div className="topbar-main">
          <nav aria-label="面包屑" className="topbar-breadcrumb">
            <Link to={fallbackRoute} className="topbar-title" style={{ color: 'inherit' }}>
              工业三化运营管理平台
            </Link>
            {title && (
              <>
                <span aria-hidden="true">/</span>
                <h1>{title}</h1>
              </>
            )}
          </nav>
          {hasStages && (
            <ProjectStageTabs
              value={stage}
              onChange={(value) => {
                const params = new URLSearchParams(location.search);
                if (value) params.set('stage', value);
                else params.delete('stage');
                params.delete('page');
                navigate({ pathname: location.pathname, search: params.toString() });
              }}
            />
          )}
        </div>
        <div className="account">
          <FeedbackBox key={me.id + location.key} />
          <TopbarMessageCenter
            actorId={me.id}
            canViewApprovals={canViewApprovals}
            canViewNotifications={canViewNotifications}
          />
          <Dropdown
            trigger={['click']}
            disabled={loggingOut}
            destroyOnHidden
            menu={{
              items: [
                { key: 'account', label: '账号设置', icon: <UserOutlined aria-hidden="true" /> },
                ...(mode === 'LOCAL_ACTOR'
                  ? [
                      {
                        key: 'switch',
                        label: <span data-testid="app-switch-actor-btn">切换测试账号</span>,
                        icon: <SwapOutlined aria-hidden="true" />,
                      },
                    ]
                  : mode === 'SESSION'
                    ? [
                        {
                          key: 'logout',
                          label: <span data-testid="app-logout-btn">退出登录</span>,
                          icon: <LogoutOutlined aria-hidden="true" />,
                        },
                      ]
                    : []),
              ],
              onClick: ({ key }) => {
                if (key === 'account') navigate('/account');
                else if (key === 'switch' && mode === 'LOCAL_ACTOR') onSwitchActor();
                else if (key === 'logout' && mode === 'SESSION') onOpenLogoutConfirm();
              },
            }}
          >
            <Button
              type="text"
              data-testid="app-account-menu"
              aria-label={`账号菜单 ${me.displayName}`}
              loading={loggingOut}
            >
              <Avatar size="small" style={{ backgroundColor: '#D61F26' }}>
                {me.displayName.slice(0, 1)}
              </Avatar>
              <span className="account-display-name" title={me.displayName}>
                {me.displayName}
              </span>
            </Button>
          </Dropdown>
        </div>
      </Header>

      <Modal
        open={confirmLogout}
        title="确认退出登录"
        destroyOnHidden
        mask={{ closable: !loggingOut }}
        closable={!loggingOut}
        keyboard={!loggingOut}
        confirmLoading={loggingOut}
        okText={loggingOut ? '正在退出…' : '确认退出'}
        cancelText="取消"
        onCancel={onCloseLogoutConfirm}
        onOk={() => void onConfirmLogout()}
      >
        <h2 tabIndex={-1} style={{ margin: '0 0 12px', fontSize: 16 }}>
          退出当前账号？
        </h2>
        {logoutError && <Alert type="error" title={logoutError} showIcon />}
      </Modal>
    </>
  );
}
