import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';

// Each browser owns its view name and browser storage; no shared business rows are changed.
for (const [kind, key] of [
  ['gewu', 'search'],
  ['gewu-devices', 'project'],
  ['agent-reviews', 'search'],
  ['wangwu', 'reviewer'],
  ['agents-live', 'reviewer'],
  ['agents-development', 'reviewer'],
] as const) {
  test(`${kind} URL, saved views, filter values and local refresh`, async ({ page }, info) => {
    const value = `ledger-${info.project.name}-${randomUUID().slice(0, 8)}`;
    const route = '/capability/' + kind;
    await page.goto(route);
    await chooseActor(page, ids.admin);
    await page.goto(`${route}?${key}=${value}&unknown=ignored`);
    const list = page.getByTestId('capability-list');
    async function verifyValue() {
      const expand = list.getByRole('button', { name: '展开', exact: true });
      if (await expand.isVisible()) await expand.click();
      await expect(list.getByRole('form').locator('input[value="' + value + '"]')).toHaveCount(1);
    }
    await expect(list.getByText('已忽略未知或非法的筛选参数。')).toBeVisible();
    await verifyValue();
    await expect(list.locator('.ant-card .ant-card')).toHaveCount(0);
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '保存视图', exact: true })
      .click();
    await page.getByRole('textbox', { name: '视图名称' }).fill(value);
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await page.reload();
    await expect(list.getByRole('form')).toBeVisible();
    await verifyValue();
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '刷新列表', exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.searchParams.get(key) === value);
    await list.getByRole('form').getByRole('button', { name: '重置', exact: true }).click();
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
  });
}
