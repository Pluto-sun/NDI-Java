import { Modal } from '../../shared/ui/Modal';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import './account-settings.css';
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
    <div className="form-page account-settings-page">
      <form
        className="panel form-panel account-section-card"
        aria-busy={busy === 'profile'}
        onSubmit={async (event) => {
          event.preventDefault();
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
        <div className="account-section-header">
          <h2>基本资料</h2>
        </div>
        <div className="form-grid">
          <label>
            姓名
            <input
              required
              maxLength={100}
              autoComplete="name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
          <label>
            邮箱（选填）
            <input
              type="email"
              maxLength={254}
              autoComplete="email"
              placeholder="请输入常用邮箱"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
        </div>

        <div className="account-readonly-grid">
          <div className="account-readonly-item">
            <span className="account-readonly-label">
              所属角色
              <InfoTooltip content="由管理员维护" label="所属角色维护说明" align="left" />
            </span>
            <div className="account-tag-list">
              {roleLabels.length ? (
                roleLabels.map((label) => (
                  <span key={label} className="account-tag">
                    {label}
                  </span>
                ))
              ) : (
                <span className="subtle">未分配角色</span>
              )}
            </div>
          </div>
          <div className="account-readonly-item">
            <span className="account-readonly-label">
              组织数据范围
              <InfoTooltip content="由管理员维护" label="组织数据范围维护说明" align="left" />
            </span>
            <div className="account-tag-list">
              <span className="account-tag account-tag-scope">{organizationScope}</span>
            </div>
          </div>
        </div>

        {profileError && <Feedback tone="error">{profileError}</Feedback>}
        {saved && <Feedback tone="success">个人资料已保存。</Feedback>}
        <div className="form-actions">
          <button className="primary-button" disabled={busy !== null}>
            {busy === 'profile' ? '正在保存…' : '保存资料'}
          </button>
        </div>
      </form>

      <section
        className="panel form-panel account-section-card"
        aria-labelledby="account-security-heading"
      >
        <div className="account-section-header">
          <h2 id="account-security-heading">账号安全</h2>
        </div>
        <div className="account-security-list">
          <div className="account-security-row">
            <div className="account-security-info">
              <strong>登录账号</strong>
              <span className="account-security-value">{profile.loginName}</span>
            </div>
            <button
              type="button"
              className="secondary-button"
              disabled={busy !== null}
              onClick={() => setLoginNameOpen(true)}
            >
              修改登录账号
            </button>
          </div>
          <div className="account-security-row">
            <div className="account-security-info">
              <strong>登录密码</strong>
              <span className="account-security-status">已设置</span>
            </div>
            <button
              type="button"
              className="secondary-button"
              disabled={busy !== null}
              onClick={() => {
                setPasswordError('');
                setPasswordOpen(true);
              }}
            >
              修改密码
            </button>
          </div>
        </div>
      </section>

      {loginNameOpen && (
        <LoginNameDialog onClose={() => setLoginNameOpen(false)} onChanged={onLoginNameChanged} />
      )}
      {passwordOpen && (
        <Modal title="修改密码" busy={busy === 'password'} onClose={closePassword}>
          <form
            className="account-password-form"
            aria-busy={busy === 'password'}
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
            <input
              type="text"
              name="username"
              autoComplete="username"
              value={profile.loginName}
              readOnly
              hidden
            />
            <div className="form-grid">
              <label>
                当前密码
                <input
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
                <input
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
                <input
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
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={busy !== null}
                onClick={closePassword}
              >
                取消
              </button>
              <button className="primary-button" disabled={busy !== null}>
                {busy === 'password' ? '正在修改…' : '修改密码并重新登录'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function LoginNameDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="修改登录账号" busy={busy} onClose={onClose}>
      <form
        className="account-password-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          setError('');
          try {
            await authApi.changeLoginName(
              String(data.get('password')),
              String(data.get('loginName')),
            );
            onChanged();
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : '登录账号修改失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>修改后请使用新账号重新登录。</p>
        <label>
          新登录账号
          <input
            name="loginName"
            inputMode="numeric"
            autoComplete="username"
            maxLength={11}
            pattern="1[0-9]{10}"
            required
          />
        </label>
        <label>
          当前密码
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
          />
        </label>
        {error && <Feedback tone="error">{error}</Feedback>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button className="primary-button" disabled={busy}>
            保存并重新登录
          </button>
        </div>
      </form>
    </Modal>
  );
}
