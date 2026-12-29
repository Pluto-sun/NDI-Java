import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { accountRow, confirmAccounts, previewAccounts } from '../support/accountImport';

test.use({ trace: 'off', screenshot: 'off', video: 'off', viewport: { width: 1440, height: 850 } });
test('正式会话批量创建地市账号，初始密码登录并核验组织范围', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/admin/accounts');
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByTestId('admin-accounts-import-button')).toBeVisible();
  const directory = (await (await page.request.get('/api/v1/admin/configuration')).json()).data;
  const province = directory.provinces.find((item: { name: string }) => item.name === '本地演示省');
  const city = directory.cities.find(
    (item: { name: string; provinceId: string }) =>
      item.provinceId === province.id && item.name === '本地演示市',
  );
  const row = accountRow('地市三化负责人');
  const secret = randomUUID();
  await previewAccounts(page, [row]);
  await confirmAccounts(page, secret);
  const device = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  try {
    const token = (await (await device.request.get('/api/v1/auth/csrf')).json()).data.token;
    const response = await device.request.post('/api/v1/auth/sessions', {
      headers: { 'X-XSRF-TOKEN': token },
      data: { loginName: row.登录名, password: secret },
    });
    expect(response.status()).toBe(201);
    const me = (await (await device.request.get('/api/v1/auth/me')).json()).data;
    expect(me).toMatchObject({
      loginName: row.登录名,
      roleCodes: ['CITY_REPORTER'],
      provinceId: province.id,
      cityId: city.id,
    });
  } finally {
    await device.close();
  }
});
