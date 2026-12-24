import { accountAction } from '../antd-helpers';
import { test, expect } from '@playwright/test';
import { openColumnSettingsPopover } from '../antd-helpers';

async function login(page: import('@playwright/test').Page) {
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

test('真实会话退出重登重置临时顺序，排序 URL 保留', async ({ page, context }) => {
  await page.goto('/revenue');
  await login(page);
  await expect(page.getByRole('heading', { name: '计收列表', exact: true })).toBeVisible();
  const request = context.request;
  const csrf = (await (await request.get('/api/v1/auth/csrf')).json()).data.token;
  const catalog = (await (await request.get('/api/v1/admin/list-columns')).json()).data;
  const config = catalog.lists.find((item: { id: string }) => item.id === 'REVENUE');
  const order = [...config.defaultOrder].reverse();
  const saved = await request.put('/api/v1/admin/list-columns/REVENUE', {
    headers: { 'X-XSRF-TOKEN': csrf },
    data: {
      ...config,
      fixedFields: [],
      hiddenFields: [],
      defaultOrder: order,
      sortableFields: ['recognized-amount'],
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  try {
    const path = '/revenue?sortField=recognized-amount&sortDirection=ASC';
    await page.goto(path);
    const table = page.locator('.ant-table').first();
    await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
      'data-column-id',
      order[0],
    );

    const popover = await openColumnSettingsPopover(page);
    const second = config.fields.find((field: { id: string }) => field.id === order[1]);
    await popover.getByRole('button', { name: second.label + '上移', exact: true }).click();
    await popover.getByRole('button', { name: '应用', exact: true }).click();
    await page.reload();
    await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
      'data-column-id',
      order[1],
    );
    const other = await context.newPage();
    await other.goto(path);
    await expect(other.locator('th[data-column-id]').first()).toHaveAttribute(
      'data-column-id',
      order[1],
    );

    await accountAction(page, '退出登录');
    await page
      .getByRole('dialog', { name: '确认退出登录' })
      .getByRole('button', { name: '确认退出', exact: true })
      .click();
    await expect(page).toHaveURL(/\/login$/);
    await login(page);
    await expect(page).toHaveURL(path);
    await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
      'data-column-id',
      order[0],
    );
    await other.close();
  } finally {
    const resetCsrf = (await (await request.get('/api/v1/auth/csrf')).json()).data.token;
    await request.post('/api/v1/admin/list-columns/REVENUE/reset-default', {
      headers: { 'X-XSRF-TOKEN': resetCsrf },
      data: {},
    });
  }
});
