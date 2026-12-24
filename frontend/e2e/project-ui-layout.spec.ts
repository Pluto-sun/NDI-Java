import { inspectChart } from './support/workbench';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { chooseActor, createProject, ids } from './support/projects';
import { readFileSync } from 'node:fs';
const nationalBoundary = JSON.parse(
  readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
);

// 简化后的公开行政边界仅用于标签布局验收，不提供业务统计。
test('全国地图标签防重叠、完整边界与三地静默，99.4%占比及区域下钻', async ({ page }, testInfo) => {
  await page.route('**/workbench/map/boundaries/100000', (route) =>
    route.fulfill({ json: nationalBoundary }),
  );
  await page.route('**/workbench/dashboard?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.data.current.totalAmount = 1000;
    body.data.provinces = [
      {
        id: 'guangdong',
        adcode: '440000',
        name: '广东省',
        cities: [],
        summary: { ...body.data.current, totalAmount: 994 },
      },
      {
        id: 'zhejiang',
        adcode: '330000',
        name: '浙江省',
        cities: [],
        summary: { ...body.data.current, totalAmount: 6 },
      },
    ];
    for (const { properties } of nationalBoundary.features) {
      const code = String(properties.adcode);
      if (
        !/^\d{6}$/.test(code) ||
        ['710000', '810000', '820000', '440000', '330000'].includes(code)
      )
        continue;
      body.data.provinces.push({
        id: code,
        adcode: code,
        name: properties.name,
        cities: [],
        summary: { ...body.data.current, totalAmount: 0 },
      });
    }
    await route.fulfill({ json: body });
  });
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  const map = page.getByTestId('dashboard-map');
  const canvas = map.getByRole('group', { name: '省分商机分布地图' });
  const regionKeys = map.getByRole('group', { name: '地图区域' });
  await expect(regionKeys.getByRole('button')).toHaveCount(31);
  const bars = page.getByRole('img', { name: '省分分布柱状图' });
  const options = await inspectChart(bars);
  expect(options.data).toHaveLength(31);
  expect(options.zoomTypes).toEqual(['inside', 'slider']);
  const state = await inspectChart(canvas);
  expect(state.geo).toEqual(nationalBoundary);
  for (const feature of nationalBoundary.features) {
    const { name, adcode } = feature.properties;
    const silent = ['710000', '810000', '820000', '100000_JD'].includes(String(adcode));
    if (!silent) {
      await expect(regionKeys.getByRole('button', { name, exact: true })).toBeVisible();
      continue;
    }
    expect(state.data).toContainEqual(
      expect.objectContaining({
        name,
        emphasis: expect.objectContaining({ disabled: true }),
        tooltip: expect.objectContaining({ show: false }),
        select: expect.objectContaining({ disabled: true }),
      }),
    );
    const target = regionKeys.getByText(name || '南海诸岛', { exact: true });
    const before = await map.getByTestId('dashboard-map-readout').textContent();
    await target.hover();
    await target.click();
    await expect(map.getByTestId('dashboard-map-readout')).toHaveText(before ?? '');
    await expect(page.getByRole('button', { name: '返回全国' })).toHaveCount(0);
  }
  const labels = await canvas
    .locator('text:visible')
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
  expect(labels.length).toBe(34);
  for (const [i, a] of labels.entries())
    for (const b of labels.slice(i + 1))
      expect(
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
      ).toBeTruthy();
  const row = page.getByTestId('dashboard-ranking').getByRole('row').filter({ hasText: '广东省' });
  await expect(row).toContainText('99.4%');
  await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '99.4');
  await map.getByRole('button', { name: '放大地图' }).click();
  await regionKeys.getByRole('button', { name: '广东省' }).hover();
  await expect(map.getByTestId('dashboard-map-readout')).toContainText('994.00 万元');
  await map.screenshot({ path: testInfo.outputPath('dashboard-regions.png') });
  await regionKeys.getByRole('button', { name: '广东省' }).click();
  await expect(page.getByRole('heading', { name: '地市分布' })).toBeVisible();
  await page.getByRole('button', { name: '返回全国' }).click();
  await expect(row).toBeVisible();
});

test('商机清单省略长文本、固定详情入口并保留详情标题', async ({ page, request }, testInfo) => {
  const name = `完整显示-${randomUUID()}-超长项目名称用于验证横向滚动与省略号超长项目名称用于验证横向滚动与省略号超长项目名称用于验证横向滚动与省略号`;
  await createProject(request, name);
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  await page.getByRole('textbox', { name: '商机名称', exact: true }).fill(name);
  const queried = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/v1/opportunities' && url.searchParams.get('projectName') === name;
  });
  await page.getByRole('button', { name: '查询', exact: true }).click();
  expect((await queried).ok()).toBeTruthy();
  const table = page.getByRole('table', { name: '商机清单', exact: true });
  const row = table.locator('tbody tr').filter({ hasText: name });
  const action = row.getByRole('button', { name: '详情', exact: true });
  await expect(action).toBeVisible();
  await expect(row.getByRole('link', { name, exact: true })).toHaveCount(0);
  await expect(table.getByRole('columnheader', { name: '商机名称', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: '行业', exact: true })).toBeVisible();
  const projectName = row.getByText(name, { exact: true });
  await projectName.focus();
  await expect(page.locator('.cell-tooltip')).toHaveText(name);
  await projectName.press('Escape');
  const scroll = table.locator('..');
  const originalX = (await action.boundingBox())!.x;
  await scroll.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  expect((await action.boundingBox())!.x).toBeCloseTo(originalX, 0);
  await scroll.screenshot({ path: testInfo.outputPath('project-table.png') });
  await action.click();
  const title = page.getByRole('heading', { name, exact: true });
  await expect(title).toBeVisible();
  await expect(page.locator('#project-detail-title')).toContainText('方案交流');
  await page.getByRole('heading', { name: '商机主档', exact: true }).scrollIntoViewIfNeeded();
  await expect(title).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('project-header.png') });
  const overview = page.locator('.project-detail-overview');
  await expect(overview.getByRole('heading', { name: '商机主档', exact: true })).toBeVisible();
  const summary = page.getByRole('region', { name: '三化分类金额', exact: true });
  expect((await summary.boundingBox())!.height).toBeLessThan(200);
  expect((await overview.boundingBox())!.width).toBeGreaterThan(
    testInfo.project.name === 'desktop' ? 900 : 280,
  );
  await overview.screenshot({ path: testInfo.outputPath('project-overview.png') });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
});

test('近期变动固定单行并可聚焦查看完整项目名称', async ({ page, request }, testInfo) => {
  const name = `动态表验收-${randomUUID()}-${'较长项目名称'.repeat(14)}`;
  const project = await createProject(request, name);
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  const table = page.getByRole('table', { name: '近期商机变动', exact: true });
  const link = table.getByRole('link', { name, exact: true });
  await expect(link).toBeVisible();
  const dimensions = await table
    .getByRole('row')
    .filter({ has: page.getByRole('link') })
    .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect(new Set(dimensions).size).toBe(1);
  await link.focus();
  await expect(page.getByRole('tooltip')).toHaveText(name);
  await link.press('Escape');
  await table.locator('..').screenshot({ path: testInfo.outputPath('dashboard-activity.png') });
  await link.click();
  await expect(page).toHaveURL(new RegExp('/opportunities/' + project.id + '$'));
});
