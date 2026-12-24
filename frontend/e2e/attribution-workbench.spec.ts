import { selectAntdOption } from './antd-helpers';
import { pickMonth } from './support/monthPicker';
import { test, expect } from '@playwright/test';
import { chooseActor, ids, createProject, get } from './support/projects';
import { randomUUID } from 'node:crypto';
import { formatWan } from '../src/shared/cockpit/moneyFormat';

test('当前经营总览按所属月份和阶段统计，空结果和网络失败可刷新恢复', async ({
  page,
  request,
}, info) => {
  await createProject(request, '归属统计-' + randomUUID());
  await page.goto('/workbench');
  await chooseActor(page, ids.leader);
  await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
  const panel = page.getByRole('region', { name: '经营总览', exact: true });
  const month = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  await pickMonth(panel.getByLabel('所属月份起始', { exact: true }), month);
  await pickMonth(panel.getByLabel('所属月份结束', { exact: true }), month);
  await panel.getByRole('button', { name: '应用月份', exact: true }).click();
  await page
    .getByRole('tablist', { name: '商机阶段切换', exact: true })
    .getByRole('tab', { name: '方案交流', exact: true })
    .click();
  const data = await get<{ current: { projectCount: number; totalAmount: number } }>(
    request,
    ids.leader,
    `/workbench/dashboard?from=${month}&to=${month}&stage=SOLUTION_EXCHANGE&part=OVERVIEW`,
  );
  expect(data.current.projectCount).toBeGreaterThan(0);
  const readings = panel.getByTestId('dashboard-kpi').first().getByTestId('reading');
  await expect(readings.nth(0)).toHaveText(
    data.current.projectCount.toLocaleString('zh-CN') + '个',
  );
  await expect(readings.nth(1)).toHaveText(formatWan(data.current.totalAmount) + '万元');
  await selectAntdOption(
    page,
    page.getByTestId('dashboard-trend').getByRole('combobox', { name: '产品类别' }),
    '5G工业专网',
  );
  await expect(
    page.getByTestId('dashboard-trend').getByTestId('stage-trend-legend').getByRole('button'),
  ).toHaveCount(1);
  await expect(
    page
      .getByTestId('dashboard-trend')
      .getByTestId('stage-trend-legend')
      .getByRole('button', { name: '方案交流', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await pickMonth(panel.getByLabel('所属月份起始', { exact: true }), '1999-01');
  await pickMonth(panel.getByLabel('所属月份结束', { exact: true }), '1999-02');
  await panel.getByRole('button', { name: '应用月份', exact: true }).click();
  await expect(readings.first()).toHaveText('0个');
  await page.route('**/workbench/dashboard?*', (route) =>
    new URL(route.request().url()).searchParams.get('part') === 'OVERVIEW'
      ? route.fulfill({ status: 503, body: '{}' })
      : route.continue(),
  );
  await panel.getByRole('button', { name: '刷新驾驶舱', exact: true }).click();
  await expect(panel.getByRole('alert')).toContainText('当前保留上次成功数据');
  await expect(readings.first()).toHaveText('0个');
  await page.unroute('**/workbench/dashboard?*');
  await panel.getByRole('button', { name: '刷新驾驶舱', exact: true }).click();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(readings.first()).toHaveText('0个');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await panel.screenshot({ path: info.outputPath('attribution-workbench.png') });
});
