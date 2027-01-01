import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { login, logout } from '../support/account';

test('真实会话记录登录失败与登出，普通账号访问日志三接口均被拒绝', async ({ page }) => {
  const api = '/api/v1/admin/operation-logs';
  const attempted = 'audit_' + randomUUID().slice(0, 12);
  await page.goto('/login');
  await login(page, attempted);
  await expect(
    page.getByRole('alert').filter({ hasText: '账号或密码错误', hasNot: page.getByRole('alert') }),
  ).toBeVisible();
  await login(page, 'e2e_group');
  await expect(page.getByTestId('app-nav-menu')).toBeVisible();
  for (const suffix of ['', '/' + randomUUID(), '/export']) {
    const response = await page.request.get(api + suffix);
    expect(response.status()).toBe(403);
    expect((await response.json()).code).toBe('AUTH_FORBIDDEN');
  }
  const [signedOut] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/v1/auth/sessions/current') &&
        r.request().method() === 'DELETE' &&
        r.ok(),
    ),
    logout(page),
  ]);
  const requestId = await signedOut.headerValue('x-request-id');
  expect(requestId).toBeTruthy();
  await login(page);
  await expect(page.getByTestId('app-nav-menu')).toBeVisible();
  await page.goto(
    '/admin/operation-logs?module=AUTH&actionType=LOGIN&result=FAILURE&keyword=' + attempted,
  );
  await expect(page.getByTestId('operation-logs-table')).toContainText(attempted);
  await page.getByTestId('operation-logs-view-btn').first().click();
  const drawer = page.getByTestId('operation-logs-drawer');
  await expect(drawer).toContainText('IDENTITY_LOGIN_FAILED');
  await expect(drawer).toContainText('INVALID_CREDENTIALS');
  await expect(drawer).not.toContainText('e2e-session-password');
  const response = await page.request.get(
    api + '?module=AUTH&actionType=LOGOUT&actor=e2e_group&result=SUCCESS',
  );
  expect(response.ok()).toBeTruthy();
  const rows: { id: string }[] = (await response.json()).data.items;
  const details = await Promise.all(
    rows.map(async (row) => (await (await page.request.get(api + '/' + row.id)).json()).data),
  );
  expect(details).toContainEqual(
    expect.objectContaining({ actorLogin: 'e2e_group', eventType: 'IDENTITY_LOGOUT', requestId }),
  );
});
