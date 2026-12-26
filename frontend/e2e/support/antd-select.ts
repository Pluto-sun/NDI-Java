import { expect, type Locator, type Page } from '@playwright/test';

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
  const searchInput = select.getByRole('combobox');

  for (const value of values) {
    if (await searchInput.isEditable().catch(() => false)) {
      await searchInput.fill(value);
    }
    const dropdown = await activeSelectDropdown(page, searchInput);
    const byTitle = dropdown.getByTitle(value, { exact: true }).first();
    const target =
      (await byTitle.count()) > 0
        ? byTitle
        : dropdown
            .locator('.ant-select-item-option')
            .filter({ has: page.getByText(value, { exact: true }) });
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

export function importSelection(control: Locator) {
  return control.locator('xpath=ancestor-or-self::*[@data-import-value][1]');
}

export async function chooseImportOption(page: Page, control: Locator, label: string) {
  await selectAntdOption(page, control, label);
}
