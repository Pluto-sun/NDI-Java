import { expect, type Page } from '@playwright/test';

/** Follow the visible close buttons; never click through a native modal's backdrop. */
export async function closeOpenDialogs(page: Page) {
  const dialogs = page.locator('dialog[open]');
  for (let depth = 0; depth < 12; depth++) {
    const count = await dialogs.count();
    if (count === 0) break;
    const dialog = dialogs.nth(count - 1);
    const handle = await dialog.elementHandle();
    if (!handle) continue;
    try {
      const before = await handle.evaluate((el) => ({
        open: el.isConnected && el.hasAttribute('open'),
        label: el.getAttribute('aria-label') ?? '',
        heading: el.querySelector('.modal-heading-title')?.textContent ?? '',
      }));
      if (!before.open) continue;
      const closeButton = dialog.locator('.modal-close-button');
      await expect(closeButton).toBeEnabled();
      await expect(dialog.locator('[aria-busy="true"]')).toHaveCount(0);
      await closeButton.click();
      await expect
        .poll(async () =>
          handle.evaluate(
            (el, prev) => {
              if (!el.isConnected || !el.hasAttribute('open')) return true;
              const nextLabel = el.getAttribute('aria-label') ?? '';
              if (nextLabel !== prev.label) return true;
              const nextHeading = el.querySelector('.modal-heading-title')?.textContent ?? '';
              return nextHeading !== prev.heading;
            },
            { label: before.label, heading: before.heading },
          ),
        )
        .toBe(true);
    } finally {
      await handle.dispose();
    }
  }
  await expect(dialogs).toHaveCount(0);
}
