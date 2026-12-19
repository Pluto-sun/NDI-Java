import { accountAction } from '../antd-helpers';
import { test, expect } from '@playwright/test';

test('独立驾驶舱受会话保护，登录后恢复直达年份，退出后刷新要求重新登录', async ({ page }) => {
  const path = '/workbench/scheduling?year=2026';
  await page.goto(path);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByTestId('scheduling-board')).toHaveCount(0);
  const api = '/api/v1/production/cockpit/overview?year=2026';
  expect((await page.request.get(api)).status()).toBe(401);

  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('region', { name: '累计指标' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '模块导航' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('combobox', { name: '统计年份', exact: true })).toBeVisible();

  await expect(page.getByText('2026 年', { exact: true })).toBeVisible();
  const main = await page.context().newPage();
  await main.goto('/projects');
  await accountAction(main, '退出登录');
  await main.getByRole('button', { name: '确认退出', exact: true }).click();
  await expect(main).toHaveURL(/\/login$/);
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
});
