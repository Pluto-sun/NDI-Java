import { accountAction } from '../antd-helpers';
import { randomUUID } from 'node:crypto';
import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';

const password = 'e2e-session-password';

export async function accountLifecycle(
  { page, browser }: { page: Page; browser: Browser },
  testInfo: TestInfo,
) {
  const loginName = 'e2e_account_' + testInfo.project.name;
  await page.goto('/account');
  await expect(page.getByRole('heading', { name: '登录账号', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '选择账号', exact: true })).toHaveCount(0);
  await page.getByLabel('账号', { exact: true }).fill(loginName);
  await page.getByLabel('密码', { exact: true }).fill('incorrect-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: '账号或密码错误', hasNot: page.getByRole('alert') }),
  ).toContainText('账号或密码错误');
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '个人设置', exact: true, level: 2 }),
  ).toBeVisible();
  await page.getByTestId('app-account-menu').click();
  const settings = page.getByRole('menuitem', { name: '账号设置', exact: true });
  await expect(settings).toBeVisible();
  await expect(page.getByTestId('app-logout-btn')).toHaveCount(1);
  await expect(page.getByTestId('app-switch-actor-btn')).toHaveCount(0);
  await expect(page.getByText('切换测试账号', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('actor-picker')).toHaveCount(0);
  await settings.click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText('本地联调模式', { exact: false })).toHaveCount(0);
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === 'ndi_session')).toMatchObject({
    httpOnly: true,
    sameSite: 'Lax',
  });
  const secondDevice = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  try {
    const csrf = await secondDevice.request.get('/api/v1/auth/csrf');
    const token = (await csrf.json()).data.token;
    const secondLogin = await secondDevice.request.post('/api/v1/auth/sessions', {
      headers: { 'X-XSRF-TOKEN': token },
      data: { loginName, password },
    });
    expect(secondLogin.status()).toBe(201);
    const identity = (await secondLogin.json()).data;
    const tags = page.getByTestId('account-tag');
    await expect(tags).toHaveText([...identity.roleLabels, identity.organizationScopeLabel]);
    await page.getByRole('button', { name: '所属角色维护说明' }).hover();
    await expect(page.getByRole('tooltip')).toHaveText('由管理员维护');
    await page.mouse.move(0, 0);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await page.getByRole('button', { name: '组织数据范围维护说明' }).focus();
    await expect(page.getByRole('tooltip')).toHaveText('由管理员维护');
    const displayName = `个人资料验收-${randomUUID().slice(0, 8)}`;
    await page.getByLabel('姓名', { exact: true }).fill(displayName);
    const email = `${randomUUID()}@example.test`;
    const mailbox = page.getByRole('textbox', { name: '邮箱', exact: true });
    await mailbox.fill(email);
    await page.getByRole('button', { name: '保存资料', exact: true }).click();
    await expect(page.getByText('个人资料已保存。', { exact: true })).toBeVisible();
    await expect(page.getByTestId('app-account-menu')).toContainText(displayName);
    await page.reload();
    await expect(page.getByLabel('姓名', { exact: true })).toHaveValue(displayName);
    await expect(mailbox).toHaveValue(email);
    await page.getByRole('link', { name: '跳到主内容', exact: true }).focus();
    await page.evaluate(() => (location.hash = 'main-content'));
    await accountAction(page, '退出登录');
    await page.getByRole('button', { name: '确认退出', exact: true }).click();
    await expect(page.getByRole('heading', { name: '登录账号', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: '登录账号', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: '登录账号', exact: true })).toBeVisible();
    expect((await secondDevice.request.get('/api/v1/auth/me')).status()).toBe(200);
    await page.goto('/account');
    await page.getByLabel('账号', { exact: true }).fill(loginName);
    await page.getByLabel('密码', { exact: true }).fill(password);
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '个人设置', exact: true, level: 2 }),
    ).toBeVisible();
    await expect(page.getByLabel('当前密码', { exact: true })).toHaveCount(0);
    const passwordButton = page.getByRole('button', { name: '修改密码', exact: true });
    await passwordButton.click();
    const passwordDialog = page.getByRole('dialog', { name: '修改密码', exact: true });
    await expect(passwordDialog).toBeVisible();
    await passwordDialog.getByLabel('当前密码', { exact: true }).fill('cancelled-draft');
    await page.keyboard.press('Escape');
    await expect(passwordDialog).toHaveCount(0);
    await expect(passwordButton).toBeFocused();
    await passwordButton.click();
    await expect(passwordDialog.getByLabel('当前密码', { exact: true })).toHaveValue('');
    await passwordDialog.screenshot({ path: testInfo.outputPath('password-dialog.png') });
    await page.getByLabel('当前密码', { exact: true }).fill(password);
    await page.getByLabel('新密码', { exact: true }).fill('changed-e2e-password');
    await page.getByLabel('确认新密码', { exact: true }).fill('mismatch-password');
    await page.getByRole('button', { name: '修改密码并重新登录', exact: true }).click();
    await expect(
      passwordDialog.getByRole('alert').filter({ hasNot: page.getByRole('alert') }),
    ).toContainText('两次输入的新密码不一致');
    await page.getByLabel('确认新密码', { exact: true }).fill('changed-e2e-password');
    await page.getByRole('button', { name: '修改密码并重新登录', exact: true }).click();
    await expect(page.getByRole('heading', { name: '登录账号', exact: true })).toBeVisible();
    await expect(page.getByText('密码已修改，请重新登录。', { exact: true })).toBeVisible();
    expect((await secondDevice.request.get('/api/v1/auth/me')).status()).toBe(401);
    await page.getByLabel('账号', { exact: true }).fill(loginName);
    await page.getByLabel('密码', { exact: true }).fill('changed-e2e-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '个人设置', exact: true, level: 2 }),
    ).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasNot: page.getByRole('alert') })).toHaveCount(
      0,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    const skipLink = page.getByRole('link', { name: '跳到主内容', exact: true });
    await skipLink.evaluate((element) => (element as HTMLElement).blur());
    await expect(skipLink).not.toBeInViewport();
    await skipLink.focus();
    await expect(skipLink).toBeInViewport();
    await skipLink.evaluate((element) => (element as HTMLElement).blur());
    await page.screenshot({ path: testInfo.outputPath('account-settings.png'), fullPage: true });
    const freshCsrf = await secondDevice.request.get('/api/v1/auth/csrf');
    const renewed = await secondDevice.request.post('/api/v1/auth/sessions', {
      headers: { 'X-XSRF-TOKEN': (await freshCsrf.json()).data.token },
      data: { loginName, password: 'changed-e2e-password' },
    });
    expect(renewed.status()).toBe(201);
    await page.getByRole('button', { name: '修改登录账号', exact: true }).click();
    const loginDialog = page.getByRole('dialog', { name: '修改登录账号', exact: true });
    const newLogin =
      '1399000110' + (1 + ['desktop', 'chrome', 'firefox', 'edge'].indexOf(testInfo.project.name));
    await loginDialog.getByLabel('新登录账号', { exact: true }).fill(newLogin);
    await loginDialog.getByLabel('当前密码', { exact: true }).fill('incorrect-password');
    await loginDialog.getByRole('button', { name: '保存并重新登录', exact: true }).click();
    await expect(
      loginDialog.getByRole('alert').filter({ hasNot: page.getByRole('alert') }),
    ).toContainText('当前密码不正确');
    await loginDialog.getByLabel('当前密码', { exact: true }).fill('changed-e2e-password');
    await loginDialog.getByRole('button', { name: '保存并重新登录', exact: true }).click();
    await expect(page.getByText('登录账号已修改，请用新账号登录。', { exact: true })).toBeVisible();
    expect((await secondDevice.request.get('/api/v1/auth/me')).status()).toBe(401);
    await page.getByLabel('账号', { exact: true }).fill(loginName);
    await page.getByLabel('密码', { exact: true }).fill('changed-e2e-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: '账号或密码错误', hasNot: page.getByRole('alert') }),
    ).toContainText('账号或密码错误');
    await page.getByLabel('账号', { exact: true }).fill(newLogin);
    await page.getByLabel('密码', { exact: true }).fill('changed-e2e-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '个人设置', exact: true, level: 2 }),
    ).toBeVisible();
    const row = page.getByTestId('login-name-row').filter({ hasText: '修改登录账号' });
    await expect(row.getByText('登录账号', { exact: true })).toBeVisible();
    await expect(row.getByText(newLogin, { exact: true })).toBeVisible();
    await expect(tags).toHaveText([...identity.roleLabels, identity.organizationScopeLabel]);
  } finally {
    await secondDevice.close();
  }
}
