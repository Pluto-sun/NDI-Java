import { resolveAntdSelect, selectAntdOption, attachAntdConsoleGuard } from './antd-helpers';
import { verifyRoam, inspectChart } from './support/workbench';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { ids, chooseActor, createProject } from './support/projects';

test('当前工作台地图键盘缩放、省分选择、分类筛选与动态跳转', async ({ page, request }, info) => {
  const guard = attachAntdConsoleGuard(page);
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
  const map = page.getByTestId('dashboard-map');
  const canvas = map.getByRole('group', { name: '省分项目分布地图', exact: true });
  await expect(canvas).toBeVisible();
  await verifyRoam(page, canvas);
  const regions = map.getByRole('group', { name: '地图区域' });
  await expect(regions.getByRole('button')).toHaveCount(31);
  for (const name of ['台湾', '香港', '澳门', '南海诸岛'])
    await expect(regions.getByTestId('silent-region').filter({ hasText: name })).toHaveCount(1);
  const filters = page.getByTestId('dashboard-section-toolbar');
  await selectAntdOption(
    page,
    filters.getByRole('combobox', { name: '三化类别', exact: true }),
    '网络化',
  );
  await selectAntdOption(
    page,
    filters.getByRole('combobox', { name: '产品', exact: true }),
    '5G工业专网',
  );
  await expect(
    resolveAntdSelect(page, filters.getByRole('combobox', { name: '产品', exact: true })),
  ).toContainText('5G工业专网');
  await expect(page.getByTestId('dashboard-kpi')).toHaveCount(4);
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
    expect((await inspectChart(canvas)).geo).toEqual(boundary);
    await expect(map.getByText(/图形暂不可用/)).toHaveCount(0);
    expect(
      boundary.features.some(
        (f: { geometry: { type: string } }) => f.geometry.type === 'MultiPolygon',
      ),
    ).toBeTruthy();
  }
  await expect(map.getByRole('button', { name: '返回全国', exact: true })).toHaveCount(0);
  const cockpit = page.getByTestId('cockpit');
  await expect(cockpit).toHaveAttribute('data-theme', 'light');
  await page.getByText('深色大屏', { exact: true }).click();
  await expect(cockpit).toHaveAttribute('data-theme', 'dark');
  await expect(
    resolveAntdSelect(page, filters.getByRole('combobox', { name: '产品', exact: true })),
  ).toContainText('5G工业专网');
  await expect(regions.getByRole('button')).toHaveCount(31);
  await page.getByText('浅色办公', { exact: true }).click();
  guard.assertClean();
  const activity = page.getByTestId('dashboard-activities');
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
