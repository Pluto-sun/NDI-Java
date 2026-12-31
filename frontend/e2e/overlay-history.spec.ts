import { expect, test } from '@playwright/test';
import { getAntdFormItem } from './antd-helpers';
import { chooseActor, ids } from './support/projects';

test('新增项目保留查询串，后退可继续编辑，改回原值后直接退出', async ({ page }) => {
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  await page.goto('/opportunities?coCreationBenchmark=false&page=1');
  const open = page.getByTestId('opportunities-create-link');
  await expect(open).toBeVisible();
  const list = page.url();
  expect(new URL(list).searchParams.get('coCreationBenchmark')).toBe('false');
  expect(new URL(list).searchParams.get('page')).toBe('1');
  await open.click();
  const dialog = page.getByRole('dialog', { name: /^新建商机/ });
  const name = getAntdFormItem(dialog, '商机名称').getByRole('textbox');
  await expect(name).toHaveValue('');
  await expect(page).toHaveURL(
    (url) => url.pathname === '/opportunities/new' && url.search === new URL(list).search,
  );
  await page.mouse.click(6, 6);
  await expect(page).toHaveURL(list);
  await open.click();
  await name.fill('保留输入');
  await page.mouse.click(6, 6);
  await expect(name).toHaveValue('保留输入');
  await expect(page.getByRole('button', { name: '放弃修改' })).toHaveCount(0);
  await page.goBack();
  await page.getByRole('button', { name: '继续编辑', exact: true }).click();
  await expect(name).toHaveValue('保留输入');
  await name.fill('');
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(list);
  await open.click();
  // Firefox 中文 fill 会触发输入法保护，这里验证普通键入后的首次 Esc。
  await name.pressSequentially('discard');
  await name.press('Escape');
  await page.getByRole('button', { name: '放弃修改', exact: true }).click();
  await expect(page).toHaveURL(list);
});
