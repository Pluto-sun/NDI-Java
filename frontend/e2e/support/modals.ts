import { expect, type Page } from '@playwright/test';

/** Follow the visible close buttons; never click through a native modal's backdrop. */
export async function closeOpenDialogs(page: Page) {
  for (let depth = 0; depth < 5 && (await page.locator('dialog[open]').count()); depth++) {
    const dialog = page.getByRole('dialog').last();
    await expect(dialog.locator('.modal-close-button')).toBeEnabled();
    await dialog.locator('.modal-close-button').click();
    await expect(dialog).not.toBeVisible();
  }
  await expect(page.locator('dialog[open]')).toHaveCount(0);
}
