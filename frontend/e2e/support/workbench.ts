import { expect, type Page, type Locator } from '@playwright/test';
// Only the test server substitutes the retired analysis component. Auth, shell and API remain real.
export async function mountAnalysis(page: Page) {
  await page.route('**/src/features/workbench/WorkbenchPage.tsx*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: "export {AdvancedWorkbench as WorkbenchPage} from '/src/features/workbench/AdvancedWorkbench.tsx';",
    }),
  );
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
  await page.getByRole('button', { name: '放大地图', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await inspectChart(canvas)).zoom).toBeGreaterThan(initial.zoom);
  const zoomed = await inspectChart(canvas);
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await inspectChart(canvas)).center).not.toEqual(zoomed.center);
  await page.getByRole('button', { name: '重置地图', exact: true }).click();
  await expect.poll(async () => (await inspectChart(canvas)).zoom).toBe(initial.zoom);
  expect((await inspectChart(canvas)).center).toEqual(initial.center);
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
