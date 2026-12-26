import { expect, type Page } from '@playwright/test';

export interface DesktopLayoutHealthOptions {
  /** Whether to check visible pagination reachability (default: true). */
  checkPagination?: boolean;
  /** Whether to check fixed-right action cell clipping (default: true). */
  checkFixedRightActions?: boolean;
  /** Whether to check visible Drawer/Modal footer buttons reachability (default: true). */
  checkOverlayFooter?: boolean;
}

/**
 * Verifies desktop layout health without brittle internal-scrollbar or pixel-height assertions:
 * 1. Zero whole-page horizontal overflow (`documentElement.scrollWidth <= clientWidth`).
 * 2. Visible pagination / Drawer footer / Modal footer buttons are reachable and clickable.
 * 3. Fixed-right action cells and buttons have zero text clipping / horizontal truncation.
 */
export async function assertDesktopLayoutHealth(
  page: Page,
  options: DesktopLayoutHealthOptions = {},
): Promise<void> {
  const {
    checkPagination = true,
    checkFixedRightActions = true,
    checkOverlayFooter = true,
  } = options;

  // 1. Zero whole-page horizontal overflow
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Whole-page horizontal overflow detected: scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`,
  ).toBeLessThanOrEqual(overflow.clientWidth);

  // 2. Reachable visible pagination
  if (checkPagination) {
    const pagination = page.locator('.ant-pagination:visible, .list-pagination:visible').first();
    if ((await pagination.count()) > 0) {
      await pagination.scrollIntoViewIfNeeded();
      await expect(pagination).toBeVisible();
      const box = await pagination.boundingBox();
      expect(box, 'Pagination bounding box should exist').not.toBeNull();
      expect(box!.width).toBeGreaterThan(0);
      expect(box!.height).toBeGreaterThan(0);
    }
  }

  // 3. Reachable Drawer / Modal footer buttons
  if (checkOverlayFooter) {
    const footerButtons = page.locator(
      '.ant-drawer-open .ant-drawer-footer button:visible, .ant-modal-wrap:visible .ant-modal-footer button:visible',
    );
    const count = await footerButtons.count();
    for (let i = 0; i < count; i++) {
      const btn = footerButtons.nth(i);
      await btn.scrollIntoViewIfNeeded();
      await expect(btn).toBeVisible();
      if (await btn.isEnabled()) {
        await btn.click({ trial: true });
      }
    }
  }

  // 4. Fixed-right action cells/buttons: zero text clipping or horizontal truncation
  if (checkFixedRightActions) {
    const actionCells = page.locator(
      'td.ant-table-cell-fix-right:visible, td.ant-table-cell-fix-end:visible',
    );
    const cellCount = Math.min(await actionCells.count(), 5);
    for (let i = 0; i < cellCount; i++) {
      const cell = actionCells.nth(i);
      const clipping = await cell.evaluate((td) => {
        const tdRect = td.getBoundingClientRect();
        const clippedButtons: string[] = [];
        for (const btn of td.querySelectorAll('button, a')) {
          const el = btn as HTMLElement;
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          if (el.scrollWidth > el.clientWidth + 2) {
            clippedButtons.push(`text-clip(${el.textContent?.trim() ?? ''})`);
          }
          if (rect.right > tdRect.right + 2 || rect.left < tdRect.left - 2) {
            clippedButtons.push(`cell-overflow(${el.textContent?.trim() ?? ''})`);
          }
        }
        return {
          tdOverflow: td.scrollWidth > td.clientWidth + 2,
          clippedButtons,
        };
      });
      expect(
        clipping.clippedButtons,
        `Fixed-right action button clipping in row ${i}: ${clipping.clippedButtons.join(', ')}`,
      ).toEqual([]);
      expect(clipping.tdOverflow, `Fixed-right action cell horizontal overflow in row ${i}`).toBe(
        false,
      );
    }
  }
}
