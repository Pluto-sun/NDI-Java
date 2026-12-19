import { expect, type Locator, type Page } from '@playwright/test';
import { assertDesktopLayoutHealth } from '../antd-helpers';

export async function expectRule(page: Page | Locator, label: string, text: string) {
  const trigger = page.getByRole('button', { name: label, exact: true });
  await expect(trigger).toBeVisible();
  await trigger.hover();
  const root = 'page' in page ? page.page() : page;
  const tooltip = root.locator('.ant-tooltip:visible, [role="tooltip"]:visible').filter({
    hasText: text,
  });
  await expect(tooltip.first()).toBeVisible();
  await root.mouse.move(0, 0);
}

export async function expectDescription(scope: Page | Locator, label: string, value?: string) {
  const antdLabel = scope
    .locator('.ant-descriptions-item-label')
    .filter({ hasText: label })
    .first();
  const term = scope.locator('dl.facts, dl.revenue-detail').getByText(label, { exact: true });
  await expect(antdLabel.or(term).first()).toBeVisible();
  if (await antdLabel.isVisible()) {
    await expect(antdLabel).toBeVisible();
    const content = antdLabel.locator('xpath=following-sibling::*[1]');
    if (value !== undefined) await expect(content).toContainText(value);
    else await expect(content).not.toHaveText('');
    return;
  }

  const field = term.locator('..');
  const grid = field.locator('..');
  await expect(term).toBeVisible();
  await expect(grid).toHaveCSS('border-top-width', '1px');
  await expect(term).toHaveCSS('border-right-width', '1px');
  await expect(term).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const content = field.locator('dd');
  if (value !== undefined) await expect(content).toHaveText(value);
  await expect(content).not.toHaveText('');
  const geometry = await grid.evaluate((el) => ({
    columns: getComputedStyle(el).gridTemplateColumns.split(' ').length,
    overflow: [el, ...el.querySelectorAll('dd')].some((n) => n.scrollWidth > n.clientWidth + 1),
  }));
  expect([2, 3]).toContain(geometry.columns);
  expect(geometry.overflow).toBe(false);
  expect(
    await field.evaluate((el) => {
      const [key, val] = el.children;
      return (
        el.clientWidth >= (el.parentElement?.clientWidth ?? Infinity) - 1 &&
        key.getBoundingClientRect().right <= val.getBoundingClientRect().left + 1
      );
    }),
  ).toBe(true);
}

export async function expectLedgerLayout(page: Page) {
  await expect(page.locator('.ant-table').first()).toBeVisible();
  await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '查询', exact: true })).toBeVisible();
  await assertDesktopLayoutHealth(page);
}

export async function expectFlow(filters: Locator) {
  await expect(filters).toBeVisible();
  const isAntdForm = await filters.evaluate((el) => el.classList.contains('ant-form'));
  if (isAntdForm) {
    const query = filters.getByRole('button', { name: '查询', exact: true });
    const reset = filters.getByRole('button', { name: /^重置(筛选)?$/ });
    await expect(query).toBeVisible();
    await expect(reset).toBeVisible();
    const [qBox, rBox] = await Promise.all([query.boundingBox(), reset.boundingBox()]);
    expect(qBox).not.toBeNull();
    expect(rBox).not.toBeNull();
    expect(Math.abs(qBox!.y - rBox!.y)).toBeLessThanOrEqual(4);
    return;
  }

  await expect(filters.locator(':scope > :last-child')).toHaveClass(/filter-actions/);
  const layout = await filters.evaluate((el) => {
    const css = getComputedStyle(el);
    const start = el.getBoundingClientRect().left + el.clientLeft + parseFloat(css.paddingLeft);
    const end = start + el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const boxes = Array.from(el.children)
      .filter(
        (n) => getComputedStyle(n).position !== 'absolute' && n.getBoundingClientRect().width > 1,
      )
      .map((n) => {
        const { left, right, bottom, width } = n.getBoundingClientRect();
        return { left, right, bottom, width };
      });
    return { start, end, gap: parseFloat(css.columnGap), boxes };
  });
  const { start, end, gap, boxes } = layout;
  expect(boxes.length).toBeGreaterThan(1);
  for (const [index, box] of boxes.entries()) {
    const prev = boxes[index - 1];
    const wrap = prev && prev.right + gap + box.width > end + 0.5;
    expect(Math.abs(box.left - (!prev || wrap ? start : prev.right + gap))).toBeLessThan(1);
    if (!prev) continue;
    if (wrap) expect(box.bottom).toBeGreaterThan(prev.bottom);
    else expect(Math.abs(box.bottom - prev.bottom)).toBeLessThan(1);
  }
}
