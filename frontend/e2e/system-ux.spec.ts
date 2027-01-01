import { expect, test, type Page } from '@playwright/test';
import { chooseActor, ids } from './support/projects';
import { installNationalBoundary } from './support/workbench';
import { accountAction } from './antd-helpers';

async function drag(page: Page, delta: number) {
  const grip = page.getByTestId('table-column-resize').first();
  await expect(grip).toBeVisible();
  await grip.scrollIntoViewIfNeeded();
  const rect = await grip.boundingBox();
  if (!rect) throw new Error('未找到表头边缘');
  const initial = page.url();
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + delta, y, { steps: 6 });
  await page.mouse.up();
  await expect(page).toHaveURL(initial);
}

for (const route of [
  '/projects',
  '/opportunities',
  '/revenue',
  '/scheduling',
  '/benchmarks',
  ...['gewu-devices', 'wangwu', 'agents-live', 'agents-development', 'agent-reviews'].map(
    (k) => '/capability/' + k,
  ),
  '/admin/accounts',
  '/approvals',
  '/notifications',
  '/admin/feedback',
]) {
  test('表头拖动不排序、重载保持与恢复默认 ' + route, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 850 });
    await page.goto('/projects');
    await chooseActor(page, ids.admin);
    await page.goto(route);
    const settings = page.getByTestId('column-settings-trigger');
    const management =
      route.startsWith('/admin/') || route === '/approvals' || route === '/notifications';
    if (!management) await expect(settings).toBeEnabled();
    const grip = page.getByTestId('table-column-resize').first();
    const width = () => grip.evaluate((el) => el.closest('th')!.getBoundingClientRect().width);
    await expect(grip).toBeVisible();
    const before = await width();
    await drag(page, before > 400 ? -100 : 100);
    await expect.poll(async () => Math.abs((await width()) - before)).toBeGreaterThan(5);
    const resized = await width();
    await page.reload();
    await expect(grip).toBeVisible();
    await expect.poll(width).toBeCloseTo(resized, 0);
    if (management) await page.getByTestId('table-width-reset').click();
    else {
      await settings.click();
      await page.getByTestId('column-settings-reset').click();
      await page.getByTestId('column-settings-apply').click();
    }
    await expect.poll(width).toBeCloseTo(before, 0);
    if (route === '/benchmarks') {
      await expect(page.getByRole('button', { name: '导出', exact: true })).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('link', { name: /导入/ })).toHaveCount(0);
    }
  });
}

test('业务页和消息徽标停留及切窗不请求，重新进入刷新', async ({ page }) => {
  await page.clock.install();
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  const reads: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (['/api/v1/production/plans', '/api/v1/projects/notification-counts'].includes(path))
      reads.push(path);
  });
  await page.goto('/scheduling');
  const bell = page.getByTestId('topbar-message-open');
  await expect(bell).toHaveAccessibleName(/^消息与审批，共/);
  await expect(page.getByTestId('column-settings-trigger')).toBeEnabled();
  await expect(page.getByRole('button', { name: '刷新列表', exact: true })).toHaveCount(0);
  for (const [button, title] of [
    [bell, '消息与审批'],
    [page.getByTestId('feedback-box-open'), '意见箱'],
  ] as const) {
    await expect(button).toContainText(title);
    await expect(button.locator('svg').first()).toHaveCSS('font-size', '16px');
    await expect(button).toHaveCSS(
      'font-size',
      await page.getByTestId('app-account-menu').evaluate((el) => getComputedStyle(el).fontSize),
    );
  }
  expect(new Set(reads).size).toBe(2);
  const initial = reads.length;
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(61000);
  expect(reads).toHaveLength(initial);
  await page.reload();
  await expect.poll(() => new Set(reads.slice(initial)).size).toBe(2);
});

for (const [kind, path] of [
  ['revenue', '/api/v1/revenue/cockpit/annual-overview'],
  ['scheduling', '/api/v1/production/plans/scheduling-overview'],
  ['wangwu', '/api/v1/capability/wangwu-cockpit'],
]) {
  test('驾驶舱半小时刷新、手动刷新与离开释放 ' + kind, async ({ page, context }) => {
    await installNationalBoundary(context);
    await page.goto('/projects');
    await chooseActor(page, ids.admin);
    await page.clock.install();
    let calls = 0;
    page.on('request', (r) => {
      if (new URL(r.url()).pathname === path) calls++;
    });
    await page.goto('/workbench/' + kind);
    const button = page.getByTestId(kind + '-cockpit-refresh');
    await expect(button).toBeEnabled();
    const start = calls;
    expect(start).toBeGreaterThan(0);
    await page.clock.fastForward(29 * 60000);
    expect(calls).toBe(start);
    await page.clock.fastForward(60000);
    await expect.poll(() => calls).toBe(start + 1);
    await button.click();
    await expect.poll(() => calls).toBe(start + 2);
    await page.goto('/projects');
    await page.clock.fastForward(1800000);
    expect(calls).toBe(start + 2);
  });
}

test('账号切换隔离个人列宽并限制最小值', async ({ page }) => {
  await page.goto('/revenue');
  await chooseActor(page, ids.admin);
  const ready = page.getByTestId('column-settings-trigger');
  await expect(ready).toBeEnabled();
  const grip = page.getByTestId('table-column-resize').first();
  const field = await grip.getAttribute('data-field');
  const width = () => grip.evaluate((el) => el.closest('th')!.getBoundingClientRect().width);
  // 越过最小宽度，同时保持 Firefox 的释放点在视口内。
  await drag(page, -100);
  await expect.poll(width).toBeCloseTo(72, 0);
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.reporter);
  await page.goto('/revenue');
  await expect(ready).toBeEnabled();
  await expect(grip).toHaveAttribute('data-field', field!);
  expect(await width()).toBeGreaterThan(72);
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/revenue');
  await expect(ready).toBeEnabled();
  await expect.poll(width).toBeCloseTo(72, 0);
});
test('提交中遮罩保护，失败可恢复，干净抽屉点击遮罩退出', async ({ page }) => {
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  const open = page.getByTestId('feedback-box-open');
  const input = page.getByTestId('feedback-content-input');
  await open.click();
  await expect(input).toBeVisible();
  await page.mouse.click(6, 120);
  await expect(input).toBeHidden();
  await open.click();
  await input.fill('遮罩提交中保护验收');
  let resume!: () => void;
  const hold = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/api/v1/feedback', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await hold;
    await route.fulfill({ status: 503, json: { message: '稍后再试' } });
  });
  const submitted = page.waitForRequest(
    (r) => r.url().endsWith('/api/v1/feedback') && r.method() === 'POST',
  );
  await page.getByTestId('feedback-submit-btn').click();
  await submitted;
  try {
    await page.mouse.click(6, 120);
    await expect(input).toHaveValue('遮罩提交中保护验收');
    await expect(page.getByRole('button', { name: '放弃修改' })).toHaveCount(0);
  } finally {
    resume();
  }
  await expect(page.getByTestId('feedback-submit-btn')).toBeEnabled();
  await expect(input).toHaveValue('遮罩提交中保护验收');
});
