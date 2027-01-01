import { expandSidebarGroup } from './antd-helpers';
import { test, expect } from '@playwright/test';
import {
  assertDesktopLayoutHealth,
  attachAntdConsoleGuard,
  selectAntdOption,
} from './antd-helpers';
import { chooseActor, ids } from './support/projects';

test('管理员七个模块与顶栏消息、多级菜单、占位页及个人中心可用', async ({ page }, testInfo) => {
  const guard = attachAntdConsoleGuard(page);
  await page.goto('/');
  await expect(page.getByRole('img', { name: '联通格物', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('联通格物 · 运营管理平台');
  await chooseActor(page, ids.admin);

  const nav = page.getByTestId('app-nav-menu');
  await expect(nav).toBeVisible();
  await expect(nav.locator('.ant-menu-submenu-title')).toHaveCount(7);
  for (const title of [
    '驾驶舱',
    '项目管理',
    '计收管理',
    '排产管理',
    '能力指标管理',
    '系统管理',
    '个人中心',
  ]) {
    await expect(nav.locator('.ant-menu-submenu-title').filter({ hasText: title })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: /^消息与审批，共/ })).toBeVisible();

  await expect(page).toHaveURL(/\/projects$/);
  await expect(nav.getByRole('link', { name: '商机列表', exact: true })).toHaveAttribute(
    'href',
    '/opportunities',
  );
  const opened = nav.locator('.ant-menu-submenu-open > .ant-menu-submenu-title');
  await expect(opened).toHaveText(['项目管理']);
  await opened.click();
  await expect(opened).toHaveCount(0);
  for (const group of ['计收管理', '排产管理', '能力指标管理', '个人中心'])
    await expandSidebarGroup(page, group);
  await expect(nav.locator('a[href^="/capability/"]')).toHaveText([
    '已部署格物项目明细',
    '万悟部署情况',
    '已上线智能体指标追踪',
    '开发中智能体指标追踪',
    '智能体评审结果',
  ]);
  for (const [link, title] of [
    ['计收列表', '计收列表'],
    ['排产计划', '排产计划'],
    ['已部署格物项目明细', '已部署格物项目明细'],
    ['万悟部署情况', '万悟部署情况'],
    ['已上线智能体指标追踪', '已上线智能体指标追踪'],
    ['开发中智能体指标追踪', '开发中智能体指标追踪'],
    ['智能体评审结果', '智能体评审结果'],
  ]) {
    await nav.getByRole('link', { name: link, exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
  }

  await nav.getByRole('link', { name: '个人设置', exact: true }).click();
  await expect(page.getByLabel('姓名', { exact: true })).toBeVisible();
  await page.getByLabel('姓名', { exact: true }).fill(`导航管理员${testInfo.project.name}`);
  await page.getByRole('button', { name: '保存资料', exact: true }).click();
  await expect(page.getByText('个人资料已保存。', { exact: true })).toBeVisible();
  await expect(page.getByTestId('app-header')).toContainText(`导航管理员${testInfo.project.name}`);

  await nav.getByRole('link', { name: '接口人范围', exact: true }).click();
  await expect(page.getByRole('heading', { name: '接口人范围', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '配置', exact: true }).first().click();
  await expect(page.getByRole('checkbox', { name: /^北京市/ }).first()).toBeVisible();
  const provinceSearch = page.getByRole('textbox', { name: /^搜索省份/ });
  await provinceSearch.fill('山');
  await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(2);
  await provinceSearch.clear();
  await expect(page.getByRole('checkbox', { name: /^新疆维吾尔自治区/ }).first()).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^台湾省/ }).first()).toBeVisible();
  await page
    .getByRole('dialog', { name: '配置接口人范围' })
    .getByRole('button', { name: '关闭', exact: true })
    .click();

  await nav.getByRole('link', { name: '账号与组织', exact: true }).click();
  const trigger = page.getByRole('button', { name: /^(?:plus )?新建账号$/ });
  await trigger.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '新增地市', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '新增省分', exact: true })).toHaveCount(0);

  await trigger.click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  await selectAntdOption(
    page,
    modal.locator('label', { hasText: '所属省分' }).locator('.ant-select'),
    '北京市',
  );
  await page.screenshot({ path: testInfo.outputPath('themed-select-modal.png'), fullPage: false });
  await expect(modal.locator('.ant-select').filter({ hasText: '北京市' }).first()).toBeVisible();
  await modal.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '放弃修改', exact: true }).click();
  await expect(modal).toBeHidden();

  await expect(opened).toHaveCount(4);
  await expandSidebarGroup(page, '驾驶舱');
  const opening = page.waitForEvent('popup');
  await nav.getByRole('link', { name: '商机驾驶舱', exact: true }).click();
  const cockpit = await opening;
  const cockpitGuard = attachAntdConsoleGuard(cockpit);
  await expect(cockpit.getByRole('button', { name: '刷新驾驶舱', exact: true })).toBeEnabled();
  await expect(cockpit.getByTestId('dashboard-kpi')).toHaveCount(4);
  await expect(
    cockpit.getByTestId('dashboard-kpi').first().getByTestId('reading').first(),
  ).toBeVisible();
  await expect(cockpit.locator('.dev-banner')).toHaveCount(0);
  await assertDesktopLayoutHealth(cockpit, {
    checkPagination: false,
    checkFixedRightActions: false,
    checkOverlayFooter: false,
  });
  guard.assertClean();
  cockpitGuard.assertClean();
  await cockpit.screenshot({ path: testInfo.outputPath('module-navigation.png'), fullPage: true });
});

test('地市填报人能力菜单保留已授权子序列，评审直达仍受限', async ({ page }) => {
  await page.goto('/capability/gewu-devices');
  await chooseActor(page, ids.reporter);
  const links = page.getByTestId('app-nav-menu').locator('a[href^="/capability/"]');
  await expect(links).toHaveText([
    '已部署格物项目明细',
    '万悟部署情况',
    '已上线智能体指标追踪',
    '开发中智能体指标追踪',
  ]);
  await page.goto('/capability/agent-reviews');
  await expect(page.getByTestId('app-nav-menu')).toBeVisible();
  await expect(page).not.toHaveURL(/\/capability\/agent-reviews$/);
});
