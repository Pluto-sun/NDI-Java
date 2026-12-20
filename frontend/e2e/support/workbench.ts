import { expect, type Page, type Locator, type BrowserContext } from '@playwright/test';
// All journeys now load the real frozen workbench; no retired component injection.
export async function mountAnalysis(page: Page) {
  await page.goto('/workbench');
}
export function inspectChart(host: Locator) {
  return host.evaluate(async (el) => {
    const url = '/e2e/support/chartProbe.ts';
    const probe: typeof import('./chartProbe') = await import(url);
    return probe.inspect(el as HTMLElement);
  });
}
export async function verifyRoam(page: Page, canvas: Locator) {
  const initial = await inspectChart(canvas);
  expect(initial.roam).toBe(false);
  await canvas.hover();
  await page.mouse.wheel(0, -120);
  expect((await inspectChart(canvas)).zoom).toBe(initial.zoom);
  expect((await inspectChart(canvas)).center).toEqual(initial.center);
  await expect(page.getByRole('button', { name: '放大地图', exact: true })).toHaveCount(0);
}
export async function assertFrozenCockpit(page: Page, id: string) {
  const stage = page.getByTestId(id);
  await expect(stage).toHaveAttribute('data-theme', 'dark');
  await expect
    .poll(async () => stage.evaluate((el) => Math.abs(el.clientWidth / el.clientHeight - 16 / 9)))
    .toBeLessThan(0.01);
  await expect(page.getByTestId('app-sidebar')).toHaveCount(0);
}

// Explicit offline boundary fixture; only geometry is synthetic, never business data or access.
export async function installSyntheticBoundary(page: Page) {
  await page.route('**/api/v1/projects/workbench/map/boundaries/100000', (route) =>
    route.fulfill({
      contentType: 'application/geo+json',
      path: new URL('../fixtures/synthetic-boundary.json', import.meta.url).pathname,
    }),
  );
}

// 全国离线边界替代三省矩形；只替代地理边界，不模拟业务响应。
export async function installNationalBoundary(context: BrowserContext) {
  await context.route('**/workbench/map/boundaries/100000', (route) =>
    route.fulfill({
      contentType: 'application/geo+json',
      path: new URL('../fixtures/national-boundary.json', import.meta.url).pathname,
    }),
  );
}

export async function assertStageReachable(page: Page, id: string) {
  await assertFrozenCockpit(page, id);
  const viewport = page.locator('.ndi-ck-viewport');
  const size = await viewport.evaluate((el) => ({
    x: el.scrollWidth - el.clientWidth,
    y: el.scrollHeight - el.clientHeight,
    width: el.clientWidth,
    height: el.clientHeight,
  }));
  if (Math.abs(size.width / size.height - 16 / 9) < 0.001) {
    expect(size.x).toBeLessThanOrEqual(1);
    expect(size.y).toBeLessThanOrEqual(1);
  } else if (size.width / size.height < 16 / 9) {
    expect(size.x).toBeGreaterThan(1);
    expect(size.y).toBeLessThanOrEqual(1);
  } else {
    expect(size.y).toBeGreaterThan(1);
    expect(size.x).toBeLessThanOrEqual(1);
  }
  for (const end of [false, true]) {
    await viewport.evaluate((el, end) => {
      el.scrollLeft = end ? el.scrollWidth : 0;
      el.scrollTop = end ? el.scrollHeight : 0;
    }, end);
    const stage = await page.getByTestId(id).boundingBox();
    const box = await viewport.boundingBox();
    expect(stage).not.toBeNull();
    expect(box).not.toBeNull();
    if (!stage || !box) throw Error('舞台不可达');
    if (end) {
      expect(stage.x + stage.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(stage.y + stage.height).toBeLessThanOrEqual(box.y + box.height + 1);
    } else {
      expect(stage.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(stage.y).toBeGreaterThanOrEqual(box.y - 1);
    }
  }
  await viewport.evaluate((el) => {
    el.scrollLeft = 0;
    el.scrollTop = 0;
  });
}
