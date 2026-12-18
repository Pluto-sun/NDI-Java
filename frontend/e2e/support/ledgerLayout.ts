import { expect, type Locator, type Page } from '@playwright/test';

export async function expectRule(page: Page | Locator, label: string, text: string) {
  const trigger = page.getByRole('button', { name: label, exact: true });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.focus();
  await expect(page.getByRole('tooltip').filter({ hasText: text })).toBeVisible();
  await expect(trigger).toHaveAccessibleDescription(new RegExp(text));
  await trigger.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();
}

export async function expectDescription(scope: Page | Locator, label: string, value?: string) {
  const term = scope.locator('dl.facts, dl.revenue-detail').getByText(label, { exact: true });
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

async function expectOneRow(group: Locator, controls: Locator) {
  const bounds = await group.boundingBox();
  if (!bounds) throw new Error('操作栏未显示');
  const boxes = await controls.evaluateAll((nodes) =>
    nodes.map((n) => {
      const { left, right, top, height } = n.getBoundingClientRect();
      return { left, right, top, height };
    }),
  );
  expect(boxes.length).toBeGreaterThan(1);
  for (const [i, box] of boxes.entries()) {
    expect(box.left).toBeGreaterThanOrEqual(i ? boxes[i - 1].right - 1 : bounds.x - 1);
    expect(box.right).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
    expect(
      Math.abs(box.top + box.height / 2 - boxes[0].top - boxes[0].height / 2),
    ).toBeLessThanOrEqual(2);
  }
}

export async function expectLedgerLayout(page: Page) {
  const ledger = page.locator('.ledger-list-page');
  const top = ledger.locator(':scope > .page-heading');
  const buttons = top.locator(':is(button,a):visible');
  await expect(top.locator('.primary-button:visible')).toHaveCount(1);
  await expect(buttons.last()).toHaveClass(/primary-button/);
  await expectOneRow(top, buttons);
  const rightInset = await buttons.last().evaluate((el) => {
    const bar = el.closest('.page-heading');
    return bar ? bar.getBoundingClientRect().right - el.getBoundingClientRect().right : Infinity;
  });
  expect(rightInset).toBeLessThanOrEqual(2);
  await expect(top.locator(':scope > p')).toHaveCount(0);
  const heading = ledger.locator('.column-table-heading');
  await expect(heading.locator('h2')).toHaveText(/.+共\s*\d+\s*(条|个项目)/);
  await expect(heading.getByRole('button')).toHaveText(['批量删除', /^排序：/, '列设置']);
  await expectOneRow(heading, heading.locator('h2,button'));
  const filters = ledger.locator('.filter-bar');
  await expect(filters).toHaveCSS('display', 'flex');
  await expect(filters.locator('.filter-actions button')).toHaveText(['查询', /^重置(筛选)?$/]);
  await expect(ledger.locator('.ledger-table-scroll')).toBeVisible();
  expect(
    await ledger.locator('.ledger-table-scroll').evaluate((el) => el.clientHeight),
  ).toBeGreaterThanOrEqual(300);
  if (
    page.viewportSize()?.height === 850 &&
    page.viewportSize()?.width === 1440 &&
    ['/projects', '/revenue', '/scheduling'].includes(new URL(page.url()).pathname)
  ) {
    expect(
      await heading.locator('..').evaluate((el) => el.getBoundingClientRect().height),
    ).toBeGreaterThanOrEqual(480);
    expect(
      await ledger.locator('.ledger-table-scroll').evaluate((el) => el.clientHeight),
    ).toBeGreaterThanOrEqual(320);
  }
  await expectFlow(filters);
}

export async function expectFlow(filters: Locator) {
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
