import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Waits for an Antd Drawer to be open and returns its visible container.
 */
export async function waitForAntdDrawer(page: Page, testIdOrTitle?: string): Promise<Locator> {
  if (testIdOrTitle) {
    const byTestId = page.getByTestId(testIdOrTitle);
    if ((await byTestId.count()) > 0) {
      await expect(byTestId).toBeVisible();
      return byTestId;
    }
  }
  const drawer = testIdOrTitle
    ? page.locator('.ant-drawer-open [role="dialog"]').filter({ hasText: testIdOrTitle }).last()
    : page.locator('.ant-drawer-open [role="dialog"]').last();
  await expect(drawer).toBeVisible();
  return drawer;
}

/**
 * Waits for an Antd Modal to be open and returns its visible dialog container.
 */
export async function waitForAntdModal(page: Page, titleOrTestId?: string): Promise<Locator> {
  if (titleOrTestId) {
    const byTestId = page.getByTestId(titleOrTestId);
    if ((await byTestId.count()) > 0) {
      await expect(byTestId).toBeVisible();
      return byTestId.locator('xpath=ancestor::div[@role="dialog"][1]');
    }
  }
  const modal = titleOrTestId
    ? page.getByRole('dialog', { name: titleOrTestId }).last()
    : page.locator('.ant-modal-wrap:visible [role="dialog"]').last();
  await expect(modal).toBeVisible();
  return modal;
}

/**
 * Confirms or cancels the currently open Antd Popconfirm.
 */
export async function respondAntdPopconfirm(
  page: Page,
  action: 'confirm' | 'cancel',
  buttonLabel?: string,
): Promise<void> {
  const popconfirm = page.locator('.ant-popconfirm:visible').last();
  await expect(popconfirm).toBeVisible();
  const buttons = popconfirm.locator('.ant-popconfirm-buttons button');
  if (buttonLabel) {
    await popconfirm.getByRole('button', { name: buttonLabel, exact: true }).click();
  } else if (action === 'confirm') {
    await buttons.last().click();
  } else {
    await buttons.first().click();
  }
}

/**
 * Confirms or cancels an Antd `Modal.confirm` dialog.
 */
export async function respondAntdConfirmModal(
  page: Page,
  action: 'confirm' | 'cancel',
  buttonLabel?: string,
): Promise<void> {
  const modal = page.locator('.ant-modal-confirm:visible').last();
  await expect(modal).toBeVisible();
  const buttons = modal.locator('.ant-modal-confirm-btns button');
  if (buttonLabel) {
    await modal.getByRole('button', { name: buttonLabel, exact: true }).click();
  } else if (action === 'confirm') {
    await buttons.last().click();
  } else {
    await buttons.first().click();
  }
}

/**
 * Closes any open Antd Modals, Drawers, or legacy native `<dialog open>` overlays.
 */
export async function closeAllOverlays(page: Page): Promise<void> {
  // The parent drawer is inert until the nested modal exits. Wait for each layer to close.
  const dialogs = page.locator(
    '.ant-modal-wrap:visible [role="dialog"], .ant-drawer-open [role="dialog"], dialog[open]',
  );
  for (let depth = 0; depth < 12; depth++) {
    const count = await dialogs.count();
    if (!count) return;
    const modal = page.locator('.ant-modal-wrap:visible [role="dialog"], dialog[open]').last();
    const layer = (await modal.count()) ? modal : dialogs.last();
    // Pin this layer: a live .last() locator can retarget the parent during exit.
    const [current] = await layer.elementHandles();
    if (!current) continue;
    const close = await current.$(
      '.ant-modal-close, .ant-drawer-close, .modal-close-button, button[aria-label^="关闭"]',
    );
    try {
      if (close) await close.click();
      else await page.keyboard.press('Escape');
    } catch (error) {
      // Only accept a concurrent exit; a still-visible layer is a real failure.
      if (await current.isVisible()) throw error;
    }
    await current.waitForElementState('hidden');
    await current.dispose();
  }
  await expect(dialogs).toHaveCount(0);
}
