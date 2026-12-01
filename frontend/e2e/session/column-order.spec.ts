import { test, expect } from '@playwright/test';
async function login(page: import('@playwright/test').Page) {
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
}
test('真实会话退出重登重置临时顺序，排序 URL 和个人列宽保留', async ({ page, context }) => {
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
      defaultOrder: order,
      sortableFields: ['recognized-amount'],
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const path = '/revenue?sortField=recognized-amount&sortDirection=ASC';
  await page.goto(path);
  const table = page.getByRole('table', { name: '计收明细清单' });
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    order[0],
  );
  const first = config.fields.find((field: { id: string }) => field.id === order[0]);
  const handle = table.getByRole('button', { name: '调整' + first.label + '列宽', exact: true });
  await handle.focus();
  await handle.press('ArrowRight');
  const width = await table
    .locator('th[data-column-id]')
    .first()
    .evaluate((element) => element.getBoundingClientRect().width);
  await page.getByRole('button', { name: '列设置', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '列设置', exact: true });
  const second = config.fields.find((field: { id: string }) => field.id === order[1]);
  await dialog.getByRole('button', { name: second.label + '上移', exact: true }).click();
  await dialog.getByRole('button', { name: '应用', exact: true }).click();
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
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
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
  expect(
    await table
      .locator('th[data-column-id]')
      .first()
      .evaluate((element) => element.getBoundingClientRect().width),
  ).toBe(width);
  await other.close();
});
