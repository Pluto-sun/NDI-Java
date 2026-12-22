import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Button, Input } from 'antd';
import { useState } from 'react';
import { authApi } from './api';
import { Feedback } from '../../shared/ui/Feedback';
export function LoginNameDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <FormModalShell open footer={null} title="修改登录账号" submitting={busy} onCancel={onClose}>
      <form
        id="login-name-dialog"
        style={{ display: 'grid', gap: 12 }}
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
        <div className="overlay-pair">
          <label>
            新登录账号
            <Input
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
            <Input
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              required
            />
          </label>
        </div>
        {error && <Feedback tone="error">{error}</Feedback>}
        <OverlayActions formId="login-name-dialog" busy={busy} onCancel={onClose}>
          <Button form="login-name-dialog" htmlType="submit" type="primary" disabled={busy}>
            保存并重新登录
          </Button>
        </OverlayActions>
      </form>
    </FormModalShell>
  );
}
