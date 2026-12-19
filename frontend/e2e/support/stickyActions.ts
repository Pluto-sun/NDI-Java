import { expect, type Locator } from '@playwright/test';

export async function verifyStickyAction(scroller: Locator, action: Locator) {
  const cell = action.locator('xpath=ancestor::td');
  await expect(cell).toHaveClass(
    /(sticky-list-action|ant-table-cell-fix-right|ant-table-cell-fix-end)/,
  );
  const antdContent = scroller.locator('.ant-table-content, .ant-table-body').first();
  const scrollTarget = (await antdContent.count()) > 0 ? antdContent : scroller;

  for (const fraction of [0, 0.5, 1]) {
    const position = await scrollTarget.evaluate((element, ratio) => {
      element.scrollLeft = (element.scrollWidth - element.clientWidth) * ratio;
      return element.scrollLeft;
    }, fraction);
    if (fraction > 0) {
      const hasOverflow = await scrollTarget.evaluate(
        (element) => element.scrollWidth > element.clientWidth + 1,
      );
      if (hasOverflow) expect(position).toBeGreaterThan(0);
    }
    const region = (await scrollTarget.boundingBox())!;
    const bounds = (await cell.boundingBox())!;
    expect(Math.abs(bounds.x + bounds.width - region.x - region.width)).toBeLessThanOrEqual(3);
    await action.click({ trial: true });
    expect(await scrollTarget.evaluate((element) => element.scrollLeft)).toBe(position);
  }
}
