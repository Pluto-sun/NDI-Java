import { expect, type Page } from '@playwright/test';
import { closeAllOverlays } from '../antd-helpers';

/** Closes any open Antd Modals, Drawers, or legacy native `<dialog open>` overlays. */
export async function closeOpenDialogs(page: Page) {
  await closeAllOverlays(page);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
}
