import { requiredRevenueFields } from '../support/revenue';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { importWorkbook } from '../support/importWorkbook';
test('正式会话计收创建导入受CSRF保护，集团可创建但不能认定', async ({ page }) => {
  await page.goto('/revenue');
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '计收列表', exact: true })).toBeVisible();
  const root = '/api/v1/revenue/entries';
  const values = {
    ...requiredRevenueFields,
    月账期: '202610',
    自然客户名称: '会话自然客户',
    省份名称: '广东省',
    合同编号: 'SESSION-' + randomUUID(),
    条款编号: '0001',
    三化分类: '数字化',
    条款金额: '12.123456789012345',
    '产品本月计收不含税额/标品含税收入': '0',
  };
  expect((await page.request.post(root, { data: { source: values } })).status()).toBe(403);
  for (const action of ['delete-preview', 'delete-filtered']) {
    const blocked = await page.request.post(root + '/' + action + '?search=' + values.合同编号, {
      data: {},
    });
    expect(blocked.status()).toBe(403);
  }
  const denied = await page.request.post(root + '/imports/task', {
    multipart: {
      file: {
        name: '计收.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: importWorkbook([values]),
      },
    },
  });
  expect(denied.status()).toBe(403);
  await page.getByRole('link', { name: /^(?:upload )?计收导入$/ }).click();
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '计收.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([values]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  await page.goto('/revenue?search=' + values.合同编号);
  await expect(page.getByRole('cell', { name: '12.123456789012345', exact: true })).toBeVisible();
  await page.getByTestId('revenue-delete-filtered').click();
  const dialog = page.getByRole('dialog', { name: '删除筛选结果' });
  await expect(dialog).toContainText('数字化 1 条');
  await dialog.getByLabel('输入确认删除').fill('确认删除');
  await dialog.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('已删除 1 条计收记录', { exact: true })).toBeVisible();
  const remaining = await page.request.get(root + '?search=' + values.合同编号);
  expect((await remaining.json()).data.totalElements).toBe(0);
});
