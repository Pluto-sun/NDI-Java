import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';
import { importWorkbook } from './support/importWorkbook';

test('网络化重复源行可同时导入，PC规则提示清楚且不影响认定条件', async ({
  page,
  request,
}, info) => {
  const key = 'NETWORK-DUPLICATE-' + randomUUID();
  const row = {
    费用账期: '2026-10',
    省份名称: '本地演示省',
    产品名称: key,
    项目名称: key,
    三化分类: '网络化',
    '业务号码/项目编号': key,
    产品编码: key,
    认定金额: '20.00',
    '对应省分（集成）': '数智',
  };
  await page.goto('/revenue/import');
  await chooseActor(page, ids.admin);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '网络化重复条目.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([row, row]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  const confirm = page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true });
  await expect(confirm).toBeEnabled();
  await expect(
    page.getByText(/网络化不参与重复校验；数字化、智能化按费用账期/).first(),
  ).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await confirm.scrollIntoViewIfNeeded();
    await expect(confirm).toBeInViewport();
    await page.screenshot({
      path: info.outputPath('network-preview-' + width + '.png'),
      fullPage: true,
    });
  }
  await confirm.click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const result = await request.get('http://127.0.0.1:18080/api/v1/revenue/entries?search=' + key, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
  });
  expect(result.ok()).toBeTruthy();
  const data = (await result.json()).data;
  expect(data.items).toHaveLength(2);
  expect(data.items.every((entry: { state: string }) => entry.state === 'RECOGNIZED')).toBeTruthy();
  expect(data.items[0].id).not.toBe(data.items[1].id);
});
