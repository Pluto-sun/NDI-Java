import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chooseActor, ids } from './support/projects';

for (const [kind, board, label, target, parameter] of [
  ['revenue', 'revenue-board', '三化累计计收省分地图', '/revenue', 'province'],
  ['scheduling', 'scheduling-board', '全国省分排产计收地图', '/scheduling', 'provinceId'],
  ['wangwu', 'wangwu-board', '省分累计 Token 地图', '/capability/agents-live', 'provinceId'],
] as const) {
  test(`精修收尾 ${kind} 高清 PNG 与省分下钻`, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 850 });
    await page.goto('/projects');
    await chooseActor(page, ids.admin);
    await page.goto(`/workbench/${kind}`);
    const stage = page.getByTestId(board);
    await expect(stage).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('app-sidebar')).toHaveCount(0);
    await expect
      .poll(async () => stage.evaluate((el) => Math.abs(el.clientWidth / el.clientHeight - 16 / 9)))
      .toBeLessThan(0.01);
    const exportButton = page.getByRole('button', { name: /导出高清 PNG$/ }).first();
    const downloaded = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloaded;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    const file = info.outputPath('chart.png');
    await download.saveAs(file);
    const bytes = readFileSync(file);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBeGreaterThan(600);
    const map = page.getByRole('group', { name: label, exact: true });
    await expect(map.locator('svg')).toBeVisible();
    const point = await map.evaluate(async (el) => {
      const url = '/e2e/support/chartProbe.ts';
      const probe: typeof import('./support/chartProbe') = await import(url);
      return probe.mapPoint(el as HTMLElement, [111.5, 23]);
    });
    const listing = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/') &&
        response.url().includes(parameter + '=') &&
        response.request().method() === 'GET',
    );
    await page.mouse.click(point.x, point.y);
    await expect(page).toHaveURL(new RegExp(target + '\\?'));
    expect(new URL(page.url()).searchParams.get(parameter)).toBeTruthy();
    expect((await listing).ok()).toBeTruthy();
    await page.reload();
    await expect(page.getByTestId('app-shell')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`${kind}-ledger.png`) });
  });
}
