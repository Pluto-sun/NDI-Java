import { resolveAntdSelect, selectAntdOption } from './antd-helpers';
import { assertStageReachable, inspectChart, verifyRoam } from './support/workbench';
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
  const tabs = page.getByRole('tablist', { name: '商机阶段切换', exact: true });
  await expect(tabs.getByRole('tab')).toHaveCount(6);
  await expect(page).toHaveTitle(/商机驾驶舱/);
  const heading = page.getByRole('heading', { name: '商机驾驶舱', exact: true });
  await expect(
    page
      .getByTestId('project-dashboard')
      .getByRole('tablist', { name: '商机阶段切换', exact: true }),
  ).toBeVisible();
  const buttonBox = await tabs.getByRole('tab').first().boundingBox();
  expect(buttonBox!.height).toBeLessThanOrEqual(36);
  if (testInfo.project.name === 'desktop') {
    const titleBox = await page
      .locator('.ndi-ck-header-center')
      .filter({ has: heading })
      .boundingBox();
    const tabsBox = await tabs.boundingBox();
    expect(tabsBox!.x).toBeGreaterThan(titleBox!.x + titleBox!.width);
    expect(
      Math.abs(tabsBox!.y + tabsBox!.height / 2 - titleBox!.y - titleBox!.height / 2),
    ).toBeLessThan(3);
  }
  await expect(tabs.getByRole('tab', { name: '全部', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByTestId('dashboard-kpi')).toHaveCount(4);
  await expect(
    page.getByTestId('dashboard-stage-distribution').getByTestId('opportunity-product-card'),
  ).toHaveCount(4);
  await expect(page.getByTestId('dashboard-distribution-grid')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '阶段分布概览', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '近期商机变动情况', exact: true })).toBeVisible();
  const activity = page
    .getByTestId('dashboard-activities')
    .getByRole('listitem')
    .filter({ hasText: name });
  await activity.click();
  const detail = page.getByRole('dialog', { name, exact: true });
  await expect(detail.getByRole('link', { name: '查看商机台账' })).toHaveAttribute(
    'href',
    /^\/opportunities\//,
  );
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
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
    await assertStageReachable(page, 'project-dashboard');
    const stageBox = await page.getByTestId('project-dashboard').boundingBox();
    const controls = await page
      .locator('.ndi-ck-header-right button:visible')
      .evaluateAll((elements) =>
        elements.map((element) => {
          const box = element.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
        }),
      );
    expect(controls.length).toBeGreaterThanOrEqual(6);
    controls.forEach((control, index) => {
      expect(control.left).toBeGreaterThanOrEqual(stageBox!.x);
      expect(control.right).toBeLessThanOrEqual(stageBox!.x + stageBox!.width);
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
  const trend = page.getByTestId('dashboard-trend');
  await expect(
    resolveAntdSelect(page, trend.getByRole('combobox', { name: '产品类别', exact: true })),
  ).toContainText('格物工业互联网平台');
  const legend = trend.getByTestId('stage-trend-legend');
  await expect(legend.getByRole('button')).toHaveCount(5);
  const lineToggle = legend.getByRole('button', { name: '方案交流', exact: true });
  await lineToggle.click();
  await expect(lineToggle).toHaveAttribute('aria-pressed', 'false');
  await expect
    .poll(async () => (await inspectChart(trend.getByRole('img', { name: /趋势/ }))).names)
    .toHaveLength(4);
  await lineToggle.click();
  const rank = page.getByRole('region', { name: '省分分布排行', exact: true });
  await expect(rank.getByTestId('dashboard-ranking')).toContainText('本地演示');
  const map = page.getByTestId('dashboard-map');
  const canvas = map.getByRole('group', { name: '省分商机分布地图' });
  await verifyRoam(page, canvas);
  const point = await canvas.evaluate(async (el) => {
    const url = '/e2e/support/chartProbe.ts';
    const probe: typeof import('./support/chartProbe') = await import(url);
    return probe.mapPoint(el as HTMLElement, [116.405285, 39.904989]);
  });
  await page.mouse.move(point.x, point.y);
  await expect(map.getByTestId('dashboard-map-readout')).toContainText(
    /北京市.*(万元|无数据或不在授权范围)/,
  );
  await expect(map.getByRole('button', { name: '返回全国' })).toHaveCount(0);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: testInfo.outputPath('dashboard-all.png'), fullPage: true });
  for (const [code, label] of [
    ['SOLUTION_EXCHANGE', '方案交流'],
    ['BIDDING', '招投标'],
    ['CONVERTED', '已转签约'],
    ['LEGACY_SIGNED', '已签约（旧）'],
    ['TERMINATED', '已终止'],
  ]) {
    const loaded = page.waitForResponse(
      (response) =>
        response.url().includes('/workbench/dashboard?') &&
        response.url().includes(`stage=${code}`),
    );
    await tabs.getByRole('tab', { name: label, exact: true }).click();
    expect((await loaded).ok()).toBeTruthy();
    for (const heading of ['三化分类分布', '产品金额分布']) {
      await expect(page.getByText(`${heading}（${label}阶段）`, { exact: true })).toBeVisible();
    }
    await expect(page.getByTestId('dashboard-stage-distribution')).toHaveCount(0);
    await expect(
      page.getByTestId('dashboard-distribution-grid').getByTestId('dashboard-donut'),
    ).toHaveCount(2);
    await expect(
      page.getByRole('heading', { name: `趋势分析（${label}阶段）`, exact: true }),
    ).toBeVisible();
    const now = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 7);
    const stats = await get<{ current: { projectCount: number } }>(
      request,
      ids.admin,
      `/workbench/dashboard?from=${now.slice(0, 4)}-01&to=${now}&stage=${code}&includeTerminated=${code === 'TERMINATED'}`,
    );
    await expect(
      page.getByTestId('dashboard-kpi').first().getByTestId('reading').first(),
    ).toHaveText(stats.current.projectCount.toLocaleString('zh-CN') + '个');
  }
  await tabs.getByRole('tab', { name: '方案交流', exact: true }).click();
  const regionFilters = page.getByRole('region', { name: /^区域经营分布/ });
  await selectAntdOption(
    page,
    regionFilters.getByRole('combobox', { name: '三化类别', exact: true }),
    '智能化',
  );
  await selectAntdOption(
    page,
    regionFilters.getByRole('combobox', { name: '产品', exact: true }),
    '工业大数据平台',
  );
  await expect(
    resolveAntdSelect(page, regionFilters.getByRole('combobox', { name: '产品', exact: true })),
  ).toContainText('工业大数据平台');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: testInfo.outputPath('dashboard-solution.png'), fullPage: true });
  await page.goto('/opportunities?stage=SOLUTION_EXCHANGE');
  await expect(page.getByRole('heading', { name: '商机列表', exact: true })).toBeVisible();
  const stages = resolveAntdSelect(page, '当前阶段');
  await expect(stages).toContainText('方案交流');
  await chooseListOptions(page, '当前阶段', ['招投标'], true);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(/stage=BIDDING/);
  await chooseListOptions(page, '当前阶段', [], true);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).not.toHaveURL(/stage=/);
});
