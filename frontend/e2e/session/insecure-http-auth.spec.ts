import { test, expect, type Page } from '@playwright/test';
const origin = 'http://ndi-http.test:15173';
async function login(page: Page) {
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
}
/** 浏览器保留真实非安全来源，测试传输仅转发到本机隔离服务，不伪造 Web Crypto 能力。 */
async function insecureOrigin(page: Page) {
  await page.route(origin + '/**', async (route) => {
    const request = route.request();
    const headers = { ...request.headers(), host: '127.0.0.1:15173' };
    if ('origin' in headers) headers.origin = 'http://127.0.0.1:15173';
    const response = await route.fetch({
      url: request.url().replace(origin, 'http://127.0.0.1:15173'),
      headers,
      maxRedirects: 0,
    });
    await route.fulfill({ response });
  });
}
for (const width of [1440, 1120]) {
  test(`普通 HTTP ${width}px 登录退出即时跳转，无需刷新`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await insecureOrigin(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const path = '/scheduling?month=2026-10&category=GEWU&search=HTTP验收';
    await page.goto(origin + path);
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
    expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe('undefined');
    expect(await page.evaluate(() => typeof crypto.getRandomValues)).toBe('function');
    await login(page);
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    await expect(page).toHaveURL(origin + encodeURI(path));
    const epoch = await page.evaluate(() => localStorage.getItem('ndi.column-order-login'));
    expect(epoch).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    // 单独覆盖已登录会话首次初始化列偏好的路径；此前已断言登录无刷新成功。
    await page.evaluate(() => localStorage.removeItem('ndi.column-order-login'));
    await page.reload();
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('ndi.column-order-login')))
      .toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    await page
      .getByRole('dialog', { name: '确认退出登录' })
      .getByRole('button', { name: '取消' })
      .click();
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    await page
      .getByRole('dialog', { name: '确认退出登录' })
      .getByRole('button', { name: '确认退出', exact: true })
      .click();
    await expect(page).toHaveURL(origin + '/login');
    await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
    expect(await page.evaluate(async () => (await fetch('/api/v1/auth/me')).status)).toBe(401);
    await page.screenshot({ path: info.outputPath(`http-logout-${width}.png`) });
    await login(page);
    await expect(page).toHaveURL(origin + encodeURI(path));
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('ndi.column-order-login'))).not.toBe(
      epoch,
    );
    await page.screenshot({ path: info.outputPath(`http-login-${width}.png`) });
    await page.goto(origin + '/projects?keyword=HTTP');
    await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    await page
      .getByRole('dialog', { name: '确认退出登录' })
      .getByRole('button', { name: '确认退出', exact: true })
      .click();
    await expect(page).toHaveURL(origin + '/login');
    await page.goBack();
    await expect(page).toHaveURL(origin + '/login');
    await page.reload();
    await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
