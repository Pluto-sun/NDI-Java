import { chooseListOptions } from './support/listFilters';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { chooseActor, createProject, get, ids, post } from './support/projects';

test('驾驶舱五阶段、真实统计、产品筛选与项目清单即时筛选', async ({ page, request }, testInfo) => {
  await page.route('**/workbench/map/boundaries/100000', (route) =>
    route.fulfill({
      json: JSON.parse(
        readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
      ),
    }),
  );
  const name = `驾驶舱-${randomUUID()}`;
  await createProject(request, name);
  await post(request, ids.reporter, '', {
    provinceId: ids.province,
    cityId: ids.city,
    projectName: `联网设备接入-${randomUUID()}`,
    customerNeed: '驾驶舱产品趋势验收',
    totalAmount: '100',
    responsiblePersonNames: ['验收负责人'],
    categoryAmounts: [
      { categoryCode: 'GEWU', expectedAmount: '60' },
      { categoryCode: 'BIG_DATA', expectedAmount: '20' },
      { categoryCode: 'WANGWU', expectedAmount: '10' },
    ],
    initialProgress: '完成调研',
    nextAction: '交流方案',
  });
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
  const tabs = page.getByRole('group', { name: '项目阶段快捷筛选', exact: true });
  await expect(tabs.getByRole('button')).toHaveCount(5);
  const heading = page.getByRole('heading', { name: '项目管理驾驶舱', exact: true });
  await expect(
    page.getByRole('banner').getByRole('group', { name: '项目阶段快捷筛选', exact: true }),
  ).toBeVisible();
  const buttonBox = await tabs.getByRole('button').first().boundingBox();
  expect(buttonBox!.height).toBeLessThanOrEqual(36);
  if (testInfo.project.name === 'desktop') {
    const titleBox = await heading.boundingBox();
    const tabsBox = await tabs.boundingBox();
    expect(tabsBox!.x).toBeGreaterThan(titleBox!.x + titleBox!.width);
    expect(
      Math.abs(tabsBox!.y + tabsBox!.height / 2 - titleBox!.y - titleBox!.height / 2),
    ).toBeLessThan(3);
  }
  await expect(tabs.getByRole('button', { name: '全部', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.dashboard-kpi')).toHaveCount(4);
  await expect(page.locator('.dashboard-stage-distribution table')).toHaveCount(4);
  await expect(page.locator('.dashboard-distribution-grid')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: '阶段分布概览（项目数／金额）', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: '近期项目变动情况', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  const originalViewport = testInfo.project.use.viewport!;
  for (const viewport of [
    originalViewport,
    ...(testInfo.project.name === 'desktop'
      ? [
          { width: 1366, height: 900 },
          { width: 1280, height: 900 },
        ]
      : []),
  ]) {
    await page.setViewportSize(viewport);
    const controls = await page
      .locator(
        '.dashboard-inline-filters input, .dashboard-inline-filters select, .dashboard-inline-filters button',
      )
      .evaluateAll((elements) =>
        elements.map((element) => {
          const box = element.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
        }),
      );
    controls.forEach((control, index) => {
      expect(control.left).toBeGreaterThanOrEqual(0);
      expect(control.right).toBeLessThanOrEqual(viewport.width);
      controls.slice(index + 1).forEach((other) => {
        expect(
          control.right <= other.left ||
            other.right <= control.left ||
            control.bottom <= other.top ||
            other.bottom <= control.top,
        ).toBeTruthy();
      });
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
  }
  await page.setViewportSize(originalViewport);
  const trend = page.locator('.dashboard-trend');
  await expect(trend.getByRole('combobox', { name: '产品类别' })).toHaveValue('GEWU');
  const legend = trend.locator('.stage-trend-legend');
  await expect(legend.getByRole('button')).toHaveCount(4);
  const lineToggle = legend.getByRole('button', { name: '方案交流', exact: true });
  await lineToggle.click();
  await expect(lineToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(trend.locator('.stage-trend-line')).toHaveCount(3);
  await lineToggle.click();
  const rank = page.getByRole('region', { name: '省分分布', exact: true });
  await rank.getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: '地市分布', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '返回全国', exact: true })).toHaveCount(0);
  // The local demo province has no geographic boundary. Exercise readout on a real shape.
  const map = page.getByRole('group', { name: '省分项目分布地图', exact: true });
  await map.locator('.dashboard-map-province').filter({ hasText: '北京市' }).hover();
  await expect(page.locator('.dashboard-map-readout strong')).toHaveText('北京市');
  await expect(page.locator('.dashboard-map-readout span')).toContainText(
    /万元|无数据或不在授权范围/,
  );
  await expect(rank).toBeVisible();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: testInfo.outputPath('dashboard-all.png'), fullPage: true });
  for (const [code, label] of [
    ['SOLUTION_EXCHANGE', '方案交流'],
    ['BIDDING', '招投标'],
    ['SIGNED', '签约'],
    ['COLLECTION', '待计收'],
  ]) {
    const loaded = page.waitForResponse(
      (response) =>
        response.url().includes('/workbench/dashboard?') &&
        response.url().includes(`stage=${code}`),
    );
    await tabs.getByRole('button', { name: label, exact: true }).click();
    expect((await loaded).ok()).toBeTruthy();
    for (const heading of ['项目分布概览', '产品分布概览']) {
      await expect(
        page.getByRole('heading', { name: `${heading}（${label}阶段）`, exact: true }),
      ).toBeVisible();
    }
    await expect(page.locator('.dashboard-stage-distribution')).toHaveCount(0);
    await expect(page.locator('.dashboard-distribution-grid .dashboard-donut')).toHaveCount(3);
    await expect(
      page.getByRole('heading', { name: `趋势分析（${label}阶段）`, exact: true }),
    ).toBeVisible();
    const now = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 7);
    const stats = await get<{ current: { projectCount: number } }>(
      request,
      ids.admin,
      `/workbench/dashboard?from=${now.slice(0, 4)}-01&to=${now}&stage=${code}`,
    );
    await expect(page.locator('.dashboard-kpi').first().locator('strong').first()).toHaveText(
      String(stats.current.projectCount),
    );
  }
  await tabs.getByRole('button', { name: '方案交流', exact: true }).click();
  const regionFilters = page.locator('.dashboard-section-toolbar');
  await regionFilters
    .getByRole('combobox', { name: '三化类别', exact: true })
    .selectOption('INTELLIGENT');
  await regionFilters.getByRole('combobox', { name: '产品', exact: true }).selectOption('BIG_DATA');
  await expect(regionFilters.getByRole('combobox', { name: '产品', exact: true })).toHaveValue(
    'BIG_DATA',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: testInfo.outputPath('dashboard-solution.png'), fullPage: true });
  await page.goto('/projects?stage=SOLUTION_EXCHANGE');
  await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
  const stages = page.getByRole('button', { name: '当前阶段', exact: true });
  await expect(stages).toHaveText('方案交流');
  await chooseListOptions(page, '当前阶段', ['招投标'], true);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(/stage=BIDDING/);
  await chooseListOptions(page, '当前阶段', [], true);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).not.toHaveURL(/stage=/);
});
