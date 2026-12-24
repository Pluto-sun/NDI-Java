import { importSelection } from './antd-helpers';
import { expectImportRules } from './support/importRules';
import { pickMonth } from './support/monthPicker';
import { expect, test, type Page } from '@playwright/test';
import { chooseActor, get, ids } from './support/projects';
import { importWorkbook } from './support/importWorkbook';
import type { Dashboard } from '../src/features/workbench/dashboardApi';

const route = '/admin/historical-snapshots';
const root = 'http://127.0.0.1:18080/api/v1/admin/historical-snapshots';
const row = (month: string, amount: string) => ({
  快照月份: month,
  月末阶段: '计收',
  月末归属省分: '本地演示省',
  地市: '本地演示市',
  月末项目总金额: '100',
  '5G工业专网月末金额': '0',
  格物工业互联网平台月末金额: amount,
  工业大数据平台月末金额: '0',
  万悟工业智能体平台月末金额: '0',
});
async function preview(page: Page, rows: Record<string, string>[]) {
  await page.goto(route);
  await page.getByRole('link', { name: /Excel 导入/ }).click();
  await expectImportRules(
    page,
    'upload',
    '无需项目编号，每行计一个项目且不去重。支持已结束月份导入；若命中已有真实快照月份，须由系统管理员在预检页确认红色覆盖预警并通过二次强确认。四项产品金额必填，未使用填 0。',
  );
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '历史快照.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(rows, { 快照月份: '快照月份（必填，例：2026-05）' }),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await expect(page.getByText('系统项目编号', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expectImportRules(
    page,
    'preview',
    '按整月全量替换，须修正并选中该月全部记录。若命中真实快照月份须显式勾选覆盖确认项。',
  );
}
async function confirm(page: Page, count: number, screenshotPath?: string) {
  await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '确认整月替换', exact: true });
  await expect(dialog).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
  if (screenshotPath) await page.screenshot({ path: screenshotPath });
  await expect(
    dialog.getByRole('button', { name: '确认替换并导入', exact: true }),
  ).toBeInViewport();
  await dialog.getByRole('button', { name: '确认替换并导入', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
}

test('补录无需项目编号、重复行分别计数、重导整月替换并展示来源', async ({
  page,
  request,
}, testInfo) => {
  const month = '2023-01';
  const trend = () =>
    get<Dashboard>(
      request,
      ids.reporter,
      `/workbench/dashboard?part=TREND&product=GEWU&from=${month}&to=${month}`,
    );
  const denied = await request.get(root + '/imports/task', {
    headers: { 'X-NDI-Actor-Id': ids.reporter },
  });
  expect(denied.status()).toBe(403);
  await page.goto(route);
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('link', { name: /Excel 导入/ })).toBeVisible();
  await preview(page, [row(month, '35'), row(month, '35'), row(month, '0')]);
  await confirm(page, 3, testInfo.outputPath('whole-month-confirmation-desktop.png'));
  const first = (await trend()).trend[0];
  expect(first.source).toBe('IMPORTED');
  expect(first.productStages).toEqual([{ stageCode: 'COLLECTION', count: 2, amount: 70 }]);
  await preview(page, [{ ...row(month, '9'), 月末阶段: '待计收' }]);
  await confirm(page, 1);
  expect((await trend()).trend[0].productStages).toEqual([
    { stageCode: 'COLLECTION', count: 1, amount: 9 },
  ]);
  await page.goto(route);
  const active = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: month, exact: true }) });
  await expect(active).toContainText('补录导入（非系统计算）');
  await expect(active.getByRole('cell', { name: '100', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '确认整月完整', exact: true })).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('imported-months-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.getByRole('link', { name: /Excel 导入/ })).toBeVisible();
  await expect(active).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('imported-months-narrow-pc.png'),
    fullPage: true,
  });
  await page.goto('/workbench');
  await page.getByRole('button', { name: /\d{4}-\d{2} 至 \d{4}-\d{2}/ }).click();
  await pickMonth(page.getByLabel('所属月份起始', { exact: true }), month);
  await pickMonth(page.getByLabel('所属月份结束', { exact: true }), month);
  const trendLoaded = page.waitForResponse(
    (response) =>
      response.url().includes('/workbench/dashboard') &&
      response.url().includes('part=TREND') &&
      response.url().includes(`from=${month}`) &&
      response.url().includes(`to=${month}`),
  );
  await page.getByRole('button', { name: '应用月份范围', exact: true }).click();
  const trendResp = await trendLoaded;
  expect(trendResp.ok()).toBeTruthy();
  const trendPayload = (await trendResp.json()).data as Dashboard;
  expect(trendPayload.trend[0]?.source).toBe('IMPORTED');
  await expect(
    page.getByRole('button', { name: `${month} 至 ${month}`, exact: true }),
  ).toBeVisible();
  await page
    .getByTestId('dashboard-trend')
    .screenshot({ path: testInfo.outputPath('imported-trend-narrow-pc.png') });
});

test('同月失败或漏选不能覆盖，修正与暂存恢复沿用最新预检', async ({ page, request }, testInfo) => {
  const month = '2023-02';
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto(route);
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('link', { name: /Excel 导入/ })).toBeVisible();
  await preview(page, [row(month, '30'), row(month, 'bad')]);
  await expect(
    page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText(`${month} 须修正全部失败行并选中该月全部记录，不能部分覆盖。`, { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出预检失败原始数据', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/预检失败原始数据\.xlsx$/);
  await page.getByRole('button', { name: '查看／修正第 4 行', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '修正第 4 行', exact: true });
  await expect(
    editor
      .getByRole('group', { name: '月末金额（万元）', exact: true })
      .getByTestId('import-group-title'),
  ).toHaveText('月末金额（万元）');
  await expect(
    importSelection(editor.getByRole('combobox', { name: '月末归属省分', exact: true })),
  ).toHaveAttribute('data-import-value', '本地演示省');
  await expect(
    importSelection(editor.getByRole('combobox', { name: '地市', exact: true })),
  ).toHaveAttribute('data-import-value', '本地演示市');
  await editor.getByLabel('格物工业互联网平台月末金额', { exact: true }).fill('10');
  await expect(
    editor.getByRole('textbox', { name: '格物工业互联网平台月末金额', exact: true }),
  ).toHaveValue('10');
  await page.getByRole('button', { name: '保存并重新校验', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true }),
  ).toBeEnabled();
  await page.reload();
  await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
  await page.getByRole('button', { name: '选择全部通过行', exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath('whole-month-preview.png'), fullPage: true });
  await confirm(page, 2, testInfo.outputPath('whole-month-confirmation-narrow-pc.png'));
  const result = await get<Dashboard>(
    request,
    ids.reporter,
    `/workbench/dashboard?part=TREND&product=GEWU&from=${month}&to=${month}`,
  );
  expect(result.trend[0].productStages).toEqual([
    { stageCode: 'COLLECTION', count: 2, amount: 40 },
  ]);
});
