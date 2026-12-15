import { expect, test } from '@playwright/test';

test('管理员保存角色权限、刷新核对及恢复升级默认', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/admin/permissions');
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/permissions$/);
  await expect(page.getByRole('heading', { name: '系统角色（10）' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('role-permissions-catalog.png') });

  const cityRole = page.getByRole('option').filter({ hasText: 'CITY_REPORTER' });
  await cityRole.click();
  const view = page.getByRole('checkbox', { name: '项目列表与详情 - 页面访问', exact: true });
  const create = page.getByRole('checkbox', { name: '项目列表与详情 - 新增', exact: true });
  await expect(view).toBeChecked();
  await expect(create).toBeChecked();
  await view.uncheck();
  await expect(create).toBeDisabled();
  await expect(create).not.toBeChecked();
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(
    page.getByText('已保存；在线用户重新登录后更新菜单，后端接口校验即时生效'),
  ).toBeVisible();

  await page.reload();
  await cityRole.click();
  await expect(view).not.toBeChecked();
  await page.getByRole('button', { name: '恢复默认', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: '确认恢复默认权限' });
  await expect(confirm).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('role-permissions-reset.png') });
  await confirm.getByRole('button', { name: '确认恢复默认', exact: true }).click();
  await expect(view).toBeChecked();
  await expect(create).toBeChecked();
  await expect(confirm).toHaveCount(0);
});
