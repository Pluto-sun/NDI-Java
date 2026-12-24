import { randomUUID } from 'node:crypto';
import { test, expect, type APIRequestContext } from '@playwright/test';
import { accountAction, activeSelectDropdown } from './antd-helpers';
import { chooseActor, ids } from './support/projects';
import { importWorkbook } from './support/importWorkbook';

const root = 'http://127.0.0.1:18080/api/v1/formal-projects';
const admin = { 'X-NDI-Actor-Id': ids.admin };
async function workbook(request: APIRequestContext, prefix: string, city = '') {
  const reference = await request.get(root + '/reference', { headers: admin });
  expect(reference.ok()).toBeTruthy();
  const provinces = (await reference.json()).data.provinces as { id: string; name: string }[];
  const province = provinces.find((p) => p.id === ids.province)?.name;
  const source = provinces.find((p) => p.id !== ids.province)?.name;
  if (!province || !source) throw new Error('缺少归属或来源省分');
  return {
    name: '正式项目.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(
      ['A', 'B'].map((suffix) => ({
        统一项目名称: prefix + suffix,
        合同编号: prefix + suffix,
        业务编号: '',
        签约项目来源组织: '异省组织',
        签约项目来源省分: source,
        签约计收归属省分: province,
        归属地市: city,
        客户名称: '测试客户',
        客户所属行业: '',
        负责人: '',
        应用场景: '',
        签约主体: '',
        签约日期: '2026-01-01',
        '合同总额（万元）': '80',
        '5G（万元）': '',
        '格物（万元）': '60',
        '工业大数据（万元）': '',
        '万悟（万元）': '',
        合同名称: '',
        '确认修改统一项目名称（是/否）': '否',
      })),
      {},
      undefined,
      false,
    ),
  };
}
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
    .getByRole('dialog', { name: '正式项目批量导入' })
    .getByRole('button', { name: /完\s*成/ })
    .click();
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/approvals?business=formal');
  const row = page.getByRole('row').filter({ hasText: result.approvalId });
  await row.getByRole('button', { name: '审批详情' }).click();
  const table = page.getByTestId('formal-approval-batch-items');
  for (const suffix of ['A', 'B'])
    await expect(table.getByRole('row').filter({ hasText: prefix + suffix })).toContainText('新增');
  await page.getByRole('button', { name: '审批通过', exact: true }).click();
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
  const response = await request.post(root + '/imports/preview', {
    headers: admin,
    multipart: { file: await workbook(request, prefix) },
  });
  const draft = (await response.json()).data;
  const created = await request.post(root + '/imports/' + draft.id + '/confirm', {
    headers: admin,
    data: { version: draft.version, decisions: [] },
  });
  expect((await created.json()).data).toMatchObject({ status: 'APPLIED', affected: 2 });
  const list = await request.get(root + '?keyword=' + prefix, { headers: admin });
  const items = (await list.json()).data.items as { id: string; version: number; refNo: string }[];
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
