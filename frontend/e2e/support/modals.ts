import { expect, type Page } from '@playwright/test';

/** Follow the visible close buttons; never click through a native modal's backdrop. */
export async function closeOpenDialogs(page: Page) {
  const dialogs = page.locator('dialog[open]');
  for (let depth = 0; depth < 12; depth++) {
    const count = await dialogs.count();
    if (count === 0) break;
    const dialog = dialogs.nth(count - 1);
    const beforeUrl = page.url();
    const beforeLabel = (await dialog.getAttribute('aria-label').catch(() => '')) ?? '';
    const beforeHeading =
      (await dialog
        .locator('.modal-heading-title')
        .textContent()
        .catch(() => '')) ?? '';
    await expect(dialog.locator('.modal-close-button')).toBeEnabled();
    await dialog.locator('.modal-close-button').click();
    await expect
      .poll(async () => {
        const nextCount = await dialogs.count();
        if (nextCount < count) return true;
        if (page.url() !== beforeUrl) return true;
        const top = dialogs.nth(nextCount - 1);
        const nextLabel = (await top.getAttribute('aria-label').catch(() => '')) ?? '';
        if (nextLabel !== beforeLabel) return true;
        const nextHeading =
          (await top
            .locator('.modal-heading-title')
            .textContent()
            .catch(() => '')) ?? '';
        return nextHeading !== beforeHeading;
      })
      .toBe(true);
  }
  await expect(dialogs).toHaveCount(0);
}
