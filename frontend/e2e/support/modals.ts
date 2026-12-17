import { expect, type Page } from '@playwright/test';

/** Follow the visible close buttons; never click through a native modal's backdrop. */
export async function closeOpenDialogs(page: Page) {
  const dialogs = page.locator('dialog[open]');
  for (let depth = 0; depth < 12; depth++) {
    const count = await dialogs.count();
    if (count === 0) break;
    const dialog = dialogs.nth(count - 1);
    const handle = await dialog.elementHandle({ timeout: 1000 }).catch(() => null);
    if (!handle) {
      if ((await dialogs.count()) === 0) break;
      continue;
    }
    try {
      const isOpen = () => handle.evaluate((el) => el.isConnected && el.hasAttribute('open'));
      const before = await handle.evaluate((el) => ({
        open: el.isConnected && el.hasAttribute('open'),
        label: el.getAttribute('aria-label') ?? '',
        heading: el.querySelector('.modal-heading-title')?.textContent ?? '',
      }));
      if (!before.open) {
        if ((await dialogs.count()) === 0) break;
        continue;
      }
      await expect
        .poll(async () =>
          handle.evaluate((el) => {
            if (!el.isConnected || !el.hasAttribute('open')) return 'closed';
            const busy = el.querySelector('[aria-busy="true"]') !== null;
            const button = el.querySelector<HTMLButtonElement>('.modal-close-button');
            if (!busy && button && !button.disabled) return 'ready';
            return 'waiting';
          }),
        )
        .not.toBe('waiting');
      if (!(await isOpen())) {
        if ((await dialogs.count()) === 0) break;
        continue;
      }
      const closeHandle = await handle.$('.modal-close-button');
      if (!closeHandle) {
        if (!(await isOpen())) {
          if ((await dialogs.count()) === 0) break;
          continue;
        }
        throw new Error('Open dialog has no .modal-close-button');
      }
      try {
        await closeHandle.click({ timeout: 2000 });
      } catch (error) {
        if (!(await isOpen())) {
          if ((await dialogs.count()) === 0) break;
          continue;
        }
        throw error;
      } finally {
        await closeHandle.dispose();
      }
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
