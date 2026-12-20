import { Form, Input, Button } from 'antd';
import { AuthSplitShell } from '../../shared/ui/AuthSplitShell';
import { useState } from 'react';
import { Feedback } from '../../shared/ui/Feedback';

export function LoginPage({
  onLogin,
  message,
  connectionError,
}: {
  onLogin: (loginName: string, password: string) => Promise<void>;
  message: string;
  connectionError: string;
}) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <AuthSplitShell
      titleId="login-title"
      headline={
        <>
          项目协作
          <br />
          从这里开始
        </>
      }
      description="统一管理项目、进展、审批和经营分析。请使用已启用的个人账号登录。"
    >
      <Form
        layout="vertical"
        style={{ width: '100%', maxWidth: 410 }}
        aria-busy={busy}
        onFinish={async () => {
          setError('');
          setBusy(true);
          try {
            await onLogin(login, password);
            setPassword('');
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : '登录失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <span className="eyebrow">联通格物</span>
        <h2 id="login-title">登录账号</h2>
        {message && <Feedback>{message}</Feedback>}
        {connectionError && (
          <Feedback tone="error">
            {connectionError}
            <Button type="link" onClick={() => window.location.reload()}>
              重新连接
            </Button>
          </Feedback>
        )}
        {error && <Feedback tone="error">{error}</Feedback>}
        <label htmlFor="login-name">账号</label>
        <Input
          size="large"
          style={{ marginBlock: '8px 16px' }}
          id="login-name"
          autoComplete="username"
          required
          maxLength={80}
          value={login}
          onChange={(event) => setLogin(event.target.value)}
        />
        <label htmlFor="login-password">密码</label>
        <Input
          size="large"
          style={{ marginBlock: '8px 16px' }}
          id="login-password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button
          htmlType="submit"
          loading={busy}
          type="primary"
          block
          size="large"
          style={{ marginTop: 20 }}
          disabled={busy || !!connectionError}
        >
          {busy ? '正在登录…' : '登录'}
        </Button>
        <p>账号未开通或忘记密码，请联系系统管理员。</p>
      </Form>
    </AuthSplitShell>
  );
}
