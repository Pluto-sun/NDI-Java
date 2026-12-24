import { accountAction } from '../antd-helpers';
import { closeOpenDialogs } from '../support/modals';
import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

async function login(page: Page, loginName = 'e2e_admin') {
  await page.getByLabel('账号', { exact: true }).fill(loginName);
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

async function logout(page: Page) {
  await closeOpenDialogs(page);
  await accountAction(page, '退出登录');
  await page
    .getByRole('dialog', { name: '确认退出登录' })
    .getByRole('button', { name: '确认退出', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
}

test('无深链登录默认进入项目列表', async ({ page }) => {
  await page.goto('/login');
  await login(page);
  await expect(page).toHaveURL('/projects');
  await page.goto('/');
  await expect(page).toHaveURL('/projects');
  await expect(
    page.getByTestId('app-nav-menu').locator('.ant-menu-submenu-open > .ant-menu-submenu-title'),
  ).toHaveText(['项目管理']);
  await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
});

test('取消保持会话，同账号恢复筛选，切换账号返回首页', async ({ page }) => {
  const path = '/scheduling?month=2026-10&category=GEWU&search=验收';
  await page.goto(path);
  await login(page);
  const list = page.getByRole('heading', { name: '排产计划', exact: true });
  await expect(list).toBeVisible();
  await expect(
    page.getByTestId('app-nav-menu').locator('.ant-menu-submenu-open > .ant-menu-submenu-title'),
  ).toHaveText(['排产管理']);
  const original = page.url();
  await closeOpenDialogs(page);
  await accountAction(page, '退出登录');
  await page
    .getByRole('dialog', { name: '确认退出登录' })
    .getByRole('button', { name: '取消' })
    .click();
  await expect(page).toHaveURL(original);
  expect((await page.request.get('/api/v1/auth/me')).status()).toBe(200);
  await logout(page);
  await page.reload();
  await login(page);
  await expect(page).toHaveURL(original);
  const expandBtn = page.getByTestId('production-filter-form').getByRole('button', {
    name: '展开',
    exact: true,
  });
  await expect(expandBtn).toBeVisible();
  await expandBtn.click();
  await expect(page.getByLabel('项目 / 客户 / 接口人', { exact: true })).toHaveValue('验收');
  await logout(page);
  await login(page, 'e2e_group');
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
  await page.goto('/workbench');
  await expect(
    page.getByRole('region', { name: '全国与三化商机核心指标', exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('dashboard-kpi')).toHaveCount(4);
  await expect(page.getByRole('button', { name: '刷新驾驶舱', exact: true })).toBeEnabled();
});

test('关闭失效或被拒绝的详情后退出，同账号恢复可访问列表', async ({ page }) => {
  await page.goto('/projects');
  await login(page);
  await expect(page).toHaveURL(/\/projects$/);
  for (const status of [404, 403]) {
    const path = '/projects/' + randomUUID();
    await page.route('**/api/v1/formal-projects/' + path.split('/').at(-1), (route) =>
      route.fulfill({ status, json: { code: 'REJECTED' } }),
    );
    await page.goto(path);
    const drawer = page.getByTestId('formal-project-detail-drawer');
    await expect(drawer.getByRole('alert')).toBeVisible();
    await closeOpenDialogs(page);
    await expect(page).toHaveURL(/\/projects$/);
    await logout(page);
    await login(page);
    await expect(page).toHaveURL(/\/projects$/);
    await page.unroute('**/api/v1/formal-projects/' + path.split('/').at(-1));
  }
});

// 浮窗关闭后才可操作顶栏；用真实退出产生的同账号快照模拟已保存详情。
test('同账号恢复已保存详情时，403和404均实际校验并返回首页', async ({ page }) => {
  await page.goto('/projects');
  await login(page);
  await expect(page).toHaveURL(/\/projects$/);
  for (const status of [403, 404]) {
    const path = '/projects/' + randomUUID();
    // 从项目列表执行真实退出。
    await page.goto('/projects');
    await expect(page.getByTestId('app-account-menu')).toBeVisible();
    await logout(page);
    await page.evaluate((path) => {
      const saved = JSON.parse(sessionStorage.getItem('ndi.logout-destination')!);
      sessionStorage.setItem('ndi.logout-destination', JSON.stringify({ ...saved, path }));
    }, path);
    let reads = 0;
    await page.route('**/api/v1/formal-projects/' + path.split('/').at(-1), (route) => {
      reads++;
      return route.fulfill({ status, json: { code: 'REJECTED' } });
    });
    await login(page);
    await expect(page).toHaveURL(/\/projects$/);
    expect(reads).toBe(1);
    await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
    await expect(page.getByTestId('formal-project-detail-drawer')).toHaveCount(0);
    await page.unroute('**/api/v1/formal-projects/' + path.split('/').at(-1));
  }
});
