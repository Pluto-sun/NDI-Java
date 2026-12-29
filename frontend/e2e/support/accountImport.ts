import { expect, type Page } from '@playwright/test';
import { randomInt } from 'node:crypto';
import { importWorkbook } from './importWorkbook';

export function accountRow(role: string) {
  const phone = `137${randomInt(10000000, 100000000)}`;
  return {
    登录名: phone,
    姓名: '导入验收' + phone.slice(-4),
    角色: role,
    所属省分: '本地演示省',
    所属地市: '本地演示市',
    邮箱: phone + '@example.com',
  };
}
export async function previewAccounts(page: Page, rows: ReturnType<typeof accountRow>[]) {
  await page.getByTestId('admin-accounts-import-button').click();
  await expect(page).toHaveURL(/\/admin\/accounts\/import$/);
  const notes = {
    登录名: '【填写说明】11 位手机号',
    姓名: '姓名说明',
    角色: '角色说明',
    所属省分: '',
    所属地市: '',
    邮箱: '',
  };
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '账号.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([notes, ...rows], {}, undefined, false),
  });
  await page.getByRole('button', { name: '下一步：字段映射' }).click();
  await page.getByRole('button', { name: '下一步：开始预检' }).click();
  await expect(page.getByTestId('import-preview-row-3')).toBeVisible();
  await expect(page.getByTestId('import-preview-row-2')).toHaveCount(0);
}
export async function confirmAccounts(page: Page, secret: string) {
  await page.getByTestId('import-wizard-confirm').click();
  const first = page.getByTestId('admin-accounts-import-password-input');
  const second = page.getByTestId('admin-accounts-import-password-confirm-input');
  for (const input of [first, second]) {
    await expect(input).toHaveAttribute('type', 'password');
    await expect(input).toHaveValue('');
    await input.fill(secret);
  }
  const confirmation = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      /\/api\/v1\/admin\/users\/import\/[^/]+\/confirm$/.test(request.url()),
  );
  await page.getByTestId('admin-accounts-import-submit').click();
  const body = (await confirmation).postDataJSON();
  expect(Object.keys(body).sort()).toEqual(['initialPassword', 'selectedRowNumbers']);
  expect(body.selectedRowNumbers).toEqual([3]);
  expect(body.initialPassword === secret).toBe(true);
  await expect(page.getByRole('region', { name: '导入完成' })).toContainText('成功导入 1 行');
  await page.getByRole('button', { name: '返回账号列表' }).click();
  await expect(page).toHaveURL(/\/admin\/accounts(?:\?.*)?$/);
}
