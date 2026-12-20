import { getAntdFormItem } from './antd-helpers';
import { expect, test } from '@playwright/test';
import { chooseActor, ids } from './support/projects';

test('项目创建卡片对齐，主要操作和返回按钮统一，列表提供创建入口、侧栏移除创建入口', async ({
  page,
}, info) => {
  await page.goto('/projects');
  await chooseActor(page, ids.reporter);
  const nav = page.getByRole('navigation', { name: '模块导航' });
  await expect(nav.getByRole('link', { name: '项目创建', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: /^(?:plus )?新建项目$/ }).click();
  const main = page.getByRole('dialog', { name: /^新建项目/ });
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
    getAntdFormItem(basics, '项目负责人').locator('textarea'),
    getAntdFormItem(basics, '签约主体').locator('.ant-select'),
  ]) {
    const box = (await field.boundingBox())!;
    const modal = (await main.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(modal.x);
    expect(box.x + box.width).toBeLessThanOrEqual(modal.x + modal.width);
  }

  const create = basics.getByRole('button', { name: '创建项目' });
  const save = basics.getByRole('button', { name: '保存草稿' });
  const back = main.getByRole('button', { name: '关闭新建项目', exact: true });
  await expect(create).toHaveCSS('background-color', 'rgb(214, 31, 38)');
  await expect(save).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  for (const action of [create, save]) await expect(action).toHaveCSS('height', '32px');
  await expect(back).toBeInViewport();
  await page.screenshot({ path: info.outputPath('project-create.png'), fullPage: true });
  await back.click();
  await expect(page).toHaveURL('/projects');
});

const routes = [
  '/workbench',
  '/workbench/revenue',
  '/workbench/scheduling',
  '/workbench/capability',
  '/projects',
  '/projects/new',
  '/projects/import',
  '/revenue',
  '/revenue/new',
  '/revenue/import',
  '/scheduling',
  '/scheduling/new',
  '/scheduling/import',
  '/capability/gewu',
  '/capability/gewu/import',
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
    const independent = ['/workbench/revenue', '/workbench/scheduling'].includes(route);
    const content = independent
      ? page.getByTestId('cockpit')
      : (await page.getByRole('dialog').count())
        ? page.getByRole('dialog').last()
        : page.locator('#main-content');
    await expect(
      independent ? content.getByRole('heading', { level: 1 }) : page.locator('.topbar h1'),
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
