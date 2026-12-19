import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectImportRules } from './support/importRules';
import { randomUUID } from 'node:crypto';
import { ids, chooseActor } from './support/projects';
import { importWorkbook } from './support/importWorkbook';
import { requiredRevenueFields, clearRevenueImportTask } from './support/revenue';
const api = 'http://127.0.0.1:18080/api/v1',
  reviewer = '55555555-5555-4555-8555-555555555555';
const as = (actor: string) => ({ 'X-NDI-Actor-Id': actor });
async function draft(request: APIRequestContext) {
  const fields = {
    接口人: '删除验收接口人',
    合同编号: randomUUID(),
    智能体应用项目名称: '删除草稿验收项目',
    最终客户名称: '测试客户',
    项目状态: '未立项',
    '申请认定金额（万元）': '10',
  };
  const response = await request.post(api + '/capability/agent-reviews', {
    headers: as(reviewer),
    data: { provinceId: ids.province, fields },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).data;
}

test('草稿列表支持取消与确认删除，保留筛选并释放合同编号', async ({ page, request }, info) => {
  const v = await draft(request),
    contract = v.entry.fields['合同编号'];
  const denied = await request.delete(
    api + '/capability/agent-reviews/' + v.entry.id + '?version=' + v.entry.version,
    { headers: as(reviewer) },
  );
  expect(denied.status()).toBe(403);
  await page.goto('/capability/agent-reviews?view=DRAFT&search=' + contract);
  await chooseActor(page, ids.admin);
  const table = page.getByRole('table', { name: '智能体评审记录' });
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
  await table.getByRole('button', { name: '删除草稿', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: '确认删除草稿' });
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await table.getByRole('button', { name: '删除草稿', exact: true }).click();
    dialog = page.getByRole('dialog', { name: '确认删除草稿' });
    await expect(dialog.getByRole('button', { name: '确认删除', exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('draft-delete-confirm-' + width + '.png') });
    if (width === 1440) await dialog.getByRole('button', { name: '取消', exact: true }).click();
  }
  await dialog.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(contract));
  expect(
    (
      await request.get(api + '/capability/agent-reviews/' + v.entry.id, { headers: as(reviewer) })
    ).status(),
  ).toBe(404);
  const reused = await request.post(api + '/capability/agent-reviews', {
    headers: as(reviewer),
    data: { provinceId: ids.province, fields: v.entry.fields },
  });
  expect(reused.ok(), await reused.text()).toBe(true);
});

test('详情删除返回原列表，待评审记录无删除入口并拒绝直接请求', async ({ page, request }) => {
  let v = await draft(request);
  const query = 'view=DRAFT&search=' + v.entry.fields['合同编号'];
  await page.goto(
    '/capability/agent-reviews/' + v.entry.id + '?' + new URLSearchParams({ from: query }),
  );
  await chooseActor(page, ids.admin);
  await page.getByRole('button', { name: '删除草稿', exact: true }).click();
  await page
    .getByRole('dialog', { name: '确认删除草稿' })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp('/capability/agent-reviews\\?' + query));
  v = await draft(request);
  const submitted = await request.post(
    api + '/capability/agent-reviews/' + v.entry.id + '/submit',
    { headers: as(reviewer), data: { version: v.entry.version } },
  );
  expect(submitted.ok()).toBe(true);
  v = (await submitted.json()).data;
  await page.goto('/capability/agent-reviews/' + v.entry.id);
  await expect(
    page
      .getByRole('dialog', { name: '智能体评审详情', exact: true })
      .getByText('待评审', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '删除草稿', exact: true })).toHaveCount(0);
  expect(
    (
      await request.delete(
        api + '/capability/agent-reviews/' + v.entry.id + '?version=' + v.entry.version,
        { headers: as(reviewer) },
      )
    ).status(),
  ).toBe(403);
});

async function revenuePreview(request: APIRequestContext, rows: Record<string, string>[]) {
  const root = api + '/revenue/entries';
  const upload = await request.post(root + '/imports/task', {
    headers: as(ids.admin),
    multipart: {
      file: {
        name: '分类重复验收.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: importWorkbook(rows, {}, undefined, false),
      },
    },
  });
  expect(upload.ok(), await upload.text()).toBe(true);
  let task = (await upload.json()).data;
  const configuration = {
    sheetName: '验收工作表',
    headerRowNo: 1,
    fieldMapping: Object.fromEntries(Object.keys(rows[0]).map((k) => [k, k])),
  };
  for (const step of [2, 3]) {
    const response = await request.put(root + '/imports/task', {
      headers: as(ids.admin),
      data: {
        expectedTaskId: task.id,
        expectedVersion: task.version,
        step,
        configuration,
        selectedRowNumbers: [],
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    task = (await response.json()).data;
  }
  return task;
}
test('网络化重复行在文件内和库内均放行，其他分类继续判重', async ({ page, request }, info) => {
  await clearRevenueImportTask(request, ids.admin);
  const tag = randomUUID();
  const source = (category: string, key: string) => ({
    ...requiredRevenueFields,
    月账期: '202610',
    费用账期: '202609',
    合同编号: tag + key,
    条款编号: '001',
    三化分类: category,
    条款金额: '100',
    '产品本月计收不含税额/标品含税收入': '10',
    项目名称: '分类重复验收' + tag,
    认定金额: '20',
    通报项目名称: category === '网络化' ? '' : '通报项目',
    项目状态: category === '网络化' ? '' : '已上线',
    '对应省分（集成）': '本地演示省',
  });
  const network = source('网络化', 'n'),
    digital = source('数字化', 'd'),
    smart = source('智能化', 's');
  let task = await revenuePreview(request, [network, network, digital, digital, smart, smart]);
  expect(task.batch.validRows).toBe(4);
  expect(task.batch.failedRows).toBe(2);
  let response = await request.post(
    api + '/revenue/entries/imports/' + task.batch.batchId + '/confirm',
    { headers: as(ids.admin), data: { selectedRowNumbers: [2, 3, 4, 6] } },
  );
  expect(response.ok(), await response.text()).toBe(true);
  expect((await response.json()).data.importedRows).toBe(4);
  task = await revenuePreview(request, [network, network, digital, smart]);
  expect(task.batch.validRows).toBe(2);
  expect(task.batch.failedRows).toBe(2);
  await page.goto('/revenue/import');
  await chooseActor(page, ids.admin);
  await page.getByRole('button', { name: '继续完成导入' }).click();
  await expectImportRules(
    page,
    'preview',
    '金额依次显示条款金额、来源计收金额和认定金额，入库时四舍五入到分。',
  );
  await expect(
    page.getByText(
      '网络化不参与重复校验；数字化、智能化按费用账期、合同编号、条款编号、业务号码/项目编号、自然客户名称、产品编码六字段判重，选填键为空仍参与判重。',
      { exact: true },
    ),
  ).toHaveCount(2);
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: info.outputPath('network-duplicates-preview-' + width + '.png'),
    });
  }
  response = await request.post(
    api + '/revenue/entries/imports/' + task.batch.batchId + '/confirm',
    { headers: as(ids.admin), data: { selectedRowNumbers: [2, 3] } },
  );
  expect(response.ok(), await response.text()).toBe(true);
  const list = await request.get(api + '/revenue/entries?search=' + tag + '&category=网络化', {
    headers: as(ids.admin),
  });
  expect(list.ok()).toBe(true);
  const entries = (await list.json()).data;
  expect(
    entries.items.filter(
      (e: { source: Record<string, string> }) => e.source['三化分类'] === '网络化',
    ),
  ).toHaveLength(4);
});
