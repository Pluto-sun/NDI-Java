import { expect, test } from '@playwright/test';
import {
  assertDesktopLayoutHealth,
  attachAntdConsoleGuard,
  closeAllOverlays,
  getAntdTableRows,
  getLedgerTable,
  openColumnSettingsPopover,
  selectAntdMultiOptions,
} from './antd-helpers';
import { chooseActor, ids } from './support/projects';

const DESKTOP_VIEWPORTS = [
  { name: '1440x1000', width: 1440, height: 1000 },
  { name: '1440x850', width: 1440, height: 850 },
  { name: '1280x720', width: 1280, height: 720 },
] as const;

const PACK1_ROUTES = [
  { path: '/projects', testId: 'formal-projects-page', filterTestId: null },
  { path: '/opportunities', testId: 'projects-page', filterTestId: 'projects-filter-form' },
  { path: '/revenue', testId: 'revenue-page', filterTestId: 'revenue-filter-form' },
  { path: '/revenue/organizations', testId: 'revenue-organizations-page', filterTestId: null },
  { path: '/scheduling', testId: 'production-page', filterTestId: 'production-filter-form' },
] as const;

test('Pack 1 三视口布局健康、抽屉/弹窗/弹层交互正常且零 Antd 6 废弃警告', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const guard = attachAntdConsoleGuard(page);

  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expect(page.getByTestId('app-sidebar')).toBeVisible();
  await expect(page.getByTestId('app-header')).toBeVisible();
  await page.getByRole('button', { name: '折叠侧栏', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '展开侧栏', exact: true })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.goto('/revenue');
  await expect(page.getByRole('button', { name: '展开侧栏', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '展开侧栏', exact: true }).click();

  for (const vp of DESKTOP_VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });

    for (const route of PACK1_ROUTES) {
      await page.goto(route.path);
      await expect(page.getByTestId(route.testId)).toBeVisible();
      await expect(page.locator('.ant-table').first()).toBeVisible();
      await assertDesktopLayoutHealth(page);

      // Verify Antd Select & DatePicker popup interactivity on /opportunities at 1280x720
      if (vp.name === '1280x720' && route.path === '/opportunities' && route.filterTestId) {
        const filters = page.getByTestId(route.filterTestId);
        await selectAntdMultiOptions(page, '当前阶段', ['方案交流'], { scope: filters });
        await filters.getByRole('button', { name: '展开', exact: true }).click();
        const rangeInput = filters.locator('.ant-picker-range input').first();
        await rangeInput.click();
        await expect(page.locator('.ant-picker-dropdown:visible')).toBeVisible();
        await rangeInput.press('Escape');

        // Verify ColumnSettingsPopover opens and closes cleanly
        const popover = await openColumnSettingsPopover(page);
        await popover.getByRole('button', { name: '取消', exact: true }).click();

        // Verify Export AppModal footer reachability
        await page.getByRole('button', { name: '按当前条件导出 CSV', exact: true }).click();
        await expect(page.locator('.ant-modal-wrap:visible [role="dialog"]')).toBeVisible();
        await assertDesktopLayoutHealth(page, { checkPagination: false });
        await closeAllOverlays(page);
      }

      // Verify DetailDrawer opens cleanly and footer/content stays healthy on /opportunities at 1440x850
      if (vp.name === '1440x850' && route.path === '/opportunities') {
        const firstRow = getAntdTableRows(getLedgerTable(page)).first();
        if ((await firstRow.count()) > 0) {
          await firstRow.getByRole('button', { name: '详情', exact: true }).click();
          await expect(page.getByTestId('project-detail-drawer')).toBeVisible();
          await assertDesktopLayoutHealth(page, { checkPagination: false });
          await page.screenshot({
            path: testInfo.outputPath(`projects-drawer-${vp.name}.png`),
          });
          await closeAllOverlays(page);
        }
      }
    }
  }

  // Verify AppModal on /revenue/organizations at 1440x850
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('/revenue/organizations');
  await expect(page.getByTestId('revenue-organizations-page')).toBeVisible();
  const addOrgBtn = page.getByRole('button', { name: /新增|添加/ }).first();
  if ((await addOrgBtn.count()) > 0 && (await addOrgBtn.isVisible())) {
    await addOrgBtn.click();
    await expect(page.getByTestId('revenue-organization-modal')).toBeVisible();
    await assertDesktopLayoutHealth(page, {
      checkPagination: false,
      checkFixedRightActions: false,
    });
    await closeAllOverlays(page);
  }

  guard.assertClean();
});

test('Pack 2/3 未迁移代表页面过渡兼容冒烟正常且零页面报错', async ({ page }, testInfo) => {
  const guard = attachAntdConsoleGuard(page);

  await page.goto('/workbench');
  await chooseActor(page, ids.admin);

  const legacyRoutes: Array<{ path: string; heading: string; interact?: () => Promise<void> }> = [
    {
      path: '/workbench',
      heading: '商机驾驶舱',
      interact: async () => {
        const refresh = page.getByRole('button', { name: '刷新驾驶舱', exact: true });
        await expect(refresh).toBeEnabled();
        await refresh.click();
      },
    },
    {
      path: '/capability/gewu-devices',
      heading: '已部署格物项目明细',
      interact: async () => {
        await expect(page.locator('.ant-table').first()).toBeVisible();
        await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeEnabled();
      },
    },
    {
      path: '/approvals',
      heading: '审批待办',
      interact: async () => {
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      },
    },
    {
      path: '/admin/accounts',
      heading: '账号与组织',
      interact: async () => {
        const createBtn = page.getByRole('button', { name: /^(?:plus )?新建账号$/ });
        await expect(createBtn).toBeVisible();
        await createBtn.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await closeAllOverlays(page);
      },
    },
  ];

  for (const route of legacyRoutes) {
    await page.goto(route.path);
    await expect(page.getByRole('heading', { name: route.heading, level: 1 })).toBeVisible();
    if (route.interact) {
      await route.interact();
    }
    await assertDesktopLayoutHealth(page, {
      checkPagination: false,
      checkFixedRightActions: false,
    });
  }

  expect(guard.getPageErrors(), `Page errors: ${guard.getPageErrors().join('\n')}`).toEqual([]);
  expect(guard.getReactErrors(), `React errors: ${guard.getReactErrors().join('\n')}`).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('pack23-smoke-final.png') });
});
