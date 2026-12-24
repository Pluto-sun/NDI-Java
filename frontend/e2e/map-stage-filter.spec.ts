import { selectAntdOption } from './antd-helpers';
import { mountAnalysis } from './support/workbench';
import { pickMonth } from './support/monthPicker';
import { test, expect } from '@playwright/test';
import { chooseActor, ids } from './support/projects';

test('地图阶段组合筛选、终止联动及历史金额不受当前主档影响', async ({ page }, testInfo) => {
  await mountAnalysis(page);
  await chooseActor(page, ids.leader);
  await expect(page.getByRole('heading', { name: '高级经营分析' })).toBeVisible();
  const map = page.getByRole('region', { name: '商机区域分布', exact: true });
  await pickMonth(map.getByLabel('统计月份', { exact: true }), '2020-01');
  const stages = map.getByRole('group', { name: '地图商机阶段', exact: true });
  const rows = map.getByTestId('map-regions').getByRole('listitem');
  const row = rows.filter({ hasText: '2 个商机 · 总金额 300.00 万元' });
  await expect(row).toHaveCount(1);
  await stages.getByRole('checkbox', { name: '方案交流', exact: true }).check();
  await expect(rows.filter({ hasText: '1 个商机 · 总金额 100.00 万元' })).toHaveCount(1);
  await stages.getByRole('checkbox', { name: '招投标', exact: true }).check();
  await expect(row).toHaveCount(1);
  await stages.getByRole('checkbox', { name: '已终止', exact: true }).check();
  await expect(map.getByRole('checkbox', { name: '含已终止商机', exact: true })).toBeChecked();
  await expect(rows.filter({ hasText: '3 个商机 · 总金额 600.00 万元' })).toHaveCount(1);
  await map.getByRole('checkbox', { name: '含已终止商机', exact: true }).uncheck();
  await expect(stages.getByRole('checkbox', { name: '已终止', exact: true })).not.toBeChecked();
  await expect(row).toHaveCount(1);
  await selectAntdOption(
    page,
    map.getByRole('combobox', { name: '着色与排行指标', exact: true }),
    '5G工业专网金额',
  );
  await expect(row.locator('strong')).toHaveText('60.00 万元');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  await map.screenshot({ path: testInfo.outputPath('map-stage-combination.png') });
});
