import { expect, type ConsoleMessage, type Locator, type Page } from '@playwright/test';

/**
 * Reusable Playwright helpers for Ant Design 6 components across Pack 1, 2, and 3.
 * Strictly typed (zero `any`), Chrome & Firefox compatible, and resilient to CSS tweaks.
 */

export type UploadPayload =
  | string
  | string[]
  | { name: string; mimeType: string; buffer: Buffer }
  | Array<{ name: string; mimeType: string; buffer: Buffer }>;

const ANTD_DEPRECATION_PATTERNS: RegExp[] = [
  /\[antd:/i,
  /Warning:\s*\[antd/i,
  /\bdeprecated\b/i,
  /\bdestroyOnClose\b/i,
  /\bbodyStyle\b/i,
  /\bheaderStyle\b/i,
  /\bmaskStyle\b/i,
  /\bdropdownStyle\b/i,
  /\bpopupClassName\b/i,
  /\bonDropdownVisibleChange\b/i,
];

const FATAL_REACT_PATTERNS: RegExp[] = [
  /Uncaught Error/i,
  /Maximum update depth exceeded/i,
  /Minified React error/i,
  /Cannot update a component/i,
];

export interface AntdConsoleGuard {
  getAntdWarnings: () => string[];
  getReactErrors: () => string[];
  getPageErrors: () => string[];
  clear: () => void;
  assertClean: () => void;
}

/**
 * Attaches console & pageerror listeners to detect Antd 6 deprecation warnings and fatal React errors.
 */
export function attachAntdConsoleGuard(page: Page): AntdConsoleGuard {
  const antdWarnings: string[] = [];
  const reactErrors: string[] = [];
  const pageErrors: string[] = [];

  const onConsole = (msg: ConsoleMessage) => {
    const type = msg.type();
    if (type !== 'warning' && type !== 'error') return;
    const text = msg.text();
    if (ANTD_DEPRECATION_PATTERNS.some((pattern) => pattern.test(text))) {
      antdWarnings.push(`[${type}] ${text}`);
    }
    if (type === 'error' && FATAL_REACT_PATTERNS.some((pattern) => pattern.test(text))) {
      reactErrors.push(text);
    }
  };

  const onPageError = (error: Error) => {
    pageErrors.push(error.message || String(error));
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);

  return {
    getAntdWarnings: () => [...antdWarnings],
    getReactErrors: () => [...reactErrors],
    getPageErrors: () => [...pageErrors],
    clear: () => {
      antdWarnings.length = 0;
      reactErrors.length = 0;
      pageErrors.length = 0;
    },
    assertClean: () => {
      expect(antdWarnings, `Antd 6 deprecation warnings:\n${antdWarnings.join('\n')}`).toEqual([]);
      expect(reactErrors, `Fatal React console errors:\n${reactErrors.join('\n')}`).toEqual([]);
      expect(pageErrors, `Uncaught page errors:\n${pageErrors.join('\n')}`).toEqual([]);
    },
  };
}

/**
 * Navigates via the Antd sidebar Menu (`data-testid="app-nav-menu"`), expanding a submenu if needed.
 */
export async function navigateSidebarMenu(
  page: Page,
  itemLabel: string,
  submenuLabel?: string,
): Promise<void> {
  const nav = page.getByTestId('app-nav-menu');
  await expect(nav).toBeVisible();

  if (submenuLabel) await expandSidebarGroup(page, submenuLabel);
  const link = nav.getByRole('link', { name: itemLabel, exact: true });
  if ((await link.count()) > 0) {
    await link.first().click();
    return;
  }
  await nav.locator('.ant-menu-item').filter({ hasText: itemLabel }).first().click();
}

export async function expandSidebarGroup(page: Page, submenuLabel: string) {
  const nav = page.getByTestId('app-nav-menu');

  const submenuTitle = nav
    .locator('.ant-menu-submenu-title')
    .filter({ hasText: submenuLabel })
    .first();
  await expect(submenuTitle).toBeVisible();
  const submenu = submenuTitle.locator('xpath=ancestor::li[contains(@class,"ant-menu-submenu")]');
  const isOpen = await submenu.evaluate((el) => el.classList.contains('ant-menu-submenu-open'));
  if (!isOpen) {
    await submenuTitle.click();
  }
}

/**
 * Finds an Antd `.ant-form-item` by its visible label text.
 */
export function getAntdFormItem(scope: Page | Locator, label: string | RegExp): Locator {
  const root = 'page' in scope ? scope.page() : scope;
  return scope
    .locator('.ant-form-item')
    .filter({ has: root.locator('.ant-form-item-label', { hasText: label }) })
    .first();
}

/**
 * Resolves the outer `.ant-select` container from either the container itself, a combobox, or a label.
 */
export function resolveAntdSelect(scope: Page | Locator, target: Locator | string): Locator {
  const combobox =
    typeof target === 'string'
      ? scope.getByRole('combobox', { name: target, exact: true })
      : target;
  return combobox.locator(
    'xpath=ancestor-or-self::div[contains(concat(" ", normalize-space(@class), " "), " ant-select ")][1]',
  );
}

// A previous popup may still be visible during its exit animation.
export async function activeSelectDropdown(page: Page, input: Locator) {
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  await expect(input).toHaveAttribute('aria-controls', /\S+/);
  const listId = await input.getAttribute('aria-controls');
  const dropdown = page
    .locator('.ant-select-dropdown:visible:not(.ant-select-dropdown-hidden)')
    .filter({
      has: page.locator(`[id="${listId}"]`),
    });
  await expect(dropdown).toBeVisible();
  return dropdown;
}

/**
 * Selects a single option from an Antd 6 Select (supports search + exact option matching across Chrome & Firefox).
 */
export async function selectAntdOption(
  page: Page,
  selectOrLabel: Locator | string,
  optionLabel: string,
  options?: { search?: string; scope?: Page | Locator },
): Promise<void> {
  const scope = options?.scope ?? page;
  const select = resolveAntdSelect(scope, selectOrLabel);
  await expect(select).toBeVisible();
  const input = select.getByRole('combobox');
  await input.click();
  const dropdown = await activeSelectDropdown(page, input);
  const option = dropdown
    .locator('.ant-select-item-option-content')
    .and(dropdown.getByText(optionLabel, { exact: true }));
  // Antd search inputs may report editable inconsistently across browser engines.
  const readOnly = await input.evaluate((element) => (element as HTMLInputElement).readOnly);
  if (!readOnly) {
    await input.fill(options?.search ?? optionLabel);
  } else {
    // Endpoints and single-item lists need not change the active descendant.
    // Walk with real key events; never require a different active id as success.
    await input.press('Home');
    const visited = new Set<string>();
    for (let step = 0; step < 1000 && !(await option.isVisible()); step++) {
      await input.press('ArrowDown');
      const active = await input.getAttribute('aria-activedescendant');
      if (active && visited.has(active)) break;
      if (active) visited.add(active);
    }
  }
  await expect(option).toBeVisible();
  await expect(
    option.locator('xpath=ancestor-or-self::*[contains(@class,"ant-select-item-option")][1]'),
  ).not.toHaveAttribute('aria-disabled', 'true');
  await option.click();
  const multiple = await select.evaluate((el) => el.classList.contains('ant-select-multiple'));
  const value = multiple
    ? select.locator('.ant-select-selection-item').filter({ hasText: optionLabel })
    : select.locator('.ant-select-content');
  await expect(value).toHaveText(optionLabel);
  await expect(value).toBeVisible();
  if (!multiple) {
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await expect(dropdown).toBeHidden();
  }
}

/**
 * Clears an Antd 6 Select or MultiSelect using its clear icon or keyboard removal.
 */
export async function clearAntdSelect(
  page: Page,
  selectOrLabel: Locator | string,
  scope?: Page | Locator,
): Promise<void> {
  const select = resolveAntdSelect(scope ?? page, selectOrLabel);
  await expect(select).toBeVisible();
  await select.hover();
  const clearBtn = select.locator('.ant-select-clear');
  if ((await clearBtn.count()) > 0 && (await clearBtn.isVisible().catch(() => false))) {
    await clearBtn.click();
    return;
  }
  // Fallback for multi-select tags when clear button isn't rendered
  const removeIcons = select.locator('.ant-select-selection-item-remove');
  while ((await removeIcons.count()) > 0) {
    await removeIcons.first().click();
  }
}

/**
 * Selects one or more options in an Antd 6 MultiSelect (`mode="multiple"`), optionally clearing first.
 */
export async function selectAntdMultiOptions(
  page: Page,
  selectOrLabel: Locator | string,
  values: string[],
  options?: { clear?: boolean; scope?: Page | Locator },
): Promise<void> {
  const scope = options?.scope ?? page;
  const select = resolveAntdSelect(scope, selectOrLabel);
  await expect(select).toBeVisible();

  if (options?.clear) {
    await clearAntdSelect(page, select);
  }

  if (values.length === 0) {
    return;
  }

  await select.click();
  const searchInput = select.locator('input[role="combobox"]').first();

  for (const value of values) {
    if (await searchInput.isEditable().catch(() => false)) {
      await searchInput.fill(value);
    }
    const dropdown = page.locator('.ant-select-dropdown:visible').last();
    await expect(dropdown).toBeVisible();
    const byTitle = dropdown.getByTitle(value, { exact: true }).first();
    const target =
      (await byTitle.count()) > 0
        ? byTitle
        : dropdown.locator('.ant-select-item-option').filter({ hasText: value }).first();
    await expect(target).toBeVisible();
    const isSelected = await target.evaluate((el) =>
      el.classList.contains('ant-select-item-option-selected'),
    );
    if (!isSelected) {
      await target.click();
    }
  }

  await searchInput.press('Escape');
}

/**
 * Sets or clears an Antd 6 DatePicker or MonthPicker input (`YYYY-MM-DD` or `YYYY-MM`).
 */
export async function fillAntdDatePicker(page: Page, input: Locator, value: string): Promise<void> {
  await expect(input).toBeVisible();
  const picker = input.locator('xpath=ancestor::div[contains(@class,"ant-picker")][1]');

  if (value === '') {
    await picker.hover();
    const clearBtn = picker.locator('.ant-picker-clear');
    if ((await clearBtn.count()) > 0 && (await clearBtn.isVisible().catch(() => false))) {
      await clearBtn.click();
      return;
    }
    await input.click();
    await input.fill('');
    await input.press('Enter');
    return;
  }

  await input.click();
  await input.fill(value);
  await input.press('Enter');
  // Ensure popup closes cleanly if still visible
  const dropdown = page.locator('.ant-picker-dropdown:visible');
  if ((await dropdown.count()) > 0) {
    await input.press('Escape').catch(() => {});
  }
}

/**
 * Sets both start and end values of an Antd 6 DatePicker.RangePicker.
 */
export async function fillAntdRangePicker(
  page: Page,
  rangeContainer: Locator,
  startValue: string,
  endValue: string,
): Promise<void> {
  const inputs = rangeContainer.locator('input');
  await expect(inputs).toHaveCount(2);
  await rangeContainer.hover();
  const clearBtn = rangeContainer.locator('.ant-picker-clear');
  if ((await clearBtn.count()) > 0 && (await clearBtn.isVisible().catch(() => false))) {
    await clearBtn.click();
  }
  await inputs.nth(0).click();
  await inputs.nth(0).fill(startValue);
  await inputs.nth(0).press('Enter');
  await inputs.nth(1).click();
  await inputs.nth(1).fill(endValue);
  await inputs.nth(1).press('Enter');
  const dropdown = page.locator('.ant-picker-dropdown:visible');
  if ((await dropdown.count()) > 0) {
    await page.mouse.click(2, 2);
    await expect(dropdown).toHaveCount(0);
  }
}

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
 * Returns the primary `PersonalizedTable` Antd Table container on a ledger page.
 */
export function getLedgerTable(page: Page): Locator {
  return page.locator('.personalized-table-wrap .ant-table').first();
}

/**
 * Returns data rows in an Antd Table (excluding `.ant-table-measure-row` and empty placeholders).
 */
export function getAntdTableRows(scope: Page | Locator): Locator {
  return scope.locator('tbody tr.ant-table-row');
}

/**
 * Finds a single Antd Table data row containing the given text.
 */
export function getAntdTableRow(scope: Page | Locator, text: string | RegExp): Locator {
  return getAntdTableRows(scope).filter({ hasText: text }).first();
}

/**
 * Clicks an overflow action inside a `TableActionCell` Dropdown (`...`).
 */
export async function clickTableOverflowAction(
  page: Page,
  row: Locator,
  actionLabel: string,
  moreAriaLabel = '更多操作',
): Promise<void> {
  await row.getByRole('button', { name: moreAriaLabel, exact: true }).click();
  const menu = page.locator('.ant-dropdown:visible .ant-dropdown-menu').last();
  await expect(menu).toBeVisible();
  await menu.locator('.ant-dropdown-menu-item').filter({ hasText: actionLabel }).first().click();
}

/**
 * Opens the `PersonalizedTable` ColumnSettingsPopover and returns its visible `.ant-popover` locator.
 */
export async function openColumnSettingsPopover(page: Page): Promise<Locator> {
  const trigger = page.getByRole('button', { name: '列设置', exact: true });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  const popover = page
    .locator('.ant-popover:visible')
    .filter({ has: page.locator('.ant-popover-title', { hasText: '列设置' }) })
    .last();
  await expect(popover).toBeVisible();
  return popover;
}

/**
 * Uploads file(s) into an Antd `Upload` or `Upload.Dragger` container.
 */
export async function setAntdUploadFiles(
  scope: Page | Locator,
  files: UploadPayload,
): Promise<void> {
  const input = scope.locator('.ant-upload input[type="file"]').first();
  await expect(input).toBeAttached();
  await input.setInputFiles(files);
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

export async function selectLocalActor(page: Page, actorId: string) {
  const picker = page.getByTestId('actor-picker');
  await expect(picker).toBeVisible();
  await picker.getByRole('combobox', { name: '账号', exact: true }).click();
  await page.getByTestId(`actor-${actorId}`).click();
}

export async function accountAction(page: Page, action: '切换测试账号' | '退出登录' | '账号设置') {
  await page.getByTestId('app-account-menu').click();
  const item = page.getByRole('menuitem', { name: action, exact: true });
  await expect(item).toBeVisible();
  if (action === '退出登录') {
    await expect(page.getByText('切换测试账号', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('app-switch-actor-btn')).toHaveCount(0);
    await expect(page.getByTestId('actor-picker')).toHaveCount(0);
  }
  await item.click();
}

export function importSelection(control: Locator) {
  return control.locator('xpath=ancestor-or-self::*[@data-import-value][1]');
}

export async function chooseImportOption(page: Page, control: Locator, label: string) {
  await selectAntdOption(
    page,
    control.locator(
      'xpath=ancestor-or-self::div[contains(concat(" ",normalize-space(@class)," ")," ant-select ")][1]',
    ),
    label,
  );
}
