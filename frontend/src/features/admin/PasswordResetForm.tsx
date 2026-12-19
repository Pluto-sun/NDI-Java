import { Button, Input } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Feedback } from '../../shared/ui/Feedback';
import { adminApi, type AdminAccount } from './api';

export function PasswordResetForm({
  user,
  isSelf,
  onSaved,
  onCancel,
}: {
  user: AdminAccount;
  isSelf: boolean;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <form
      className="panel form-panel admin-editor"
      aria-busy={busy}
      onSubmit={async (event) => {
        event.preventDefault();
        setError('');
        if (password !== confirmation) {
          setError('两次输入的重置密码不一致。');
          return;
        }
        setBusy(true);
        try {
          await adminApi.reset(user, password);
          setPassword('');
          setConfirmation('');
          await onSaved();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : '密码重置失败');
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 tabIndex={-1} ref={title}>
        重置账号密码
      </h2>
      <p>
        {user.displayName}（{user.loginName}）的所有旧会话将失效。
        {isSelf
          ? '你正在重置自己的密码，提交后需要重新登录。'
          : '请通过安全渠道告知账号本人新密码。'}
      </p>
      {error && <Feedback tone="error">{error}</Feedback>}
      <Input type="text" autoComplete="username" value={user.loginName} readOnly hidden />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12 }}>
        <label>
          重置密码
          <Input
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label>
          确认重置密码
          <Input
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            maxLength={128}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </label>
      </div>
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          justifyContent: 'flex-end',
          marginBlock: 12,
        }}
      >
        <Button htmlType="button" disabled={busy} onClick={onCancel}>
          取消重置
        </Button>
        <Button htmlType="submit" type="primary" disabled={busy}>
          {busy ? '正在重置…' : '确认重置密码'}
        </Button>
      </div>
    </form>
  );
}
