import { selectAntdOption } from '../antd-helpers';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
test('会话排产维护走CSRF，集团角色可维护', async ({ page, browser }) => {
  await page.goto('/scheduling/new');
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: /^新增排产/ });
  await selectAntdOption(page, '省份', '本地演示省', { scope: dialog });
  await selectAntdOption(page, '地市', '本地演示市', { scope: dialog });
  await page.getByLabel('接口人', { exact: true }).fill('会话接口人');
  await page.getByLabel('项目名称', { exact: true }).fill('会话排产-' + randomUUID());
  await page.getByLabel('客户名称', { exact: true }).fill('会话客户');
  await page.getByLabel('5G工业专网-政企运营平台预计下单金额', { exact: true }).fill('10');
  await page.getByRole('button', { name: '保存排产', exact: true }).click();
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
