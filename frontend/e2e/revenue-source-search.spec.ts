import { accountAction, importSelection, selectAntdOption } from './antd-helpers';
import { closeOpenDialogs } from './support/modals';
import { test, expect, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';
import { importWorkbook } from './support/importWorkbook';
const api = 'http://127.0.0.1:18080/api/v1';
const group = '77777777-7777-4777-8777-777777777777';
async function post(request: APIRequestContext, path: string, data: unknown) {
  const r = await request.post(api + path, { headers: { 'X-NDI-Actor-Id': ids.admin }, data });
  expect(r.ok(), await r.text()).toBeTruthy();
  return (await r.json()).data;
}
test('省市单选、多选和导入修正可搜索，清空文字不改变选值，支持IME与键盘', async ({
  page,
}, info) => {
  await page.goto('/projects/new');
  await chooseActor(page, group);
  const province = page.getByRole('combobox', { name: '归属省分', exact: true });
  await province.click();
  const popup = page.getByRole('dialog', { name: '选择选项', exact: true });
  const search = popup.getByRole('textbox', { name: '搜索选项' });
  await search.fill('山');
  await expect(popup.getByRole('option')).toHaveCount(2);
  await expect(popup.getByRole('option', { name: '山东省', exact: true })).toBeVisible();
  await expect(popup.getByRole('option', { name: '山西省', exact: true })).toBeVisible();
  const previous = await province.inputValue();
  await popup.getByRole('button', { name: '清空搜索文字' }).click();
  await expect(province).toHaveValue(previous);
  await expect(popup.getByRole('option')).not.toHaveCount(2);
  await search.fill('北京');
  await search.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }),
    ),
  );
  await expect(popup).toBeVisible();
  await search.press('Enter');
  await expect(popup).toHaveCount(0);
  await expect(province.locator('option:checked')).toHaveText('北京市');
  const city = page.getByRole('combobox', { name: '归属区县', exact: true });
  await city.click();
  await popup.getByRole('textbox', { name: '搜索选项' }).fill('大兴');
  await expect(popup.getByRole('option')).toHaveCount(1);
  await popup.getByRole('option').click();
  await expect(city.locator('option:checked')).toContainText('大兴');
  await province.click();
  await search.press('Tab');
  await expect(city).toBeFocused();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await province.click();
    await search.fill('山');
    await page.screenshot({ path: info.outputPath('province-search-' + width + '.png') });
    await search.press('Escape');
  }
  await page.goto('/projects');
  await page.getByRole('button', { name: '归属省分', exact: true }).click();
  const multi = page.getByRole('combobox', { name: '搜索归属省分', exact: true });
  await multi.fill('山');
  await expect(page.getByRole('checkbox', { name: '山东省', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: '山西省', exact: true })).toBeVisible();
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
test('已认定来源修改由省市提交集团审核，原金额保留，未认定可直接改', async ({
  page,
  request,
}, info) => {
  const name = '旧来源-' + randomUUID();
  const source = {
    费用账期: '2026-12',
    省份名称: '本地演示省',
    '地市/组织名称': '本地演示市',
    项目名称: name,
    合同编号: randomUUID(),
    产品名称: '验收产品',
    三化分类: '数字化',
  };
  const e = await post(request, '/revenue/entries', {
    source,
    recognition: {
      amount: '10',
      reportedProjectName: '原通报名',
      projectStatus: '实施中',
      integratedProvinceId: ids.province,
    },
  });
  await page.goto('/revenue/' + e.id);
  await chooseActor(page, ids.reporter);
  await page.getByRole('button', { name: '修改来源信息', exact: true }).click();
  const detail = page
    .getByRole('dialog')
    .filter({ has: page.getByTestId('revenue-detail-drawer') });
  const form = detail.getByRole('form', { name: '修改来源信息', exact: true });
  await expect(form).toContainText('审核通过前保留原来源信息');
  await selectAntdOption(page, '审核人', '验收集团用户', { scope: form });
  await detail.getByRole('button', { name: '提交来源修改申请', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByText('来源信息未发生变化', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '修改来源信息', exact: true }).click();
  await form.getByLabel('项目名称', { exact: true }).fill('来源修改待审');
  await selectAntdOption(page, '审核人', '验收集团用户', { scope: form });
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    const submit = detail.getByRole('button', { name: '提交来源修改申请', exact: true });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport();
    await submit.click({ trial: true });
    const bounds = await form.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await detail.locator('.ant-drawer-body').evaluate((element) => {
      element.scrollTop = 0;
    });
    await page.screenshot({ path: info.outputPath('source-editor-' + width + '.png') });
  }
  await detail.getByRole('button', { name: '提交来源修改申请', exact: true }).click();
  await expect(form).toHaveCount(0);
  const current = detail.getByRole('region', { name: '来源信息', exact: true });
  await expect(current).toContainText(name);
  await detail.getByRole('tab', { name: /^审核申请/ }).click();
  await expect(page.getByRole('table', { name: '来源字段修改对照' })).toContainText('来源修改待审');
  await closeOpenDialogs(page);
  await accountAction(page, '切换测试账号');
  await chooseActor(page, group);
  await page.goto('/revenue/' + e.id);
  await detail.getByRole('tab', { name: /^审核申请/ }).click();
  await page.getByRole('button', { name: '通过', exact: true }).click();
  const decision = page.getByRole('dialog', { name: '通过计收来源修改申请', exact: true });
  await decision.getByRole('button', { name: '确认', exact: true }).click();
  await expect(decision).toHaveCount(0);
  await detail.getByRole('tab', { name: '来源与认定' }).click();
  await expect(current).toContainText('来源修改待审');
  const response = await request.get(api + '/revenue/entries/' + e.id, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
  });
  const data = (await response.json()).data;
  expect(data.recognition.reportedProjectName).toBe('原通报名');
  expect(Number(data.recognition.amount)).toBe(10);
  await page.screenshot({ path: info.outputPath('source-approved.png'), fullPage: true });
  const unrecognized = await post(request, '/revenue/entries', {
    source: { ...source, 合同编号: randomUUID(), 项目名称: '未认定原值' },
  });
  await closeOpenDialogs(page);
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.reporter);
  await page.goto('/revenue/' + unrecognized.id);
  await page.getByRole('button', { name: '修改来源信息', exact: true }).click();
  await form.getByLabel('项目名称', { exact: true }).fill('未认定直接生效');
  await detail.getByRole('button', { name: '保存来源信息', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(detail.getByText('未认定直接生效', { exact: true })).toBeVisible();
  await closeOpenDialogs(page);
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/revenue');
  await expect(page.getByRole('button', { name: '批量删除', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: /删除筛选结果|删除所有筛选后条目/ })).toHaveCount(
    0,
  );
  await page.getByRole('checkbox', { name: '选择记录 1', exact: true }).check();
  await expect(page.getByRole('button', { name: '批量删除（1）' })).toBeEnabled();
  await page.goto('/workbench/revenue');
  await expect(
    page.getByRole('heading', { name: '工业三化计收驾驶舱', exact: true }),
  ).toBeVisible();
});
