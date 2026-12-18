import { expectFlow } from './support/ledgerLayout';
import { expect, test } from '@playwright/test';
import { chooseActor, ids } from './support/projects';

test('七张列表固定筛选和分页，只保留灰色原生横轴', async ({ page }, info) => {
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('heading', { name: '选择账号', exact: true })).toHaveCount(0);
  await expect(page.locator('table.personalized-table')).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of [
      '/projects',
      '/revenue',
      '/scheduling',
      '/capability/gewu',
      '/capability/wangwu',
      '/capability/agents-live',
      '/capability/agents-development',
    ]) {
      await page.goto(path);
      await expect(page.locator('table.personalized-table')).toBeVisible();
      const heading = page.locator('.column-table-heading');
      const settings = page.getByRole('button', { name: '列设置', exact: true });
      const headingBox = (await heading.boundingBox())!;
      const settingsBox = (await settings.boundingBox())!;
      expect(settingsBox.y).toBeGreaterThanOrEqual(headingBox.y);
      expect(settingsBox.y + settingsBox.height).toBeLessThanOrEqual(
        headingBox.y + headingBox.height,
      );
      expect(headingBox.height).toBeLessThanOrEqual(44);
      const th = page.locator('table.personalized-table thead th').first();
      expect((await th.boundingBox())!.height).toBeLessThanOrEqual(36);
      const filter = page.locator('.ledger-list-page .filter-bar');
      const top = (await filter.boundingBox())!.y;
      if (path === '/projects') {
        await expect(page.getByText('更多筛选条件', { exact: true })).toHaveCount(0);
        await expect(
          page.getByRole('textbox', { name: '编号或名称关键字', exact: true }),
        ).toHaveCount(0);
        const controls = page.locator(
          '.project-list-filters > label, .project-list-filters > .multi-select-field',
        );
        await expect(controls).toHaveCount(12);
        const positions = await controls.evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
        );
        await expectFlow(filter);
        expect(new Set(positions).size).toBeGreaterThan(1);
        const query = (await page
          .getByRole('button', { name: '查询', exact: true })
          .boundingBox())!;
        const reset = (await page
          .getByRole('button', { name: '重置筛选', exact: true })
          .boundingBox())!;
        expect(query.y).toBeCloseTo(reset.y, 0);
        expect(query.y).toBeGreaterThan(positions[0]);
      }
      const scroller = page.locator('.ledger-list-page .ledger-table-scroll');
      await scroller.evaluate((el) => {
        const body = el.querySelector('tbody')!;
        const original = body.querySelector('tr');
        const row = original ?? document.createElement('tr');
        if (!original) {
          const cell = document.createElement('td');
          cell.textContent = '滚动几何验收';
          cell.style.height = '48px';
          row.append(cell);
        }
        for (let i = 0; i < 40; i++) body.append(row.cloneNode(true));
      });
      const pagination = page.locator('.ledger-list-page .list-pagination');
      if (['/projects', '/revenue', '/scheduling'].includes(path)) {
        expect(
          await page
            .locator('.ledger-list-page > .panel:has(.personalized-table)')
            .evaluate((el) => el.getBoundingClientRect().height),
        ).toBeGreaterThanOrEqual(480);
        const scrollerBox = (await scroller.boundingBox())!;
        const paginationBox = (await pagination.boundingBox())!;
        expect(scrollerBox.height).toBeGreaterThanOrEqual(320);
        expect(await scroller.evaluate((el) => el.clientHeight)).toBeGreaterThanOrEqual(320);
        expect(paginationBox.y).toBeGreaterThanOrEqual(scrollerBox.y + scrollerBox.height - 1);
        const viewportHeight = await page.evaluate(() => innerHeight);
        if (paginationBox.y + paginationBox.height > viewportHeight) {
          expect(
            await page.evaluate(() => document.documentElement.scrollHeight > innerHeight),
          ).toBe(true);
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        }
        await expect(pagination).toBeInViewport({ ratio: 1 });
        await scroller.hover();
        await page.mouse.wheel(0, 2500);
        await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        await expect(pagination).toBeInViewport();
      } else {
        await scroller.hover();
        await page.mouse.wheel(0, 2500);
        await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        expect((await filter.boundingBox())!.y).toBeCloseTo(top, 0);
        await expect(pagination).toBeInViewport();
        expect(
          await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2),
        ).toBe(true);
      }
      await expect(page.locator('.ledger-horizontal-scroll')).toHaveCount(0);
      await scroller.evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      expect(await scroller.evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto');
      await page.screenshot({
        path: info.outputPath(path.replaceAll('/', '-') + '-' + width + '.png'),
      });
    }
  }
});
