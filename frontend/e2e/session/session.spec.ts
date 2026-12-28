import { accountLifecycle } from './account';
import { saveAndResetPermissions, revokeOnline, retryPermissionDraft } from './permissions';
import { backupDownload } from './backups';
import { fileEntries } from './fileEntries';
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
  await expect(
    page.getByRole('heading', { name: '项目列表', exact: true, level: 1 }),
  ).toBeVisible();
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
  await expect(
    page.getByRole('heading', { name: '项目列表', exact: true, level: 1 }),
  ).toBeVisible();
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
    await expect(
      page.getByRole('heading', { name: '项目列表', exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId('formal-project-detail-drawer')).toHaveCount(0);
    await page.unroute('**/api/v1/formal-projects/' + path.split('/').at(-1));
  }
});

test('正式登录、资料保存、重新加载、退出及修改密码撤销其他设备会话', accountLifecycle);
test('管理员保存角色权限、刷新核对及恢复升级默认', saveAndResetPermissions);
test('在线排产表单撤权返回403，重新登录使用新权限', revokeOnline);
test('快捷勾选四项仅修改草稿，刷新丢弃，保存失败保留并可重试持久化', retryPermissionDraft);
test('管理员创建完整备份、核对摘要并下载；非管理员拒绝访问且失败校验不下载', backupDownload);
test('两套登录入口分别同源上传下载，导入任务跨入口恢复且无未登记签名入口', fileEntries);

test('正式项目筛选删除管理员空筛选与零命中，集团账号无权调用', async ({ page }) => {
  const prefix = 'formal-projects-delete-filtered';
  const keyword = randomUUID();
  await page.goto('/projects');
  await login(page);
  const action = page.getByTestId(prefix + '-action');
  await expect(action).toBeDisabled();
  await action.locator('..').hover();
  await expect(page.getByRole('tooltip')).toContainText('请至少应用一个有效筛选条件');
  await page.getByTestId('filter-field-keyword').fill(keyword);
  await expect(action).toBeDisabled();
  await page.getByTestId('filter-query-btn').click();
  await expect(page).toHaveURL(new RegExp(keyword));
  await action.click();
  const dialog = page.getByTestId(prefix + '-modal');
  await expect(dialog).toContainText('当前筛选条件未命中可删除的正式项目');
  await expect(dialog.getByRole('button', { name: '确认删除' })).toHaveCount(0);
  await dialog.getByTestId(prefix + '-close').click();
  await expect(dialog).toBeHidden();
  await logout(page);
  await login(page, 'e2e_group');
  await expect(page.getByTestId('formal-projects-page')).toBeVisible();
  await expect(action).toHaveCount(0);
  const csrf = await page.request.get('/api/v1/auth/csrf');
  const headers = { 'X-XSRF-TOKEN': (await csrf.json()).data.token };
  for (const path of ['delete-preview', 'delete-filtered']) {
    const denied = await page.request.post(
      '/api/v1/formal-projects/' + path + '?keyword=' + keyword,
      {
        headers,
        data: { token: randomUUID(), confirmation: '确认删除' },
      },
    );
    expect(denied.status()).toBe(403);
    expect((await denied.json()).code).toBe('FORMAL_DENIED');
  }
});
