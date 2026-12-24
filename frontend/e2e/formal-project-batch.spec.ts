import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { accountAction, activeSelectDropdown } from './antd-helpers';
import { chooseActor, ids } from './support/projects';
import { workbook, createFormalPair } from './support/formalPair';

const root = 'http://127.0.0.1:18080/api/v1/formal-projects';
const admin = { 'X-NDI-Actor-Id': ids.admin };
test('正式项目两条导入只生成一单，审批前不可见，审批后整批生效', async ({ page, request }) => {
  const prefix = randomUUID();
  await page.goto('/projects');
  await chooseActor(page, ids.reporter);
  await page.getByRole('link', { name: /项目导入$/ }).click();
  const wizard = page.getByTestId('formal-import');
  await wizard
    .locator('input[type=file]')
    .setInputFiles(await workbook(request, prefix, '本地演示市'));
  await expect(wizard.getByText('校验通过', { exact: true })).toHaveCount(2);
  const response = page.waitForResponse('**/formal-projects/imports/*/confirm');
  await page.getByRole('button', { name: /暂存批次表/ }).click();
  const result = (await (await response).json()).data;
  expect(result).toMatchObject({ status: 'PENDING', affected: 0, skipped: 0 });
  await expect(wizard).toContainText(result.approvalId);
  const list = async () =>
    (await (await request.get(root + '?keyword=' + prefix, { headers: admin })).json()).data;
  expect((await list()).totalElements).toBe(0);
  await page
    .getByRole('dialog', { name: 'Excel 正式项目导入' })
    .getByRole('button', { name: /完\s*成/ })
    .click();
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/approvals?sourceType=FORMAL_PROJECT');
  const row = page.getByTestId('approval-detail-' + result.approvalId);
  await row.click();
  const table = page.getByTestId('approval-detail-drawer');
  for (const suffix of ['A', 'B']) await expect(table).toContainText(prefix + suffix);
  await expect(table).toContainText('新增');
  await page.getByTestId('approval-drawer-approve-btn').click();
  await page.getByRole('button', { name: '确认通过', exact: true }).click();
  await expect(page.getByTestId('approval-detail-drawer')).toBeHidden();
  await expect(row).toHaveCount(0);
  const approved = await list();
  expect(approved.totalElements).toBe(2);
  expect(approved.items).toHaveLength(2);
  for (const item of approved.items) {
    expect(item).toMatchObject({
      revenueStatus: '未计收',
      revenueEntryCount: 0,
      attributionConflict: false,
      autoCreated: false,
    });
  }
});

test('正式项目批量软删只提交勾选项及其版本', async ({ page, request }) => {
  const prefix = randomUUID();
  const items = await createFormalPair(request, prefix);
  const { id, version, refNo } = items[0];
  await page.goto('/projects?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  const row = page.getByRole('row').filter({ hasText: refNo });
  const statusInput = page.getByRole('combobox', { name: '计收状态' });
  await statusInput.click();
  const dropdown = await activeSelectDropdown(page, statusInput);
  for (const status of ['未计收', '部分计收', '计收完成', '已计收（无签约额）', '计收异常']) {
    await expect(
      dropdown
        .getByText(status, { exact: true })
        .and(page.locator('.ant-select-item-option-content')),
    ).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await row.getByRole('checkbox').check();
  await expect(page.getByTestId('formal-projects-merge-btn')).toBeDisabled();
  await page.getByRole('button', { name: /批量软删（免审直通）/ }).click();
  const deletion = page.waitForRequest('**/formal-projects/batch-delete');
  await page
    .getByRole('dialog', { name: '确认批量软删' })
    .getByRole('button', { name: '确认软删' })
    .click();
  expect((await deletion).postDataJSON()).toEqual([{ id, version }]);
  await expect(row).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: items[1].refNo })).toBeVisible();
  expect((await request.get(root + '/' + id, { headers: admin })).status()).toBe(404);
});
