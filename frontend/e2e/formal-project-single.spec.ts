import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';

test('正式项目单条审批冻结异省来源，审批后按编号重查', async ({ page, request }) => {
  const root = 'http://127.0.0.1:18080/api/v1/formal-projects';
  const headers = { 'X-NDI-Actor-Id': ids.reporter };
  const reference = await request.get(root + '/reference', { headers });
  expect(reference.ok()).toBeTruthy();
  const provinces = (await reference.json()).data.provinces as { id: string; name: string }[];
  const source = provinces.find((p) => p.id !== ids.province);
  if (!source) throw new Error('验收库缺少异省来源');
  const refNo = 'FORMAL-' + randomUUID();
  const data = {
    action: 'CREATE',
    refType: 'CONTRACT',
    refNo,
    sourceOrg: '异省来源组织',
    sourceProvince: source.name,
    provinceId: ids.province,
    cityId: ids.city,
    unifiedName: refNo,
    contractAmount: 100,
    products: { gewu: 80 },
  };
  const created = await request.post(root, { headers, data });
  expect(created.ok(), await created.text()).toBeTruthy();
  expect((await created.json()).data.status).toBe('PENDING');
  expect((await request.post(root, { headers, data })).status()).toBe(409);
  await page.goto('/approvals?sourceType=FORMAL_PROJECT');
  await chooseActor(page, ids.admin);
  const row = page.getByRole('row').filter({ hasText: refNo });
  await row.getByRole('button', { name: '查看详情' }).click();
  const drawer = page.getByRole('dialog').filter({ hasText: refNo });
  await expect(drawer).toContainText(source.name);
  await expect(drawer).toContainText('异省来源组织');
  await page.getByTestId('approval-drawer-approve-btn').click();
  await page.getByRole('button', { name: '确认通过', exact: true }).click();
  await expect(page.getByTestId('approval-detail-drawer')).toBeHidden();
  await expect(row).toHaveCount(0);
  await page.goto('/projects?keyword=' + refNo);
  await page.reload();
  await row.getByRole('button', { name: '详情', exact: true }).click();
  const detail = page.getByTestId('formal-project-detail-drawer');
  await expect(detail).toContainText(source.name);
  await expect(page.getByTestId('formal-project-detail-merge-btn')).toBeEnabled();
  await expect(detail).toContainText('未计收');
  await expect(detail.getByTestId('formal-project-linked-revenue')).toContainText('共 0 条');
  await expect(detail).toContainText('无负向冲销');
  await expect(detail.getByTestId('formal-project-attribution-conflict')).toHaveCount(0);
  const conflict = await request.post(root + '/check-conflict', {
    headers,
    data: { refType: 'CONTRACT', refNo },
  });
  expect((await conflict.json()).data.existing).toMatchObject({
    sourceProvince: source.name,
    provinceId: ids.province,
    contractAmount: 100,
    benchmark: false,
    revenueStatus: '未计收',
    revenueTotal: expect.stringMatching(/^0(?:\.0+)?$/),
    products: expect.objectContaining({ gewu: expect.stringMatching(/^80(?:\.0+)?$/) }),
    attributionConflict: false,
    autoCreated: false,
  });
});
