import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';

// Local browser storage and view names are isolated; these cases never mutate business rows.
for (const [route, key, fixed] of [
  ['/opportunities', 'projectName', ''],
  ['/revenue/organizations', 'keyword', ''],
  ['/approvals', 'view', 'processed'],
  ['/notifications', 'readStatus', 'READ'],
  ['/admin/accounts', 'appliedSearch', ''],
  ['/admin/inactivity', 'projectName', ''],
  ['/admin/reviewer-provinces', 'query', ''],
  ['/admin/reminder-recipients', 'query', ''],
  ['/admin/historical-snapshots', 'month', '2026-12'],
] as const) {
  test(`${route} saved view, URL history, filters and refresh`, async ({ page }, info) => {
    const name = `management-${info.project.name}-${randomUUID().slice(0, 8)}`;
    const value = fixed || name;
    await page.goto(route);
    await chooseActor(page, ids.admin);
    await page.goto(`${route}?${key}=${encodeURIComponent(value)}&unknown=ignored`);
    const ledger = page.locator('section.ndi-antd-scope').first();
    if (route === '/opportunities') {
      await expect(page.getByText('当前筛选无匹配', { exact: true })).toBeVisible();
    }
    const tools = page
      .getByRole('group', { name: '列表视图工具', exact: true })
      .filter({ visible: true });
    await expect(tools).toHaveCount(1);
    const warning = tools.getByText('已忽略未知或非法的筛选参数。', { exact: true });
    await expect(warning).toHaveCount(1);
    await expect(warning).toBeVisible();
    await expect(ledger.locator('.ant-card .ant-card')).toHaveCount(0);
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '保存视图', exact: true })
      .click();
    await page.getByRole('textbox', { name: '视图名称' }).fill(name);
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await page.reload();
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '刷新列表', exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.searchParams.get(key) === value);
    await expect(tools.locator('.ant-tag')).toHaveCount(0);
    await expect(tools.getByRole('button', { name: '清空筛选' })).toHaveCount(0);
    if (route === '/opportunities' || route === '/revenue/organizations')
      await page.getByRole('form').getByRole('button', { name: /^重置/ }).click();
    else await page.goto(route);
    await expect(page).toHaveURL((url) => !url.searchParams.has(key));
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('combobox', { name: '保存的视图', exact: true })
      .click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get(key) === value && !url.searchParams.has('page'),
    );
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '删除视图', exact: true })
      .click();
    await page.goBack();
    await expect(page).toHaveURL((url) => !url.searchParams.has(key));
    await page.goForward();
    await expect(page).toHaveURL((url) => url.searchParams.get(key) === value);
  });
}
for (const route of ['/admin/backups', '/admin/list-columns']) {
  test(`${route} refresh keeps the current route`, async ({ page }) => {
    await page.goto(route);
    await chooseActor(page, ids.admin);
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '刷新列表', exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.pathname === route);
  });
}

test('后台权限恢复取消保留当前角色', async ({ page }) => {
  await page.goto('/admin/permissions');
  await chooseActor(page, ids.admin);
  const role = page.getByRole('option').filter({ hasText: 'CITY_REPORTER' });
  await role.click();
  await page.getByRole('button', { name: '恢复默认', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '确认恢复默认权限' });
  await expect(dialog.getByRole('button', { name: '确认恢复默认', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(role).toHaveAttribute('aria-selected', 'true');
});
