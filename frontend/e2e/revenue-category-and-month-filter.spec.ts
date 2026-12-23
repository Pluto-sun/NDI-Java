import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  accountAction,
  closeAllOverlays,
  getAntdTableRows,
  resolveAntdSelect,
  selectAntdMultiOptions,
} from './antd-helpers';
import { chooseListOptions } from './support/listFilters';
import { chooseActor, ids } from './support/projects';
import { requiredRevenueFields } from './support/revenue';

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

test('计收分类和现有筛选组合，明细与汇总一致，详情返回恢复', async ({ page, request }) => {
  const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
  const projectName = '分类测试-' + randomUUID();
  for (const [category, accountMonth, feeMonth] of [
    ['数字化', '2026-10', '2026-09'],
    ['智能化', '2026-10', '2026-09'],
    ['智能化', '2026-09', '2026-10'],
  ]) {
    const source = {
      ...requiredRevenueFields,
      月账期: accountMonth,
      费用账期: feeMonth,
      项目名称: projectName + category + feeMonth,
      合同编号: projectName + category + feeMonth,
      三化分类: category,
      条款金额: '100',
      '产品本月计收不含税额/标品含税收入': '20',
    };
    const response = await request.post(root, {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: { source },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  await page.goto(
    '/revenue?' +
      new URLSearchParams({
        month: '2026-09',
        state: 'UNRECOGNIZED',
        province: ids.province,
        search: projectName,
        page: '1',
      }),
  );
  await chooseActor(page, ids.admin);
  const filters = page.getByTestId('revenue-filter-form');
  await selectAntdMultiOptions(page, '三化分类', ['智能化'], { scope: filters });
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get('category') === '智能化' &&
      url.searchParams.get('month') === '2026-09' &&
      url.searchParams.get('state') === 'UNRECOGNIZED' &&
      url.searchParams.get('province') === ids.province &&
      url.searchParams.get('search') === projectName &&
      !url.searchParams.has('page'),
  );
  await expect(getAntdTableRows(page)).toHaveCount(1);
  const table = page.locator('.ant-table').first();
  await expect(table).toContainText(projectName + '智能化2026-09');
  await expect(table.getByRole('columnheader', { name: '费用账期' })).toBeVisible();
  await expect(table.getByRole('cell', { name: '2026-09', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: '2026-10', exact: true })).toHaveCount(0);
  await expect(page.locator('[aria-label="当前筛选汇总"]')).toContainText('明细数');
  await expect(page.locator('[aria-label="当前筛选汇总"]')).toContainText('1');

  await table.getByRole('button', { name: '详情', exact: true }).first().click();
  await expect(page.getByTestId('revenue-detail-drawer')).toBeVisible();
  await closeAllOverlays(page);
  await expect(resolveAntdSelect(filters, '三化分类')).toContainText('智能化');
  await expect(getAntdTableRows(page)).toHaveCount(1);
});

test('项目省市控件对齐并保留多选联动', async ({ page }) => {
  await page.goto('/projects');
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

test('管理员按已应用条件预检并确认删除计收', async ({ page, request }, info) => {
  const name = '删除测试-' + randomUUID();
  const root = 'http://127.0.0.1:18080/api/v1/revenue';
  const headers = { 'X-NDI-Actor-Id': ids.admin };
  const baseline = await request.get(root + '/national-summary', { headers });
  expect(baseline.ok()).toBeTruthy();
  const { year, total } = (await baseline.json()).data;
  await page.goto('/revenue');
  await chooseActor(page, ids.admin);
  const trigger = page.getByTestId('revenue-delete-filtered');
  const kpis = page.getByRole('region', { name: '当年全国计收指标' });
  await expect(kpis).toBeVisible();
  const initial = await kpis.innerText();
  await expect(trigger).toBeDisabled();
  await trigger.locator('..').hover();
  await expect(page.getByRole('tooltip')).toContainText('请至少应用一个有效筛选条件');
  const response = await request.post(root + '/entries', {
    headers,
    data: {
      source: {
        ...requiredRevenueFields,
        费用账期: year + '01',
        合同编号: name,
        项目名称: name,
        三化分类: '数字化',
      },
      recognition: {
        amount: '12.123456789012345',
        reportedProjectName: name,
        projectStatus: '已上线',
        integratedProvinceId: ids.province,
      },
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const url = '/revenue?search=' + encodeURIComponent(name);
  await page.goto(url);
  await expect(kpis).toBeVisible();
  await expect(kpis).not.toHaveText(initial, { useInnerText: true });
  await expect(page.getByRole('region', { name: '当前筛选汇总' })).toContainText(
    '12.123456789012345',
  );
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: '删除筛选结果' });
  await expect(dialog).toContainText(name);
  await expect(dialog).toContainText('共 1 条');
  await expect(dialog).toContainText('数字化 1 条，智能化 0 条，网络化 0 条');
  await expect(dialog).toContainText('不可恢复');
  const confirm = dialog.getByRole('button', { name: '确认删除' });
  await expect(confirm).toBeDisabled();
  const input = dialog.getByLabel('输入确认删除');
  await input.fill('确认删除 ');
  await expect(confirm).toBeDisabled();
  await input.fill('确认删除');
  await expect(confirm).toBeEnabled();
  await page.screenshot({ path: info.outputPath('delete-preview.png') });
  const refresh = page.waitForResponse(
    (r) => r.url().endsWith('/revenue/national-summary') && r.ok(),
  );
  await confirm.click();
  await expect(page.getByText('已删除 1 条计收记录')).toBeVisible();
  expect((await (await refresh).json()).data.total).toEqual(total);
  await expect(kpis).toHaveText(initial, { useInnerText: true });
  await expect(page.getByRole('region', { name: '当前筛选汇总' })).toContainText('明细数：0');
  await page.screenshot({ path: info.outputPath('delete-result.png') });
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.reporter);
  await page.goto(url);
  await expect(page.getByRole('region', { name: '当前筛选汇总' })).toBeVisible();
  await expect(trigger).toHaveCount(0);
});
