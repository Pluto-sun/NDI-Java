import { expect, type Page } from '@playwright/test';

/** Follow the visible close buttons; never click through a native modal's backdrop. */
export async function closeOpenDialogs(page: Page) {
  const dialogs = page.locator('dialog[open]');
  for (let depth = 0; depth < 5; depth++) {
    const count = await dialogs.count();
    if (count === 0) break;
    const dialog = dialogs.nth(count - 1);
    await expect(dialog.locator('.modal-close-button')).toBeEnabled();
    await dialog.locator('.modal-close-button').click();
    await expect.poll(() => dialogs.count()).toBeLessThan(count);
  }
  await expect(dialogs).toHaveCount(0);
}
