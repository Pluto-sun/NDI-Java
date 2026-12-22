import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { LoginNameDialog } from './LoginNameDialog';
import { Button, Card, Descriptions, Form, Input, Tag } from 'antd';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { useState } from 'react';
import { authApi, type AccountProfile } from './api';
import { Feedback } from '../../shared/ui/Feedback';

export function AccountSettingsPage({
  profile,
  onUpdated,
  onPasswordChanged,
  onLoginNameChanged,
}: {
  profile: AccountProfile;
  onUpdated: (user: AccountProfile) => void;
  onPasswordChanged: () => void;
  onLoginNameChanged: () => void;
}) {
  const [loginNameOpen, setLoginNameOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<'profile' | 'password' | null>(null);

  const { roleLabels, organizationScopeLabel: organizationScope } = profile;

  function closePassword() {
    setPasswordOpen(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError('');
  }

  return (
    <div
      className="ndi-antd-scope"
      style={{
        display: 'grid',
        gap: 'var(--ndi-section-gap)',
        padding: '12px var(--ndi-page-gutter-x)',
        width: '100%',
        maxWidth: 'none',
        boxSizing: 'border-box',
      }}
    >
      <h2 style={{ margin: 0, fontSize: 18 }}>个人设置</h2>
      <Card title="基本资料">
        <Form
          layout="vertical"
          onFinish={async () => {
            setProfileError('');
            setSaved(false);
            setBusy('profile');
            try {
              const updated = await authApi.update(displayName, email);
              onUpdated(updated);
              setDisplayName(updated.displayName);
              setEmail(updated.email ?? '');
              setSaved(true);
            } catch (cause) {
              setProfileError(cause instanceof Error ? cause.message : '资料保存失败');
            } finally {
              setBusy(null);
            }
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item label="姓名" htmlFor="profile-name">
              {' '}
              <Input
                allowClear
                id="profile-name"
                required
                maxLength={100}
                autoComplete="name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </Form.Item>
            <Form.Item label="邮箱" htmlFor="profile-email">
              {' '}
              <Input
                allowClear
                id="profile-email"
                type="email"
                maxLength={254}
                autoComplete="email"
                placeholder="请输入常用邮箱"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Form.Item>
          </div>
          <Descriptions
            column={2}
            items={[
              {
                key: 'roles',
                label: (
                  <>
                    所属角色
                    <InfoTooltip content="由管理员维护" label="所属角色维护说明" align="left" />
                  </>
                ),
                children: roleLabels.length
                  ? roleLabels.map((label) => (
                      <Tag data-testid="account-tag" key={label}>
                        {label}
                      </Tag>
                    ))
                  : '未分配角色',
              },
              {
                key: 'scope',
                label: (
                  <>
                    组织数据范围
                    <InfoTooltip content="由管理员维护" label="组织数据范围维护说明" align="left" />
                  </>
                ),
                children: <Tag data-testid="account-tag">{organizationScope}</Tag>,
              },
            ]}
          />{' '}
          {profileError && <Feedback tone="error">{profileError}</Feedback>}
          {saved && <Feedback tone="success">个人资料已保存。</Feedback>}
          <div style={{ display: 'flex', gap: 10, marginTop: 16, justifyContent: 'end' }}>
            <Button htmlType="submit" color="primary" variant="outlined" disabled={busy !== null}>
              {busy === 'profile' ? '正在保存…' : '保存资料'}
            </Button>
          </div>
        </Form>
      </Card>
      <Card title="账号安全">
        <div
          data-testid="login-name-row"
          style={{ display: 'flex', alignItems: 'center', gap: 24 }}
        >
          <strong>登录账号</strong>
          <span style={{ flex: 1 }}>{profile.loginName}</span>{' '}
          <Button disabled={busy !== null} onClick={() => setLoginNameOpen(true)}>
            修改登录账号
          </Button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginTop: 16 }}>
          <strong>登录密码</strong>
          <span style={{ flex: 1 }}>已设置</span>{' '}
          <Button
            disabled={busy !== null}
            onClick={() => {
              setPasswordError('');
              setPasswordOpen(true);
            }}
          >
            修改密码
          </Button>
        </div>
      </Card>
      {loginNameOpen && (
        <LoginNameDialog onClose={() => setLoginNameOpen(false)} onChanged={onLoginNameChanged} />
      )}
      <FormModalShell
        width={860}
        open={passwordOpen}
        footer={null}
        title="修改密码"
        submitting={busy === 'password'}
        onCancel={closePassword}
      >
        <form
          id="account-settings-page"
          style={{ display: 'grid', gap: 12 }}
          aria-busy={busy === 'password'}
          onKeyDown={(event) => {
            // Portal 在输入法结束后短暂忽略 Escape，此处只处理本表单内已结束输入的按键。
            if (
              event.key !== 'Escape' ||
              event.nativeEvent.isComposing ||
              event.defaultPrevented ||
              busy === 'password' ||
              !event.currentTarget.contains(event.target as Node)
            ) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            closePassword();
          }}
          onSubmit={async (event) => {
            event.preventDefault();
            setPasswordError('');
            if (newPassword !== confirmPassword) {
              setPasswordError('两次输入的新密码不一致。');
              return;
            }
            if (newPassword === currentPassword) {
              setPasswordError('新密码不能与当前密码相同。');
              return;
            }
            setBusy('password');
            try {
              await authApi.changePassword(currentPassword, newPassword);
              closePassword();
              onPasswordChanged();
            } catch (cause) {
              setPasswordError(cause instanceof Error ? cause.message : '密码修改失败');
            } finally {
              setBusy(null);
            }
          }}
        >
          <p id="password-help">
            新密码为 6 至 128 个字符。修改成功后，所有已登录设备都会退出，需要重新登录。
          </p>
          <Input
            type="text"
            name="username"
            autoComplete="username"
            value={profile.loginName}
            readOnly
            hidden
          />
          <div className="overlay-fields">
            <label>
              当前密码
              <Input
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </label>
            <label>
              新密码
              <Input
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={128}
                aria-describedby="password-help"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </label>
            <label>
              确认新密码
              <Input
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
          </div>
          {passwordError && <Feedback tone="error">{passwordError}</Feedback>}
          <OverlayActions
            values={[currentPassword, newPassword, confirmPassword]}
            busy={busy !== null}
            onCancel={closePassword}
          >
            <Button
              form="account-settings-page"
              htmlType="submit"
              type="primary"
              disabled={busy !== null}
            >
              {busy === 'password' ? '正在修改…' : '修改密码并重新登录'}
            </Button>
          </OverlayActions>
        </form>
      </FormModalShell>
    </div>
  );
}
