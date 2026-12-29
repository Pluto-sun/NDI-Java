import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';
import { accountRow, confirmAccounts, previewAccounts } from './support/accountImport';
import { selectAntdOption } from './antd-helpers';

test.use({ trace: 'off', screenshot: 'off', video: 'off', viewport: { width: 1440, height: 850 } });
test('账号导入仅管理员可进入，普通账号直接访问回退', async ({ page }) => {
  await page.goto('/admin/accounts/import');
  await chooseActor(page, ids.reporter);
  await expect(page).not.toHaveURL(/\/admin\/accounts\/import/);
  await expect(page.getByTestId('admin-accounts-import-button')).toHaveCount(0);
  expect(
    (
      await page.request.get('/api/v1/admin/users/import/template', {
        headers: { 'X-NDI-Actor-Id': ids.reporter },
      })
    ).status(),
  ).toBe(403);
});
test('账号模板配置仅邮箱可设必填，六列不可隐藏', async ({ page }) => {
  await page.goto('/admin/list-columns');
  await chooseActor(page, ids.admin);
  await page.getByTestId('list-columns-tab-import-templates').click();
  await selectAntdOption(page, page.getByTestId('import-template-select'), '账号导入');
  for (const key of ['loginName', 'displayName', 'roleCodes', 'province', 'city', 'email'])
    await expect(page.getByTestId('import-template-enabled-' + key)).toBeDisabled();
  const email = page.getByTestId('admin-accounts-email-required');
  await expect(email).toBeEnabled();
  const checked = await email.isChecked();
  await email.click();
  await expect(email).toBeChecked({ checked: !checked });
});
test('账号批量导入下载模板、修正重检、警告、部分选择与结果回流', async ({ page }) => {
  await page.goto('/admin/accounts');
  await chooseActor(page, ids.admin);
  const city = accountRow('CITY_REPORTER');
  const national = accountRow('数科');
  const download = page.waitForEvent('download');
  await page.getByTestId('admin-accounts-import-button').click();
  await page.getByRole('button', { name: '下载导入模板' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  await page.getByRole('button', { name: '关闭Excel 账号导入' }).click();
  await previewAccounts(page, [
    { ...city, 登录名: '123' },
    national,
    accountRow('SYSTEM_ADMIN'),
    { ...accountRow('省分三化负责人、PROVINCE_DIGITAL_LEADER'), 所属地市: '' },
    accountRow('接口人'),
  ]);
  const row = (n: number) => page.getByTestId('import-preview-row-' + n);
  await expect(row(5)).toContainText('禁止批量导入系统管理员');
  await expect(row(5).getByTestId('import-preview-select')).toBeDisabled();
  await expect(page.getByTestId('import-preview-warnings')).toContainText('警告 2 行');
  await expect(row(4)).toContainText('已忽略');
  await expect(row(6).getByTestId('import-preview-select')).toBeChecked();
  await row(3).getByTestId('import-preview-edit').click();
  await page.getByLabel('登录名', { exact: true }).fill(city.登录名);
  await page.getByRole('button', { name: '保存并重新校验' }).click();
  await expect(row(3)).toContainText('通过预检');
  await page.getByRole('button', { name: '清空选择' }).click();
  await row(3).getByTestId('import-preview-select').check();
  const confirm = page.getByTestId('import-wizard-confirm');
  await confirm.click();
  await page.getByTestId('admin-accounts-import-password-input').fill(randomUUID());
  await expect(page.getByTestId('admin-accounts-import-submit')).toBeDisabled();
  await page.getByTestId('admin-accounts-import-cancel').click();
  await confirmAccounts(page, randomUUID());
  await page.getByLabel('搜索账号').fill(city.登录名);
  await page.getByRole('button', { name: /查询账号/ }).click();
  await expect(page.getByRole('row').filter({ hasText: city.登录名 })).toContainText(city.姓名);
});
