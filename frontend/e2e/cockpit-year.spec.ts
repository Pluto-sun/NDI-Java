import { test, expect, type Page } from '@playwright/test';
import { boards, fixture, gd, hn } from './support/cockpitScope';
import { chooseActor, ids } from './support/projects';
import { installNationalBoundary } from './support/workbench';
import { selectAntdOption } from './support/antd-select';

// 每个 page 独立拦截概览，不写共享样本。台账与导出走验收环境只读接口。
async function openBoard(page: Page, kind: 'revenue' | 'wangwu') {
  await installNationalBoundary(page.context());
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  await page.clock.install({ time: new Date('2026-12-31T16:01:00Z') });
  const calls: URLSearchParams[] = [];
  let release!: () => void;
  const slow = new Promise<void>((resolve) => {
    release = resolve;
  });
  let fail = true;
  await page.route(
    (url) => url.pathname === '/api/v1' + boards[kind][2],
    async (route) => {
      const q = new URL(route.request().url()).searchParams;
      calls.push(q);
      const year = Number(q.get('year'));
      if (year === 2024) await slow;
      if (year === 2025 && fail) {
        fail = false;
        return route.fulfill({ status: 503, json: { detail: '年度请求失败' } });
      }
      const source = fixture(kind, q.get('province'), [gd, hn], false);
      const data = {
        ...source,
        year,
        currentMonth: year === 2027 ? 1 : 12,
        availableYears: [2027, 2026, 2025, 2024],
        ...(kind === 'wangwu'
          ? {
              agents: year === 2026 ? 3 : 0,
              statuses: [{ name: '已上线', count: year === 2026 ? 1 : 0 }],
              tokenAmount: year === 2026 ? '130' : year === 2025 ? '100' : '0',
            }
          : {}),
      };
      await route.fulfill({ json: { code: 'OK', data } });
    },
  );
  await page.goto(boards[kind][0]);
  const refresh = page.getByTestId(kind + '-cockpit-refresh');
  const year = page.getByTestId(kind + '-cockpit-year-select');
  await expect(refresh).toBeEnabled();
  await expect(year).toContainText('2027年');
  expect(calls.at(-1)?.getAll('year')).toEqual(['2027']);
  const selectYear = (value: number) => selectAntdOption(page, year, value + '年');
  return { calls, release, refresh, year, selectYear };
}

for (const kind of ['revenue', 'wangwu'] as const) {
  test(kind + ' 上海跨年、连续切年、失败重试与刷新保留省分和口径', async ({ page }) => {
    const { calls, release, refresh, year, selectYear } = await openBoard(page, kind);
    const cards = page.getByTestId('dashboard-kpi');
    const product = page.getByTestId('revenue-product-tab-gewu');
    if (kind === 'revenue') await product.click();
    else {
      await expect(cards.first().getByTestId('reading')).toHaveText('0个');
      await expect(cards.last()).toContainText('当前存量');
      await expect(cards.last()).toContainText('3条');
    }
    await selectAntdOption(page, page.getByTestId('cockpit-province-scope-select'), gd);
    await expect(refresh).toBeEnabled();
    try {
      await selectYear(2024);
      await expect.poll(() => calls.at(-1)?.get('year')).toBe('2024');
      await expect(cards).toHaveCount(0);
      await selectYear(2026);
      await expect(refresh).toBeEnabled();
    } finally {
      release();
    }
    await expect(year).toContainText('2026年');
    if (kind === 'revenue') {
      await expect(product).toHaveAttribute('aria-checked', 'true');
      await expect(cards.filter({ hasText: '12月计收金额' })).toBeVisible();
    } else {
      await expect(cards.first()).toContainText('新增上线 1 · 开发新增 2');
      await expect(cards.nth(1)).toContainText('130万');
      await expect(cards.last()).toContainText('3条');
    }
    await selectYear(2025);
    await expect(page.getByRole('alert')).toContainText('年度请求失败');
    await expect(cards).toHaveCount(0);
    await page
      .getByRole('alert')
      .getByRole('button', { name: /重\s*试|重新加载/ })
      .click();
    await expect(cards.first()).toBeVisible();
    if (kind === 'wangwu') {
      await expect(cards.first()).toContainText('新增上线 0');
      await expect(cards.nth(1)).toContainText('100万');
    }
    const count = calls.length;
    await refresh.click();
    await expect.poll(() => calls.length).toBe(count + 1);
    await expect(refresh).toBeEnabled();
    await page.clock.fastForward(1800000);
    await expect.poll(() => calls.length).toBe(count + 2);
    for (const q of calls.slice(count - 2)) {
      expect(q.getAll('year')).toEqual(['2025']);
      expect(q.getAll('province')).toEqual([gd]);
    }
    await expect(year).toContainText('2025年');
  });
}

for (const basis of ['live', 'development', 'token', 'deployment'] as const) {
  test('万悟年度与存量下钻、列表及导出 ' + basis, async ({ page }) => {
    const { selectYear, refresh } = await openBoard(page, 'wangwu');
    await selectYear(2026);
    await expect(refresh).toBeEnabled();
    await selectAntdOption(page, page.getByTestId('cockpit-province-scope-select'), gd);
    await expect(refresh).toBeEnabled();
    const path =
      '/api/v1/capability/' +
      (basis === 'deployment'
        ? 'wangwu'
        : basis === 'development'
          ? 'agents-development'
          : 'agents-live');
    const list = page.waitForResponse((r) => new URL(r.url()).pathname === path);
    await page.getByTestId('wangwu-' + basis + '-drill').click();
    const response = await list;
    expect(response.ok()).toBeTruthy();
    const exported = page.waitForResponse(
      (r) => new URL(r.url()).pathname === path + '/export.csv',
    );
    await page.getByRole('button', { name: '导出', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: '确认导出' }).click();
    const file = await exported;
    expect(file.ok()).toBeTruthy();
    const provinceId = new URL(response.url()).searchParams.get('provinceId');
    expect(provinceId).toBeTruthy();
    for (const url of [page.url(), response.url(), file.url()]) {
      const q = new URL(url).searchParams;
      expect(q.getAll('provinceId')).toEqual([provinceId]);
      expect(q.getAll('year')).toEqual(basis === 'deployment' ? [] : ['2026']);
      expect(q.getAll('yearBasis')).toEqual(basis === 'deployment' ? [] : [basis]);
      if (basis === 'deployment') expect(q.getAll('progress')).toEqual(['已部署']);
    }
  });
}
