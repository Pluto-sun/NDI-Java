import { expect, type Locator, type Page } from '@playwright/test';

export async function checkLedgerViewport(page: Page, region: Locator, pager: string) {
  const main = page.getByRole('main');
  const rows = region.locator('tbody tr.ant-table-row');
  const lastRow = rows.last();
  const pagination = main.getByRole('navigation', { name: pager, exact: true });
  for (const [width, height] of [
    [1440, 850],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(lastRow).toBeVisible();
    const body = region.locator('.ant-table-body, .ant-table-content');
    if (await body.evaluate((el) => el.scrollHeight > el.clientHeight + 1)) {
      await body.evaluate((el) => {
        el.scrollTop = 0;
      });
      await rows.first().scrollIntoViewIfNeeded();
      await expect(rows.first()).toBeInViewport();
      await lastRow.scrollIntoViewIfNeeded();
      await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    } else {
      await expect(rows.first()).toBeVisible();
    }
    await expect
      .poll(() =>
        main.evaluate((el) =>
          [el, document.documentElement].every((node) => node.scrollWidth <= node.clientWidth),
        ),
      )
      .toBe(true);
    // 宽表允许行在水平方向超出视口，纵向须整行可达。
    await lastRow.scrollIntoViewIfNeeded();
    await expect(lastRow).toBeInViewport();
    await expect
      .poll(() =>
        lastRow.evaluate((row) => {
          const box = row.getBoundingClientRect();
          const content = row.closest('main')!.getBoundingClientRect();
          return box.top >= content.top && box.bottom <= Math.min(content.bottom, innerHeight);
        }),
      )
      .toBe(true);
    await expect(lastRow.getByRole('button', { name: /^(详情|编辑)$/ })).toBeInViewport({
      ratio: 1,
    });
    await pagination.scrollIntoViewIfNeeded();
    await expect(pagination).toBeInViewport({ ratio: 1 });
  }
}

export async function scrollLedger(region: Locator, action: Locator) {
  const body = region.locator('.ant-table-body, .ant-table-content');
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => action.evaluate((el) => getComputedStyle(el.closest('td')!).position))
    .toBe('sticky');
  const x = (await action.boundingBox())!.x;
  const left = await body.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    return el.scrollLeft;
  });
  expect(left).toBeGreaterThan(0);
  // 滚动到尽头时，表格边框的亚像素取整可造成半像素偏移。
  await expect.poll(async () => Math.abs((await action.boundingBox())!.x - x)).toBeLessThan(1);
  await expect(action).toBeInViewport({ ratio: 1 });
  return { body, left };
}
