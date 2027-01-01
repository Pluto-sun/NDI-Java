import { getAntdFormItem } from './antd-helpers';
import { expect, test } from '@playwright/test';
import { chooseActor, ids } from './support/projects';

test('项目创建卡片对齐，主要操作和返回按钮统一，列表提供创建入口、侧栏移除创建入口', async ({
  page,
}, info) => {
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  const nav = page.getByRole('navigation', { name: '模块导航' });
  await expect(nav.getByRole('link', { name: /^(商机创建|新建商机|项目创建)$/ })).toHaveCount(0);
  await page.getByRole('link', { name: /^(?:plus )?新建商机$/ }).click();
  const main = page.getByRole('dialog', { name: /^新建商机/ });
  const drafts = main
    .locator('[aria-labelledby=project-drafts-title]')
    .filter({ hasText: '我的项目草稿' });
  const basics = main.getByRole('form', { name: '基本信息' });
  await expect(drafts).toBeVisible();
  await expect(basics).toBeVisible();
  const boxes = await Promise.all([drafts.boundingBox(), basics.boundingBox()]);
  expect(boxes[0]!.x).toBe(boxes[1]!.x);
  expect(boxes[0]!.width).toBe(boxes[1]!.width);
  for (const field of [
    getAntdFormItem(basics, '商机负责人').locator('textarea'),
    getAntdFormItem(basics, '签约主体').locator('.ant-select'),
  ]) {
    const box = (await field.boundingBox())!;
    const modal = (await main.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(modal.x);
    expect(box.x + box.width).toBeLessThanOrEqual(modal.x + modal.width);
  }

  const create = main.getByRole('button', { name: '创建商机' });
  const save = main.getByRole('button', { name: '保存草稿' });
  const back = main.getByRole('button', { name: '关闭新建商机', exact: true });
  await expect(create).toHaveCSS('background-color', 'rgb(214, 31, 38)');
  await expect(save).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  for (const action of [create, save]) await expect(action).toHaveCSS('height', '32px');
  await expect(back).toBeInViewport();
  await page.screenshot({ path: info.outputPath('project-create.png'), fullPage: true });
  await back.click();
  await expect(page).toHaveURL('/opportunities');
});

const routes = [
  '/workbench',
  '/workbench/revenue',
  '/workbench/scheduling',
  '/workbench/wangwu',
  '/workbench/capability',
  '/opportunities',
  '/opportunities/new',
  '/opportunities/import',
  '/projects',
  '/projects/new',
  '/projects/import',
  '/revenue',
  '/revenue/new',
  '/revenue/import',
  '/scheduling',
  '/scheduling/new',
  '/scheduling/import',
  '/capability/gewu-devices',
  '/capability/gewu-devices/import',
  '/capability/wangwu',
  '/capability/wangwu/import',
  '/capability/agents-live',
  '/capability/agents-live/import',
  '/capability/agents-development',
  '/capability/agents-development/import',
  '/approvals',
  '/notifications',
  '/account',
  '/admin/accounts',
  '/admin/reviewer-provinces',
  '/admin/inactivity',
  '/admin/backups',
  '/admin/operation-logs',
  '/admin/feedback',
  '/admin/historical-snapshots',
  '/admin/historical-snapshots/import',
];

test('各模块常用页面在桌面与窄屏保持内容宽度', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const route of routes) {
    await page.goto(route);
    const independent = [
      '/workbench',
      '/workbench/revenue',
      '/workbench/scheduling',
      '/workbench/wangwu',
    ].includes(route);
    const content = independent
      ? page.getByTestId('cockpit')
      : (await page.getByRole('dialog').count())
        ? page.getByRole('dialog').last()
        : page.locator('#main-content');
    await expect(
      independent
        ? page.getByRole('main').getByRole('heading', { level: 1 })
        : page.locator('.topbar h1'),
      route,
    ).toBeVisible();
    await expect(content, route).not.toBeEmpty();
    await expect(content.getByText('正在加载…', { exact: true }), route).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
        message: route,
      })
      .toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});
