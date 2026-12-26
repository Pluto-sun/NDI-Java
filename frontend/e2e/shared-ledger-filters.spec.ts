import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { importWorkbook } from './support/importWorkbook';
import {
  activeSelectDropdown,
  getAntdFormItem,
  importSelection,
  selectAntdMultiOptions,
} from './antd-helpers';
import { chooseListOptions } from './support/listFilters';
import { chooseActor, ids } from './support/projects';

test('排产和计收筛选月可选择、清空并恢复', async ({ page }) => {
  for (const [path, label] of [
    ['/scheduling', '排产月份'],
    ['/revenue', '费用账期'],
  ]) {
    await page.goto(path);
    if (path === '/scheduling') await chooseActor(page, ids.admin);
    const form = page.getByTestId(
      path === '/scheduling' ? 'production-filter-form' : 'revenue-filter-form',
    );
    await chooseListOptions(page, label, ['2026-10']);
    await form.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).toHaveURL(/month=2026-10/);
    await page.reload();
    await expect(form.locator('.ant-picker-multiple')).toContainText('2026-10');
    await chooseListOptions(page, label, [], true);
    await form.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).not.toHaveURL(/month=/);
  }
});

test('项目省市控件对齐并保留多选联动', async ({ page }) => {
  await page.goto('/opportunities');
  await chooseActor(page, ids.admin);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const filters = page.getByTestId('projects-filter-form');
  await filters.getByRole('button', { name: '展开', exact: true }).click();

  const citySelect = filters
    .locator('.ant-form-item')
    .filter({ hasText: '归属地市' })
    .locator('.ant-select');
  await expect(citySelect).toHaveClass(/ant-select-disabled/);

  const provinceSelect = filters
    .locator('.ant-form-item')
    .filter({ hasText: '归属省分' })
    .locator('.ant-select');
  await selectAntdMultiOptions(page, provinceSelect, ['广东省']);
  await expect(citySelect).not.toHaveClass(/ant-select-disabled/);

  await selectAntdMultiOptions(page, citySelect, ['广州市', '深圳市']);
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.getAll('cityIds').length === 2);

  await page.reload();
  await filters.getByRole('button', { name: '展开', exact: true }).click();
  await expect(citySelect).toContainText('广州市');

  await selectAntdMultiOptions(page, provinceSelect, ['浙江省']);
  await expect(citySelect).toHaveClass(/ant-select-disabled/);
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.getAll('provinceIds').length === 2 &&
      url.searchParams.getAll('cityIds').length === 0,
  );
  expect(errors).toEqual([]);
});

test('省市单选、多选和导入修正可搜索，清空文字不改变选值，支持IME与键盘', async ({
  page,
}, info) => {
  await page.goto('/opportunities/new');
  await chooseActor(page, '77777777-7777-4777-8777-777777777777');
  const form = page.getByRole('dialog', { name: /^新建商机/ });
  const province = getAntdFormItem(form, '归属省分').locator('.ant-select');
  const search = province.getByRole('combobox');
  await province.click();
  await search.fill('山');
  const popup = await activeSelectDropdown(page, search);
  const options = popup.locator('.ant-select-item-option');
  await expect(options).toHaveCount(2);
  for (const name of ['山东省', '山西省']) {
    await expect(popup.getByTitle(name, { exact: true })).toBeVisible();
  }
  await search.clear();
  await expect(search).toHaveValue('');
  await expect(options).not.toHaveCount(2);
  await search.fill('北京');
  await search.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }),
    ),
  );
  await expect(popup).toBeVisible();
  // 配对释放输入法的 Enter，下一次按下才是独立的确认操作。
  await page.keyboard.up('Enter');
  await search.press('Enter');
  await expect(popup).toHaveCount(0);
  await expect(province).toContainText('北京市');
  const city = getAntdFormItem(form, '归属区县').locator('.ant-select');
  const district = city.getByRole('combobox');
  await city.click();
  await district.fill('大兴');
  const matches = (await activeSelectDropdown(page, district)).locator('.ant-select-item-option');
  await expect(matches).toHaveCount(1);
  await matches.click();
  await expect(city).toContainText('大兴');
  await province.click();
  await search.fill('山');
  await expect(options).toHaveCount(2);
  await search.clear();
  await expect(options).not.toHaveCount(2);
  await search.press('Escape');
  await expect(province).toContainText('北京市');
  await expect(city).toContainText('大兴');
  await province.click();
  await expect(popup).toBeVisible();
  // Ant Select 展开时 Tab 确认高亮项并关闭，收起后 Tab 进入下一字段。
  await search.press('Tab');
  await expect(popup).toHaveCount(0);
  await expect(search).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(district).toBeFocused();
  await expect(province).toContainText('北京市');
  await expect(city).toContainText('大兴');
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await province.click();
    await search.fill('山');
    await expect(options).toHaveCount(2);
    await page.screenshot({ path: info.outputPath('province-search-' + width + '.png') });
    await search.press('Escape');
  }
  await page.goto('/opportunities');
  const filters = page.getByTestId('projects-filter-form');
  await filters.getByRole('button', { name: '展开', exact: true }).click();
  const multi = filters.getByLabel('归属省分', { exact: true });
  await multi.click();
  await multi.fill('山');
  const choices = await activeSelectDropdown(page, multi);
  for (const name of ['山东省', '山西省']) {
    await expect(choices.getByTitle(name, { exact: true })).toBeVisible();
  }
  await multi.press('Escape');
  await page.goto('/scheduling/import');
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '修正搜索.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([
      {
        接口人: '测试',
        排产月份: '2026-12',
        省分: '山',
        地市: '大兴区',
        项目名称: '搜索修正-' + randomUUID(),
        工业专网产品收入排产: 'invalid',
      },
    ]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await page
    .getByRole('button', { name: /查看／修正第/ })
    .first()
    .click();
  const revise = page.getByRole('dialog', { name: /修正第/ });
  await expect(
    revise.getByRole('group', { name: '基础信息', exact: true }).getByTestId('import-group-title'),
  ).toHaveText('基础信息');
  for (const name of ['省分', '地市']) {
    const control = revise.getByRole('combobox', { name, exact: true });
    await expect(control).toHaveAttribute('aria-invalid', 'true');
    await expect(
      revise
        .locator('.ant-form-item')
        .filter({ has: page.getByRole('combobox', { name, exact: true }) })
        .getByRole('alert'),
    ).toContainText('省分或地市未在系统启用，或地市与省分不匹配');
  }
  const rowSearch = revise.getByRole('combobox', { name: '省分', exact: true });
  await rowSearch.click();
  await expect(rowSearch).toHaveValue('山');
  const rowPopup = page.locator('.ant-select-dropdown:visible');
  await expect(rowPopup.getByRole('option')).toHaveCount(2);
  await rowPopup.getByRole('option', { name: '山东省', exact: true }).click();
  await expect(rowPopup).toHaveCount(0);
  await expect(
    importSelection(revise.getByRole('combobox', { name: '地市', exact: true })),
  ).toHaveAttribute('data-import-value', '');
  await expect(
    importSelection(revise.getByRole('combobox', { name: '省分', exact: true })),
  ).toHaveAttribute('data-import-value', '山东省');
  await page.screenshot({ path: info.outputPath('row-correction-search.png') });
});
