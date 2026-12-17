import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { ids, chooseActor, createProject } from './support/projects';

test('当前工作台地图键盘缩放、省分选择、分类筛选与动态跳转', async ({ page, request }, info) => {
  const name = '动态-' + randomUUID();
  const project = await createProject(request, name);
  if (process.env.NDI_E2E_LIVE_MAP !== '1')
    await page.route('**/workbench/map/boundaries/100000', (route) =>
      route.fulfill({
        json: JSON.parse(
          readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
        ),
      }),
    );
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
  const map = page.locator('.dashboard-map');
  const canvas = map.getByRole('group', { name: '省分项目分布地图', exact: true });
  await expect(canvas).toBeVisible();
  const initial = await canvas.getAttribute('viewBox');
  await map.getByRole('button', { name: '放大地图', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(canvas).not.toHaveAttribute('viewBox', initial!);
  const zoomed = await canvas.getAttribute('viewBox');
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await expect(canvas).not.toHaveAttribute('viewBox', zoomed!);
  await map.getByRole('button', { name: '重置地图', exact: true }).click();
  await expect(canvas).toHaveAttribute('viewBox', initial!);
  const filters = page.locator('.dashboard-section-toolbar');
  await filters.getByRole('combobox', { name: '三化类别', exact: true }).selectOption('NETWORK');
  await filters.getByRole('combobox', { name: '产品', exact: true }).selectOption('NETWORK');
  await expect(filters.getByRole('combobox', { name: '产品', exact: true })).toHaveValue('NETWORK');
  await expect(page.locator('.dashboard-kpi')).toHaveCount(4);
  if (process.env.NDI_E2E_LIVE_MAP === '1') {
    const response = await request.get(
      'http://127.0.0.1:18080/api/v1/projects/workbench/map/boundaries/100000',
      { headers: { 'X-NDI-Actor-Id': ids.admin } },
    );
    expect(response.ok()).toBeTruthy();
    const boundary = await response.json();
    expect(boundary.type).toBe('FeatureCollection');
    const provinces = boundary.features.filter((f: { properties: { adcode: string | number } }) =>
      /^\d{6}$/.test(String(f.properties.adcode)),
    );
    expect(provinces).toHaveLength(34);
    await expect(canvas.locator('.dashboard-map-province:not(.is-static) path')).toHaveCount(31);
    await expect(canvas.locator('.dashboard-map-province.is-static path')).toHaveCount(3);
    for (const path of await canvas.locator('.dashboard-map-province path').all())
      await expect(path).toHaveAttribute('d', /^M.+Z$/);
    // 真实多面省界保留全部环；海南离岛单独进入南海插图。
    for (let index = 0; index < provinces.length; index++) {
      const feature = provinces[index] as {
        properties: { adcode: string | number };
        geometry: { type: string; coordinates: unknown[][][] };
      };
      if (String(feature.properties.adcode) === '460000') continue;
      const ringCount =
        feature.geometry.type === 'Polygon'
          ? feature.geometry.coordinates.length
          : feature.geometry.coordinates.reduce((sum, polygon) => sum + polygon.length, 0);
      const rendered = await canvas
        .locator('.dashboard-map-province path')
        .nth(index)
        .getAttribute('d');
      expect(rendered?.match(/M/g)).toHaveLength(ringCount);
    }
    await expect(map.locator('.dashboard-map-islands path')).not.toHaveCount(0);
    await expect(map.getByText(/图形暂不可用/)).toHaveCount(0);
    expect(
      boundary.features.some(
        (f: { geometry: { type: string } }) => f.geometry.type === 'MultiPolygon',
      ),
    ).toBeTruthy();
  }
  await expect(map.getByRole('button', { name: '返回全国', exact: true })).toHaveCount(0);
  const activity = page.locator('.dashboard-activities');
  await expect(activity.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: info.outputPath('workbench-current.png'), fullPage: true });
  await activity.getByRole('link', { name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${project.id}$`));
  await expect(
    page
      .getByRole('dialog', { name: '项目详情', exact: true })
      .getByRole('heading', { name, exact: true }),
  ).toBeVisible();
});
