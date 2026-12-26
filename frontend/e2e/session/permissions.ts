import { accountAction } from '../antd-helpers';
import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';

export async function saveAndResetPermissions({ page }: { page: Page }, testInfo: TestInfo) {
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
  for (const label of ['标杆项目分配', '数字化产品映射字典']) {
    await expect(
      page.getByRole('checkbox', { name: label + ' - 页面访问', exact: true }),
    ).not.toBeChecked();
    await expect(
      page.getByRole('checkbox', { name: label + ' - 编辑/维护', exact: true }),
    ).toBeDisabled();
  }
  const view = page
    .getByRole('checkbox', { name: '项目列表与详情 - 页面访问', exact: true })
    .and(page.getByTestId('permission-formal-projects-ledger-view'));
  const create = page
    .getByRole('checkbox', { name: '项目列表与详情 - 新增', exact: true })
    .and(page.getByTestId('permission-formal-projects-ledger-create'));
  await expect(view).toBeChecked();
  await expect(create).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /允许发起|允许审批/ })).toHaveCount(0);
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
}

export async function revokeOnline(
  { page, browser }: { page: Page; browser: Browser },
  testInfo: TestInfo,
) {
  await page.setViewportSize({ width: 1280, height: 800 });
  async function login(target: typeof page, path: string, account: string) {
    await target.goto(path);
    await target.getByLabel('账号', { exact: true }).fill(account);
    await target.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await target.getByRole('button', { name: '登录', exact: true }).click();
    await expect(target).toHaveURL(new RegExp(path + '$'));
  }

  await login(page, '/scheduling/new', 'local_city');
  const plan = page.getByRole('dialog', { name: /^新增排产/ });
  const save = plan.getByRole('button', { name: '保存排产', exact: true });
  await expect(save).toBeVisible();
  await plan.getByLabel('接口人', { exact: true }).fill('权限验收接口人');
  await plan.getByLabel('项目名称', { exact: true }).fill('在线撤权验证');
  await plan.getByLabel('5G工业专网-政企运营平台预计下单金额', { exact: true }).fill('10');

  const adminContext = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  try {
    const admin = await adminContext.newPage();
    await login(admin, '/admin/permissions', 'e2e_admin');
    await admin.getByRole('option').filter({ hasText: 'CITY_REPORTER' }).click();
    await admin.getByRole('checkbox', { name: '排产计划 - 新增', exact: true }).uncheck();
    await admin.getByRole('button', { name: '保存配置', exact: true }).click();
    await expect(
      admin.getByText('已保存；在线用户重新登录后更新菜单，后端接口校验即时生效'),
    ).toBeVisible();

    const response = page.waitForResponse(
      (result) =>
        result.url().endsWith('/api/v1/production/plans') && result.request().method() === 'POST',
    );
    await save.click();
    expect((await response).status()).toBe(403);
    await expect(page.getByText('当前角色没有该操作权限', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/scheduling\/new$/);
    expect((await page.request.get('/api/v1/auth/me')).status()).toBe(200);
    await page.screenshot({ path: testInfo.outputPath('online-revocation-403.png') });

    await plan.getByRole('button', { name: '取消', exact: true }).click();
    const discard = page.getByRole('dialog', { name: '放弃未保存的修改？', exact: true });
    await discard.getByRole('button', { name: '放弃修改', exact: true }).click();
    await expect(discard).toBeHidden();
    await expect(plan).toBeHidden();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await accountAction(page, '退出登录');
    await page.getByRole('button', { name: '确认退出', exact: true }).click();
    await login(page, '/scheduling', 'local_city');
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^(?:plus )?新增排产$/ })).toHaveCount(0);

    await admin.getByRole('button', { name: '恢复默认', exact: true }).click();
    await admin.getByRole('button', { name: '确认恢复默认', exact: true }).click();
    await expect(
      admin.getByRole('checkbox', { name: '排产计划 - 新增', exact: true }),
    ).toBeChecked();
  } finally {
    await adminContext.close();
  }
}

export async function retryPermissionDraft({ page }: { page: Page }) {
  await page.goto('/admin/permissions');
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/admin/permissions');
  await expect(page.getByRole('region', { name: '角色权限配置', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '系统角色（10）', exact: true })).toBeVisible();
  const role = page.getByRole('option').filter({ hasText: 'CITY_REPORTER' });
  const shortcut = page.getByRole('button', { name: '快捷勾选：开发中转已上线', exact: true });
  const save = page.getByRole('button', { name: '保存配置', exact: true });
  const devView = page.getByRole('checkbox', {
    name: '开发中智能体指标追踪 - 页面访问',
    exact: true,
  });
  const devEdit = page.getByRole('checkbox', {
    name: '开发中智能体指标追踪 - 编辑/维护',
    exact: true,
  });
  const liveView = page.getByRole('checkbox', {
    name: '已上线智能体指标追踪 - 页面访问',
    exact: true,
  });
  const liveCreate = page.getByRole('checkbox', {
    name: '已上线智能体指标追踪 - 新增',
    exact: true,
  });
  await role.click();
  const originalResponse = await page.request.get('/api/v1/admin/role-permissions/CITY_REPORTER');
  expect(originalResponse.ok()).toBeTruthy();
  const original = (await originalResponse.json()).data;
  async function persist() {
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/role-permissions/CITY_REPORTER') && r.request().method() === 'PUT',
    );
    await save.click();
    expect((await response).status()).toBe(200);
    await expect(save).toBeDisabled();
  }
  try {
    await devView.uncheck();
    await liveView.uncheck();
    await persist();
    await shortcut.click();
    for (const checkbox of [devView, devEdit, liveView, liveCreate])
      await expect(checkbox).toBeChecked();
    await expect(shortcut).toBeDisabled();
    await expect(page.getByText('存在未保存修改', { exact: true })).toBeVisible();
    await page.reload();
    await role.click();
    await expect(devView).not.toBeChecked();
    await expect(liveView).not.toBeChecked();
    await shortcut.click();
    const path = '**/api/v1/admin/role-permissions/CITY_REPORTER';
    await page.route(path, async (route) => {
      if (route.request().method() === 'PUT')
        await route.fulfill({
          status: 503,
          contentType: 'application/problem+json',
          body: JSON.stringify({ detail: '验收模拟保存失败' }),
        });
      else await route.continue();
    });
    await save.click();
    await expect(save).toBeEnabled();
    for (const checkbox of [devView, devEdit, liveView, liveCreate])
      await expect(checkbox).toBeChecked();
    await page.unroute(path);
    await persist();
    await page.reload();
    await role.click();
    for (const checkbox of [devView, devEdit, liveView, liveCreate])
      await expect(checkbox).toBeChecked();
    await expect(shortcut).toBeDisabled();
  } finally {
    const latest = (
      await (await page.request.get('/api/v1/admin/role-permissions/CITY_REPORTER')).json()
    ).data;
    const token = (await (await page.request.get('/api/v1/auth/csrf')).json()).data.token;
    const restored = await page.request.put('/api/v1/admin/role-permissions/CITY_REPORTER', {
      headers: { 'X-XSRF-TOKEN': token },
      data: { version: latest.version, permissions: original.permissions },
    });
    expect(restored.ok()).toBeTruthy();
  }
}
