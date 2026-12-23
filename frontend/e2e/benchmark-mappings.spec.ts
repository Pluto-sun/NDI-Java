import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, createProject, ids } from './support/projects';

async function search(page: Page, placeholder: string, keyword: string) {
  await page.getByPlaceholder(placeholder).fill(keyword);
  await page.getByRole('button', { name: '查询', exact: true }).click();
}

test('标杆分配混合批量提交、刷新、单项取消及审计', async ({ page, request }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const keyword = 'BM-' + randomUUID();
  await createProject(request, keyword + '商机');
  const root = 'http://127.0.0.1:18080/api/v1/formal-projects';
  const headers = { 'X-NDI-Actor-Id': '77777777-7777-4777-8777-777777777777' };
  const ref = await request.get(root + '/reference', { headers });
  expect(ref.ok()).toBeTruthy();
  const provinces = (await ref.json()).data.provinces as { id: string; name: string }[];
  const created = await request.post(root, {
    headers,
    data: {
      action: 'CREATE',
      refType: 'CONTRACT',
      refNo: keyword,
      sourceOrg: '标杆验收组织',
      sourceProvince: provinces.find((p) => p.id === ids.province)?.name,
      provinceId: ids.province,
      cityId: ids.city,
      unifiedName: keyword + '正式',
      contractAmount: 100,
      products: { gewu: 80 },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  expect((await created.json()).data.status).toBe('APPLIED');
  await page.goto('/benchmarks');
  await chooseActor(page, ids.admin);
  const lookup = () => search(page, '项目或商机名称、合同/业务编号', keyword);
  await lookup();
  const opportunity = page.getByRole('row').filter({ hasText: keyword + '商机' });
  const formal = page.getByRole('row').filter({ hasText: keyword + '正式' });
  for (const row of [opportunity, formal]) await row.getByRole('checkbox').check();
  const assigned = page.waitForResponse((r) => r.url().endsWith('/benchmarks/assign'));
  await page.getByRole('button', { name: '批量设为标杆' }).click();
  const response = await assigned;
  expect(response.ok()).toBeTruthy();
  expect((await response.json()).data).toMatchObject({ affected: 2, skipped: 0 });
  await page.reload();
  await lookup();
  for (const row of [opportunity, formal])
    await expect(row.getByRole('button', { name: '取消标杆' })).toBeVisible();
  await opportunity.getByRole('button', { name: '取消标杆' }).click();
  await expect(opportunity.getByRole('button', { name: '设为标杆' })).toBeVisible();
  await expect(formal.getByRole('button', { name: '取消标杆' })).toBeVisible();
  await page.getByRole('button', { name: /变更审计记录/ }).click();
  const audit = page.getByRole('dialog').getByRole('row').filter({ hasText: keyword });
  await expect(audit).toHaveCount(3);
  await expect(audit.filter({ hasText: '是 → 否' })).toContainText(keyword + '商机');
});

test('数字化产品映射新增、停用查重、编辑保留状态与删除后复用', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  const name = '字典验收-' + randomUUID();
  const path = '/admin/digital-product-mappings';
  await page.goto(path);
  await chooseActor(page, ids.admin);
  const dialog = page.getByRole('dialog');
  const save = dialog.getByRole('button', { name: '保存映射' });
  const add = async () => {
    await page.getByRole('button', { name: /新增映射/ }).click();
    await dialog.getByPlaceholder('例如：格物工业物联套件').fill(name);
    await save.click();
  };
  await add();
  await expect(dialog).toHaveCount(0);
  const lookup = () => search(page, '数字化产品名称 / 别名 / 备注', name);
  await lookup();
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('格物工业互联网平台');
  await row.getByRole('button', { name: '停用' }).click();
  await expect(row.getByRole('button', { name: '启用' })).toBeVisible();
  const duplicate = page.waitForResponse(
    (r) => r.url().endsWith(path) && r.request().method() === 'POST',
  );
  await add();
  expect((await duplicate).status()).toBe(409);
  await expect(save).toBeVisible();
  await dialog.getByRole('button', { name: /取\s*消/ }).click();
  await row.getByRole('button', { name: /编\s*辑/ }).click();
  await dialog.getByPlaceholder('选填').fill('停用后编辑');
  await save.click();
  await expect(row).toContainText('停用后编辑');
  await page.reload();
  await lookup();
  await expect(row).toContainText('停用后编辑');
  await row.getByRole('button', { name: /启\s*用/ }).click();
  await expect(row.getByRole('button', { name: /停\s*用/ })).toBeVisible();
  await row.getByRole('button', { name: '更多操作' }).click();
  await page.getByRole('menuitem', { name: '删除' }).click();
  await dialog.getByRole('button', { name: /确\s*认/ }).click();
  await expect(page.getByText('映射已删除', { exact: true })).toBeVisible();
  await expect(row).toHaveCount(0);
  await add();
  await expect(dialog).toHaveCount(0);
  await expect(row.getByRole('button', { name: /停\s*用/ })).toBeVisible();
});
