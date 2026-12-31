import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { ids, chooseActor, post, get } from './support/projects';

test('导出字段按选择顺序持久化，真实 CSV 仅包含所选列并防护公式文本', async ({
  page,
  request,
}, testInfo) => {
  const name = `字段-${randomUUID()}`;
  await post(request, ids.reporter, '', {
    provinceId: ids.province,
    cityId: ids.city,
    projectName: name,
    customerName: '字段验收客户',
    industryCode: 'P07',
    industryProduct: '装备版',
    customerNeed: '验证导出字段选择',
    totalAmount: '100',
    provinceLeaderUserId: ids.leader,
    cityAccountManagerName: '=经理',
    signingSubjectCode: 'DS_SIGN',
    productSupportExpertNames: ['@专家乙', '支撑专家甲'],
    categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
    initialProgress: '开始交流',
    nextAction: '核对字段',
    confirmNew: true,
    duplicateReason: '隔离字段验收项目',
  });
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  await page.getByRole('textbox', { name: /商机名称/ }).fill(name);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: name })
      .getByRole('button', { name: '详情', exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('projects-export-modal')).toHaveCount(0);
  await page.getByRole('button', { name: '导出', exact: true }).click();
  const modal = page.getByRole('dialog', { name: /配置商机导出/ });
  await expect(page.getByTestId('projects-export-modal')).toBeVisible();
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('column-export-reset-default-btn')).toBeEnabled();
  await modal.getByTestId('column-export-reset-default-btn').click();
  await expect(modal.getByRole('checkbox', { checked: true })).toHaveCount(13);
  await modal.getByTestId('column-export-clear-btn').click();
  await expect(modal.getByText('请至少选择一个导出字段。', { exact: true })).toBeVisible();
  await expect(modal.getByRole('button', { name: '生成导出文件', exact: true })).toBeDisabled();
  const labels = [
    '地市客户经理',
    '项目名称',
    '行业版产品',
    '产品单位支撑专家',
    '省分',
    '地市',
    '项目阶段',
    '签约主体',
    '省分负责人',
    '客户所属行业',
    '三化类别',
    '最近更新时间',
  ];
  const fields = [
    'cityAccountManagerName',
    'projectName',
    'industryProduct',
    'productSupportExpertNames',
    'province',
    'city',
    'currentStageName',
    'signingSubjectCode',
    'provinceLeaderName',
    'customerIndustry',
    'categories',
    'updatedAt',
  ];
  for (const label of labels)
    await modal.getByRole('checkbox', { name: label, exact: true }).check();
  const submitted = page.waitForResponse(
    (response) => response.url().endsWith('/exports') && response.request().method() === 'POST',
  );
  await page.getByRole('radio', { name: 'CSV (.csv)', exact: true }).check();
  await modal.getByRole('button', { name: '生成导出文件', exact: true }).click();
  const response = await submitted;
  expect(response.ok(), await response.text()).toBeTruthy();
  const task = (await response.json()).data;
  expect(task.format).toBe('csv');
  expect(response.request().postDataJSON().format).toBe('csv');
  expect(response.request().postDataJSON()).not.toHaveProperty('selectedFields');
  expect(task.fields).toEqual(fields);
  expect(response.request().postDataJSON().fields).toEqual(fields);
  await expect(page.getByText(/^导出任务：COMPLETED/)).toBeVisible({ timeout: 20_000 });
  const persisted = await get<{ fields: string[] }>(request, ids.reporter, `/exports/${task.id}`);
  expect(persisted.fields).toEqual(fields);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 CSV', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('projects-' + task.id + '.csv');
  expect(await download.failure()).toBeNull();
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain(labels.join(',') + '\r\n');
  expect(csv).toContain('"\'=经理"');
  expect(csv).toContain('"\'@专家乙、支撑专家甲"');
  expect(csv).toContain('DS_SIGN');
  expect(csv).toContain('装备版');
  expect(csv).toContain('方案交流');
  expect(csv).toContain('5G工业专网');
  expect(csv).not.toContain('字段验收客户');
  expect(csv.trim().split(/\r?\n/)).toHaveLength(2);
  await page.getByRole('button', { name: '导出', exact: true }).click();
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('column-export-reset-default-btn')).toBeEnabled();
  await modal.getByTestId('column-export-reset-default-btn').click();
  await expect(modal.getByRole('checkbox', { checked: true })).toHaveCount(13);
  await expect(modal.getByRole('radio', { name: 'Excel (.xlsx)' })).toBeChecked();
  await modal.getByTestId('column-export-clear-btn').click();
  await modal.getByRole('checkbox', { name: '项目名称', exact: true }).check();
  await modal.getByRole('checkbox', { name: '行业版产品', exact: true }).check();
  const submittedExcel = page.waitForResponse(
    (r) => r.url().endsWith('/opportunities/exports') && r.request().method() === 'POST',
  );
  await modal.getByRole('button', { name: '生成导出文件' }).click();
  const excelTask = (await (await submittedExcel).json()).data;
  expect(excelTask).toMatchObject({ format: 'xlsx', fields: ['projectName', 'industryProduct'] });
  const excelDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 Excel', exact: true }).click({ timeout: 20000 });
  const excel = await excelDownload;
  expect(excel.suggestedFilename()).toBe('projects-' + excelTask.id + '.xlsx');
  expect(readRows(await excel.path(), 'xlsx')).toEqual([
    ['项目名称', '行业版产品'],
    [name, '装备版'],
  ]);
  await page.getByTestId('projects-export-btn').click();
  await modal.getByRole('button', { name: '取消', exact: true }).click();
  await expect(modal).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  await page.screenshot({
    path: testInfo.outputPath('selected-export-fields.png'),
    fullPage: true,
  });
});

test('导出字段加载失败时展开错误并可重试，加载前不允许导出', async ({ page }) => {
  let unavailable = true;
  await page.route('**/api/v1/projects/exports/fields', async (route) => {
    if (unavailable) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: '导出字段暂不可用' }),
      });
    } else await route.continue();
  });
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  await page.getByRole('button', { name: '导出', exact: true }).click();
  const modal = page.getByRole('dialog', { name: /配置商机导出/ });
  await expect(page.getByTestId('projects-export-modal')).toBeVisible();
  const retry = modal.getByRole('button', { name: '重试加载导出字段', exact: true });
  await expect(retry).toBeVisible();
  await expect(modal.getByText('导出字段暂不可用')).toBeVisible();
  await expect(modal.getByText('没有可导出的字段')).toHaveCount(0);
  await expect(modal.getByRole('button', { name: '生成导出文件', exact: true })).toBeDisabled();
  unavailable = false;
  await retry.click();
  await expect(modal.getByRole('button', { name: '生成导出文件', exact: true })).toBeEnabled();
  await expect(modal.getByRole('alert')).toHaveCount(0);
});

import { execFileSync } from 'node:child_process';

// SXSSF uses inline strings, while XSSF uses the shared string table.
function readRows(path: string, format: string): string[][] {
  return JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import csv, json, sys, zipfile, xml.etree.ElementTree as ET
path, fmt = sys.argv[1:]
if fmt == 'csv':
    with open(path,encoding='utf-8-sig',newline='') as f:
        rows=list(csv.reader(f))
else:
    with zipfile.ZipFile(path) as book:
        strings=[''.join(t.itertext()) for t in ET.fromstring(book.read('xl/sharedStrings.xml'))]
        sheet=ET.fromstring(book.read('xl/worksheets/sheet1.xml'))
        assert sheet.find('.//{*}f') is None
        def value(c):
            if c.get('t')=='inlineStr':
                return ''.join(c.find('{*}is').itertext())
            if c.get('t')=='s':
                return strings[int(c.findtext('{*}v'))]
            return c.findtext('{*}v','')
        rows=[[value(c) for c in r.findall('{*}c')] for r in sheet.findall('.//{*}row')]
print(json.dumps(rows))
`,
        path,
        format,
      ],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    ),
  );
}

for (const [route, endpoint] of [
  ['/projects', 'formal-projects/export'],
  ['/revenue', 'revenue/entries/export.csv'],
  ['/scheduling', 'production/plans/export.csv'],
  ['/capability/gewu-devices', 'capability/gewu-devices/export'],
  ...['wangwu', 'agents-live', 'agents-development', 'agent-reviews'].map((k) => [
    '/capability/' + k,
    'capability/' + k + '/export.csv',
  ]),
]) {
  test('双格式导出按拖动后的字段顺序下载 ' + route, async ({ page }) => {
    await page.goto('/projects');
    await chooseActor(page, ids.admin);
    await page.goto(route);
    const button = page.getByRole('button', { name: '导出', exact: true });
    await expect(button).toHaveCount(1);
    let expected: string[][] = [];
    for (const format of ['xlsx', 'csv']) {
      await button.click();
      const modal = page.getByRole('dialog', { name: /导出配置/ });
      await expect(modal.getByRole('radio', { name: 'Excel (.xlsx)' })).toBeChecked();
      if (format === 'csv') await modal.getByRole('radio', { name: 'CSV (.csv)' }).check();
      await modal.getByTestId('column-export-current-visible-btn').click();
      const order = modal.getByTestId('column-export-order-item');
      await expect(order.nth(1)).toBeVisible();
      await modal.getByTestId('column-export-clear-btn').click();
      const fields = modal.getByRole('checkbox');
      await fields.first().check();
      await fields.nth(1).check();
      const before = await order.evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-field')),
      );
      await order.nth(1).dragTo(order.first());
      await expect(order.first()).toHaveAttribute('data-field', before[1]!);
      const request = page.waitForRequest(
        (r) => new URL(r.url()).pathname === '/api/v1/' + endpoint,
      );
      const downloading = page.waitForEvent('download');
      await modal.getByRole('button', { name: '确认导出', exact: true }).click();
      const params = new URL((await request).url()).searchParams;
      expect(params.getAll('format')).toEqual([format]);
      expect(params.has('fields')).toBe(false);
      expect(params.getAll('selectedFields')).toEqual(before.reverse());
      const file = await downloading;
      expect(file.suggestedFilename().endsWith('.' + format)).toBe(true);
      const rows = readRows(await file.path(), format);
      expect(rows[0].length).toBeGreaterThanOrEqual(2);
      expect(rows.every((row) => row.length === rows[0].length)).toBe(true);
      if (format === 'xlsx') expected = rows;
      else
        expect(rows).toEqual(
          expected.map((row) =>
            row.map((value) =>
              (/^[=+@-]/.test(value.trimStart()) &&
                !/^-?[0-9]+(?:\.[0-9]+)?$/.test(value.trimStart())) ||
              /^[\t\r]/.test(value)
                ? "'" + value
                : value,
            ),
          ),
        );
      await expect(modal).toBeHidden();
    }
  });
}

test('全局隐藏所有业务字段时不能回退全量导出', async ({ page }) => {
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  await page.route('**/api/v1/projects/exports/fields', (route) =>
    route.fulfill({ json: { code: 'OK', data: [] } }),
  );
  await page.goto('/opportunities');
  await page.getByTestId('projects-export-btn').click();
  const modal = page.getByTestId('projects-export-modal');
  await expect(modal.getByText('没有可导出的字段')).toBeVisible();
  await expect(modal.getByTestId('projects-export-fields-retry')).toHaveCount(0);
  const generate = modal.getByRole('button', { name: '生成导出文件' });
  await expect(modal.getByRole('checkbox')).toHaveCount(0);
  await expect(generate).toBeDisabled();
  for (const name of ['一键全选', '按当前显示列', '恢复默认']) {
    await modal.getByRole('button', { name, exact: true }).click();
    await expect(modal.getByRole('checkbox')).toHaveCount(0);
    await expect(generate).toBeDisabled();
  }
});
