import { test, expect, type Page } from '@playwright/test';
import { selectAntdOption } from './support/antd-select';
import { chooseActor, ids } from './support/projects';
import { assertStageReachable, installNationalBoundary, inspectChart } from './support/workbench';
import { boards, fixture, gd, hn, type Kind } from './support/cockpitScope';
import { MAINLAND_PROVINCES } from '../src/shared/cockpit/provinces';

const select = (page: Page) => page.getByTestId('cockpit-province-scope-select');
async function choose(page: Page, name: string) {
  await selectAntdOption(page, select(page), name);
}
async function setup(page: Page, kind: Kind, names: readonly string[]) {
  await installNationalBoundary(page.context());
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  await page.clock.install({ time: new Date('2026-06-01T03:00:00Z') });
  const calls: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(page.url()).origin)
      errors.push(r.url());
  });
  const state = { names, delay: '', gate: Promise.resolve(), denied: false, calls, errors };
  const endpoint = '/api/v1' + boards[kind][2];
  await page.route(
    (url) =>
      url.pathname === endpoint ||
      (kind === 'workbench' && url.pathname === endpoint + '/activities'),
    async (route) => {
      const { pathname, searchParams: q } = new URL(route.request().url());
      const activities = pathname.endsWith('/activities');
      const province = q.get('province');
      const part = activities ? 'ACTIVITIES' : q.get('part') || kind;
      calls.push(
        part + ':' + (q.getAll('province').join(',') || (q.has('province') ? 'EMPTY' : 'ALL')),
      );
      if (kind === 'scheduling' && (q.get('from') !== '2026-01' || q.get('to') !== '2026-12'))
        errors.push(q.toString());
      if (state.denied) return route.fulfill({ status: 403, json: { detail: '省分权限已撤销' } });
      if (province === state.delay) await state.gate;
      await route.fulfill({
        json: { code: 'OK', data: fixture(kind, province, state.names, activities) },
      });
    },
  );
  return state;
}
const first = (page: Page) =>
  page.getByTestId('dashboard-kpi').first().getByTestId('reading').first();
const bars = (page: Page) =>
  page.getByRole('region', { name: '全国各省计收金额', exact: true }).getByTestId('chart-category');
for (const kind of Object.keys(boards) as Kind[]) {
  const [path, id] = boards[kind];
  const parts = kind === 'workbench' ? ['OVERVIEW', 'TREND', 'REGIONS', 'ACTIVITIES'] : [kind];
  test(kind + ' 选省、手动及半小时刷新、恢复全部与桌面舞台', async ({ page }) => {
    const { calls, errors } = await setup(
      page,
      kind,
      kind === 'revenue' ? MAINLAND_PROVINCES : [gd, hn],
    );
    const refresh = page.getByTestId(kind + '-cockpit-refresh');
    await page.goto(path);
    await expect(select(page)).toContainText('全国（全部）');
    await expect(first(page)).toContainText(kind === 'revenue' ? '1,270.00' : '91');
    for (const height of [850, 1000]) {
      await page.setViewportSize({ width: 1440, height });
      await assertStageReachable(page, id);
      await expect(page.getByText('返回工作台', { exact: true })).toHaveCount(0);
      for (const control of [
        refresh,
        select(page),
        page.getByTestId('cockpit-screen-switch'),
        page.getByTestId('cockpit-fullscreen-toggle'),
      ])
        await control.click({ trial: true });
    }
    expect([...new Set(calls)].sort()).toEqual(parts.map((p) => p + ':ALL').sort());
    calls.length = 0;
    if (kind === 'revenue') await page.getByTestId('revenue-product-tab-gewu').click();
    async function batch(province: string) {
      await expect
        .poll(() => calls.slice().sort())
        .toEqual(parts.map((p) => p + ':' + province).sort());
      await expect(refresh).toBeEnabled();
      calls.length = 0;
    }
    await choose(page, gd);
    await batch(gd);
    await expect(first(page)).toContainText(kind === 'revenue' ? '1,247.00' : '27');
    if (kind === 'workbench') {
      await expect(page.getByTestId('dashboard-activities')).toContainText(gd + '变动');
      await expect(page.getByTestId('dashboard-map').getByRole('button')).toHaveCount(0);
    }
    const map = page.getByTestId('dashboard-map').getByRole('group');
    await expect(map.locator('svg')).toBeVisible();
    const series = (await inspectChart(map)).data as { name: string; tooltip: { show: boolean } }[];
    expect(series.filter((row) => row.tooltip?.show).map((row) => row.name)).toEqual([gd]);
    if (kind === 'scheduling') await expect(page.getByTestId('chart-category')).toHaveCount(1);
    await refresh.click();
    await batch(gd);
    await page.clock.fastForward(1800000);
    await batch(gd);
    await expect(select(page)).toContainText(gd);
    if (kind === 'revenue') await expect(bars(page)).toHaveText([gd]);
    await choose(page, '全国（全部）');
    await batch('ALL');
    await expect(first(page)).toContainText(kind === 'revenue' ? '1,270.00' : '91');
    if (kind === 'revenue') {
      await expect(bars(page)).toHaveCount(31);
      await expect(page.getByTestId('revenue-product-tab-gewu')).toHaveAttribute(
        'aria-checked',
        'true',
      );
    }
    expect(errors).toEqual([]);
    expect(await page.pageErrors()).toEqual([]);
  });
  test(kind + ' 单省或地市先锁定，显式重查前不显示缺省值，拒绝后清空', async ({ page }) => {
    const state = await setup(page, kind, [gd]);
    let release!: () => void;
    state.delay = gd;
    state.gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.goto(path);
    await expect(page.getByTestId('cockpit-province-scope-locked')).toHaveText(gd);
    await expect(select(page)).toHaveCount(0);
    await expect(first(page)).toHaveCount(0);
    await expect
      .poll(() => state.calls.filter((c) => c.endsWith(':' + gd)).sort())
      .toEqual(parts.map((p) => p + ':' + gd).sort());
    release();
    await expect(first(page)).toContainText(kind === 'revenue' ? '1,247.00' : '27');
    state.denied = true;
    await page.getByTestId(kind + '-cockpit-refresh').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(first(page)).toHaveCount(0);
    expect(state.calls.at(-1)).toContain(':' + gd);
  });
}

test('商机慢批次不能覆盖新省，跨舱重新取授权，空授权不展示', async ({ page }) => {
  const state = await setup(page, 'workbench', [gd, hn]);
  await page.goto('/workbench');
  let release!: () => void;
  state.delay = gd;
  state.gate = new Promise((resolve) => {
    release = resolve;
  });
  await choose(page, gd);
  await expect.poll(() => state.calls.filter((c) => c.endsWith(':' + gd)).length).toBe(4);
  await choose(page, hn);
  await expect(first(page)).toContainText('64');
  release();
  await expect(page.getByTestId('dashboard-activities')).toContainText(hn + '变动');
  await expect(select(page)).toContainText(hn);
  await page.route('**/capability/wangwu-cockpit*', (route) => {
    expect(new URL(route.request().url()).searchParams.has('province')).toBe(false);
    return route.fulfill({ json: { code: 'OK', data: fixture('wangwu', null, [], false) } });
  });
  await page.getByTestId('cockpit-screen-switch').click();
  await page.getByRole('menuitem', { name: '万悟能力指标驾驶舱' }).click();
  await expect(page.getByRole('alert')).toContainText('没有可查看的授权省分');
  await expect(first(page)).toHaveCount(0);
  await expect(select(page)).toHaveCount(0);
});

test('计收五档只重排单卡，四类和合计常驻提示，按年度与 UUID 下钻', async ({ page }) => {
  const { calls } = await setup(page, 'revenue', MAINLAND_PROVINCES);
  await page.goto('/workbench/revenue');
  const map = page.getByRole('group', { name: '三化累计计收省分地图' });
  const chart = page.getByRole('img', { name: '全国各省计收金额柱状图' });
  await expect(map.locator('svg')).toBeVisible();
  await expect(chart.locator('svg')).toBeVisible();
  const before = (await inspectChart(map)).data;
  const count = calls.length;
  await expect(page.getByTestId('revenue-product-tab-all')).toHaveAttribute('aria-checked', 'true');
  for (const [key, top, amount] of [
    ['all', gd, '1,247.00'],
    ['net5g', hn, '10.00'],
    ['big-data', hn, '11.00'],
    ['wangwu', gd, '5.00'],
    ['gewu', gd, '1,234.57'],
  ]) {
    const tab = page.getByTestId('revenue-product-tab-' + key);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-checked', 'true');
    await expect(bars(page).first()).toHaveText(top);
    await bars(page).first().focus();
    await expect(
      page
        .getByRole('region', { name: '全国各省计收金额', exact: true })
        .locator('[aria-live=polite]'),
    ).toHaveText(top + ' · ' + amount + ' 万元');
    await expect(first(page)).toContainText('1,270.00');
    expect((await inspectChart(map)).data).toEqual(before);
  }
  expect(calls).toHaveLength(count);
  await chart.scrollIntoViewIfNeeded();
  const point = await chart.evaluate(async (el) => {
    const url = '/e2e/support/chartProbe.ts';
    const probe: typeof import('./support/chartProbe') = await import(url);
    return probe.categoryPoint(el as HTMLElement, '广东省');
  });
  await page.mouse.move(point.x, point.y);
  for (const label of [
    '5G工业专网',
    '格物',
    '工业大数据',
    '万悟',
    '合计',
    '1,234.57 万元',
    '1,247.00 万元',
  ])
    await expect(chart.getByText(label, { exact: true })).toBeVisible();
  const id = '00000000-0000-4000-8000-000000000044';
  await page.route(
    '**/revenue/entries/reference-data',
    async (route) => {
      await route.fulfill({ json: { code: 'OK', data: { provinces: [{ id, name: gd }] } } });
    },
    { times: 1 },
  );
  await page.mouse.click(point.x, point.y);
  await expect(page).toHaveURL(
    (url) => url.pathname === '/revenue' && url.searchParams.get('province') === id,
  );
  expect(new URL(page.url()).searchParams.getAll('month')).toEqual(
    Array.from({ length: 12 }, (_, i) => '2026-' + String(i + 1).padStart(2, '0')),
  );
});
