import { expect, type Page, type Locator } from '@playwright/test';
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
