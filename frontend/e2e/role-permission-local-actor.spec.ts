import { accountAction } from './antd-helpers';
import { expect, test } from '@playwright/test';
import { chooseActor, ids } from './support/projects';

test('切换本地账号刷新权限快照，并按可访问页或个人设置落地', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/admin/permissions');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('heading', { name: '系统角色（10）' })).toBeVisible();

  const config = '/api/v1/admin/role-permissions/CITY_REPORTER';
  const options = { headers: { 'X-NDI-Actor-Id': ids.admin } };
  const existing = (await (await page.request.get(config, options)).json()).data;
  expect(existing.permissions).toEqual(
    expect.arrayContaining([
      'projects:view',
      'opportunities:view',
      'approval.formal_project:initiate',
    ]),
  );
  const replaced = await page.request.put(config, {
    ...options,
    data: { version: existing.version, permissions: ['production:view'] },
  });
  expect(replaced.ok()).toBeTruthy();
  let version = (await replaced.json()).data.version;
  try {
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await expect(page).toHaveURL(/\/scheduling$/);
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^(?:plus )?新增排产$/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('local-actor-first-accessible-page.png') });

    const emptied = await page.request.put(config, {
      ...options,
      data: { version, permissions: [] },
    });
    expect(emptied.ok()).toBeTruthy();
    version = (await emptied.json()).data.version;
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByLabel('姓名', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '角色权限配置' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '排产计划' })).toHaveCount(0);
    const me = await page.request.get('/api/v1/projects/me', {
      headers: { 'X-NDI-Actor-Id': ids.reporter },
    });
    const identity = (await me.json()).data;
    expect(identity.permissions).toEqual([]);
    expect(identity.roleLabels).toEqual(['地市三化负责人']);
    expect(identity.organizationScopeLabel).toBe('本地演示省 / 本地演示市');
    await expect(page.getByTestId('account-tag')).toHaveText([
      '地市三化负责人',
      identity.organizationScopeLabel,
    ]);
    await page.screenshot({ path: testInfo.outputPath('local-actor-empty-permissions.png') });
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('link', { name: '角色权限配置' })).toBeVisible();
  } finally {
    const restored = await page.request.post(config + '/reset', { ...options, data: { version } });
    expect(restored.ok()).toBeTruthy();
  }
});
