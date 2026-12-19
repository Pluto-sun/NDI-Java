import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Layout, Modal } from 'antd';
import { LogoutOutlined, SwapOutlined } from '@ant-design/icons';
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
          <div className="topbar-breadcrumb">
            <span className="topbar-title">工业三化运营管理平台</span>
            {title && (
              <>
                <span aria-hidden="true">/</span>
                <h1>{title}</h1>
              </>
            )}
          </div>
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
          <TopbarMessageCenter
            actorId={me.id}
            canViewApprovals={canViewApprovals}
            canViewNotifications={canViewNotifications}
          />
          <span className="account-display-name" title={me.displayName}>
            {me.displayName}
          </span>
          <Button
            type="text"
            size="small"
            disabled={loggingOut}
            icon={
              mode === 'LOCAL_ACTOR' ? (
                <SwapOutlined aria-hidden="true" />
              ) : (
                <LogoutOutlined aria-hidden="true" />
              )
            }
            data-testid={mode === 'LOCAL_ACTOR' ? 'app-switch-actor-btn' : 'app-logout-btn'}
            onClick={() => {
              if (mode === 'LOCAL_ACTOR') onSwitchActor();
              else onOpenLogoutConfirm();
            }}
          >
            {mode === 'LOCAL_ACTOR' ? '切换测试账号' : loggingOut ? '正在退出…' : '退出登录'}
          </Button>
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
