import { selectAntdOption, accountAction } from '../antd-helpers';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

test.describe('production', () => {
  test('会话排产维护走CSRF，集团角色可维护', async ({ page, browser }) => {
    await page.goto('/scheduling/new');
    await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: /^新增排产/ });
    await selectAntdOption(page, '省份', '本地演示省', { scope: dialog });
    await selectAntdOption(page, '地市', '本地演示市', { scope: dialog });
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/production/plans'),
    );
    await dialog.getByLabel('接口人', { exact: true }).fill('会话接口人');
    await dialog.getByLabel('项目名称', { exact: true }).fill('会话排产-' + randomUUID());
    await dialog.getByLabel('客户名称', { exact: true }).fill('会话客户');
    await dialog.getByLabel('5G工业专网-政企运营平台预计下单金额', { exact: true }).fill('10');
    await dialog.getByRole('button', { name: '保存排产', exact: true }).click();
    const response = await saved;
    expect(response.ok()).toBeTruthy();
    expect(response.request().headers()['x-xsrf-token']).toBeTruthy();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
    try {
      const reader = await context.newPage();
      await reader.goto('/scheduling');
      await reader.getByLabel('账号', { exact: true }).fill('e2e_group');
      await reader.getByLabel('密码', { exact: true }).fill('e2e-session-password');
      await reader.getByRole('button', { name: '登录', exact: true }).click();
      await expect(reader.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
      await reader.getByRole('link', { name: /^(?:plus )?新增排产$/ }).click();
      await expect(reader.getByRole('button', { name: '保存排产', exact: true })).toBeVisible();
      const response = await context.request.get('/api/v1/production/plans/reference-data');
      expect((await response.json()).data.writable).toBe(true);
    } finally {
      await context.close();
    }
  });
});

test.describe('scheduling-cockpit', () => {
  test('独立驾驶舱受会话保护，登录后恢复直达年份，退出后刷新要求重新登录', async ({ page }) => {
    const path = '/workbench/scheduling?year=2026';
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('scheduling-board')).toHaveCount(0);
    const api = '/api/v1/production/plans/scheduling-overview?from=2026-01&to=2026-12';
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
});
