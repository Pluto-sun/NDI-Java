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
  await row
    .getByTestId('table-action-more')
    .and(row.getByRole('button', { name: moreAriaLabel, exact: true }))
    .click();
  const menu = page
    .getByRole('menu')
    .filter({ has: page.getByRole('menuitem', { name: actionLabel, exact: true }) })
    .filter({ visible: true });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: actionLabel, exact: true }).click();
}

/**
 * Opens the `PersonalizedTable` ColumnSettingsPopover and returns its visible `.ant-popover` locator.
 */
export async function openColumnSettingsPopover(page: Page): Promise<Locator> {
  const trigger = page
    .getByTestId('column-settings-trigger')
    .and(page.getByRole('button', { name: '列设置', exact: true }));
  await expect(trigger).toBeEnabled();
  await trigger.click();
  const popover = page
    .locator('.ant-popover:visible')
    .filter({ has: page.locator('.ant-popover-title', { hasText: '列设置' }) })
    .filter({ has: page.getByTestId('column-settings-popover') });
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

export * from './support/antd-select';
export * from './support/antd-overlays';
export * from './support/antd-layout';
