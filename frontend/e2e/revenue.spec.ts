import { readFile } from 'node:fs/promises';
import {
  getAntdTableRows,
  selectAntdOption,
  fillAntdDatePicker,
  accountAction,
  importSelection,
  chooseImportOption,
} from './antd-helpers';
import { expectImportRules } from './support/importRules';
import { closeOpenDialogs } from './support/modals';
import { submitRecognition } from './support/listFilters';
import { requiredRevenueFields, clearRevenueImportTask } from './support/revenue';
import { randomUUID } from 'node:crypto';
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { ids, chooseActor } from './support/projects';
import { importWorkbook } from './support/importWorkbook';
import type { Entry, Approval, Reference } from '../src/features/revenue/api';
const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
const reviewer = '55555555-5555-4555-8555-555555555555';
const group = '77777777-7777-4777-8777-777777777777';
async function api<T>(
  request: APIRequestContext,
  actor: string,
  path: string,
  data?: unknown,
): Promise<T> {
  const response =
    data === undefined
      ? await request.get(root + path, { headers: { 'X-NDI-Actor-Id': actor } })
      : await request.post(root + path, { headers: { 'X-NDI-Actor-Id': actor }, data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data as T;
}
async function fillSource(page: Page, values: Record<string, string>) {
  const scope = page.getByTestId('create-revenue-page');
  await scope.getByText(/^其他来源字段（共 \d+ 项）$/).click();
  for (const [field, value] of Object.entries(values)) {
    const control = scope.getByLabel(field, { exact: true });
    if (['省份名称', '三化分类', '地市/组织名称'].includes(field))
      await selectAntdOption(page, field, value, { scope });
    else if (field === '月账期' || field === '费用账期')
      await fillAntdDatePicker(page, control, value.replace(/^(\d{4})(\d{2})$/, '$1-$2'));
    else await control.fill(value);
  }
}
test.beforeEach(async ({ request }) => {
  await clearRevenueImportTask(request, ids.admin);
  await clearRevenueImportTask(request, group);
});
test.afterEach(async ({ request }) => {
  await clearRevenueImportTask(request, ids.admin);
  await clearRevenueImportTask(request, group);
});
async function switchActor(page: Page, actor: string) {
  const destination = page.url();
  await closeOpenDialogs(page);
  if (await page.getByTestId('app-account-menu').isVisible())
    await accountAction(page, '切换测试账号');
  await chooseActor(page, actor);
  await expect(page.getByRole('heading', { name: '选择账号', exact: true })).toHaveCount(0);
  await page.goto(destination);
}
const source = (name: string) => ({
  ...requiredRevenueFields,
  月账期: '202610',
  费用账期: '202609',
  省份名称: '本地演示省',
  '地市/组织名称': '本地演示市',
  合同编号: name,
  条款编号: '0001',
  三化分类: '数字化',
  条款金额: '100.00',
  '产品本月计收不含税额/标品含税收入': '10.00',
  项目名称: '来源同名项目',
  客户名称: '来源客户',
  自然客户名称: '来源自然客户',
  '业务号码/项目编号': '000009',
});

test('计收列表创建、认定审核、修改撤销和生效历史', async ({ page, request }, testInfo) => {
  const contract = 'REVENUE-' + randomUUID();
  await page.goto('/revenue');
  await switchActor(page, ids.admin);
  await expect(page.getByRole('heading', { name: '计收列表', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '计收台账', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: /^(?:plus )?新增计收$/ }).click();
  await fillSource(page, {
    ...source(contract),
    条款金额: '123.45',
    '产品本月计收不含税额/标品含税收入': '12.1234567890123456',
  });
  await page.getByRole('button', { name: '创建计收明细', exact: true }).click();
  await expect(
    page.getByText('产品本月计收不含税额/标品含税收入最多15位小数', { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel('产品本月计收不含税额/标品含税收入', { exact: true })
    .fill('12.123456789012345');
  await page.getByRole('button', { name: '创建计收明细', exact: true }).click();
  await expect(page).toHaveURL(/\/revenue\/[0-9a-f-]+$/);
  const id = page.url().split('/').pop()!;
  const sourceDetails = page.getByRole('region', { name: '来源信息', exact: true });
  await expect(
    sourceDetails.getByRole('cell', { name: /条款金额/ }).getByText('123.45', { exact: true }),
  ).toBeVisible();
  await expect(
    sourceDetails
      .getByRole('cell', { name: /产品本月计收不含税额/ })
      .getByText('12.123456789012345', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: '当前生效认定', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '首次认定', exact: true })).toBeEnabled();
  await switchActor(page, ids.reporter);
  await page.goto('/revenue/' + id);
  await expect(page.getByRole('heading', { name: '当前生效认定', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '首次认定', exact: true })).toHaveCount(0);
  await switchActor(page, reviewer);
  await page.goto('/revenue/' + id);
  await page.getByRole('button', { name: '首次认定', exact: true }).click();
  const recognition = page.getByRole('dialog', { name: '首次认定', exact: true });
  await recognition.getByLabel('认定金额（元）', { exact: true }).fill('12.123456789012345');
  await recognition.getByLabel('通报项目名称', { exact: true }).fill('正式通报名称');
  await selectAntdOption(page, '项目状态', '已上线', { scope: recognition });
  await selectAntdOption(page, '对应省分（集成）', '数科', { scope: recognition });
  await selectAntdOption(page, '审核人', '验收集团用户', {
    scope: recognition,
    search: '验收集团用户',
  });
  await submitRecognition(recognition);
  await expect(recognition).toHaveCount(0);
  const current = page
    .getByRole('tabpanel', { name: '来源与认定' })
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '当前生效认定', exact: true }) });
  await expect(current).toContainText('尚无生效认定');
  await switchActor(page, group);
  await page.goto('/approvals?sourceType=REVENUE_RECOGNITION');
  const item = page.getByRole('row').filter({ hasText: '正式通报名称' }).first();
  await item.getByRole('button', { name: '查看详情' }).click();
  await page.screenshot({ path: testInfo.outputPath('revenue-inbox.png'), fullPage: true });
  await page.getByTestId('approval-full-detail-link').click();
  await expect(page).toHaveURL('/revenue/' + id);
  await page.getByRole('tab', { name: /^审核申请/ }).click();
  await page.getByRole('button', { name: '通过', exact: true }).click();
  const approval = page.getByRole('dialog', { name: '通过计收认定申请', exact: true });
  await approval.getByRole('button', { name: '确认', exact: true }).click();
  await expect(approval).toHaveCount(0);
  await page.getByRole('tab', { name: '来源与认定', exact: true }).click();
  await expect(current).toContainText('12.123456789012345');
  await expect(current).toContainText('已上线');
  await expect(current).toContainText('数科');
  await switchActor(page, reviewer);
  await page.goto('/revenue/' + id);
  await page.getByRole('button', { name: '修改认定', exact: true }).click();
  const edit = page.getByRole('dialog', { name: '修改认定', exact: true });
  await edit.getByLabel('认定金额（元）', { exact: true }).fill('90');
  await selectAntdOption(page, '审核人', '验收集团用户', { scope: edit });
  await submitRecognition(edit);
  await expect(edit).toHaveCount(0);
  await expect(current).toContainText('12.123456789012345');
  await page.getByRole('tab', { name: /^审核申请/ }).click();
  await page.getByRole('button', { name: '撤销申请', exact: true }).click();
  const withdraw = page.getByRole('dialog', { name: '撤销计收认定申请', exact: true });
  await withdraw.getByRole('button', { name: '确认', exact: true }).click();
  await expect(withdraw).toHaveCount(0);
  await page.getByRole('tab', { name: '来源与认定', exact: true }).click();
  await expect(current).toContainText('12.123456789012345');
  const detail = await api<Entry>(request, ids.admin, '/' + id);
  expect(detail.recognition!.amount).toBe('12.123456789012345');
  await page.screenshot({
    path: testInfo.outputPath('revenue-recognition-detail.png'),
    fullPage: true,
  });
  await page.goto('/revenue?search=' + contract);
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '计收明细清单', exact: true })),
  ).toHaveCount(1);
  await page
    .getByRole('table', { name: '计收明细清单', exact: true })
    .getByRole('button', { name: '详情', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .filter({ has: page.getByRole('tab', { name: '来源与认定', exact: true }) })
    .getByRole('button', { name: '关闭', exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(new RegExp('search=' + contract));
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '计收明细清单', exact: true })),
  ).toHaveCount(1);
});

test('集团三步导入33字段、修正重复条款、只导入一次；省市填报角色无导入权限', async ({
  page,
  request,
}, testInfo) => {
  const contract = 'IMPORT-' + randomUUID();
  const reference = await api<Reference>(request, ids.admin, '/reference-data');
  expect(reference.fields).toHaveLength(33);
  const first = Object.fromEntries(
    reference.fields.map((f) => [f, source(contract)[f as keyof ReturnType<typeof source>] ?? '']),
  );
  const second = { ...first, 产品名称: '' };
  await page.goto('/revenue');
  await switchActor(page, group);
  await page.getByRole('link', { name: /^(?:upload )?计收导入$/ }).click();
  await expectImportRules(
    page,
    'upload',
    '金额以元填写，最多15位小数，超过15位有效数字请用文本单元格，支持负数冲减。必填费用账期、省份、产品名称和三化分类；数字化、智能化还须填写合同编号。网络化须有直接认定权限，并填写业务号码/项目编号、非零认定金额和对应省分（集成）。填写有效认定金额时，数字化、智能化须同时补齐通报项目名称、项目状态及对应省分（集成）。接口人须选择审核人。',
  );
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '计收.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([first, first, second]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await expect(
    importSelection(page.getByRole('combobox', { name: '映射：认定金额', exact: true })),
  ).toHaveAttribute('data-import-value', '');
  const amountMapping = page.getByRole('combobox', { name: '映射：产品名称', exact: true });
  await chooseImportOption(page, amountMapping, '不映射');
  await expect(page.getByRole('button', { name: '下一步：开始预检', exact: true })).toBeDisabled();
  await chooseImportOption(page, amountMapping, '产品名称');
  const categoryMapping = page.getByRole('combobox', { name: '映射：三化分类', exact: true });
  await chooseImportOption(page, categoryMapping, '不映射');
  await expect(page.getByRole('button', { name: '下一步：开始预检', exact: true })).toBeDisabled();
  await chooseImportOption(page, categoryMapping, '三化分类');

  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expectImportRules(
    page,
    'preview',
    '金额依次显示条款金额、来源计收金额和认定金额，最多15位小数，超限报错。',
  );
  const row5 = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: '查看／修正第 5 行', exact: true }) });
  await expect(row5).toContainText('产品名称必填');
  await expect(row5).toContainText('与文件内前序记录重复：业务唯一键相同');
  await page.getByRole('button', { name: '查看／修正第 5 行', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '修正第 5 行', exact: true });
  await expect(
    dialog
      .getByRole('group', { name: '账期与归属', exact: true })
      .getByTestId('import-group-title'),
  ).toHaveText('账期与归属');
  await dialog.getByLabel('产品名称', { exact: true }).fill('修正产品');
  await dialog.getByLabel('条款编号', { exact: true }).fill('0002');
  await dialog.getByRole('button', { name: '保存并重新校验', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('revenue-import-preview.png'),
    fullPage: false,
  });
  await page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  await page.goto('/revenue?search=' + contract);
  const details = page
    .getByRole('table', { name: '计收明细清单', exact: true })
    .filter({ has: page.locator('tbody') });
  await expect(getAntdTableRows(details)).toHaveCount(2);
  await switchActor(page, ids.reporter);
  await page.goto('/revenue');
  await expect(details).toBeVisible();
  await expect(page.getByText('正在加载…')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^(?:upload )?计收导入$/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^(?:plus )?新增计收$/ })).toHaveCount(0);
  const denied = await request.get(root + '/imports/task', {
    headers: { 'X-NDI-Actor-Id': ids.reporter },
  });
  expect(denied.status()).toBe(403);
  const leaderDenied = await request.get(root + '/imports/task', {
    headers: { 'X-NDI-Actor-Id': ids.leader },
  });
  expect(leaderDenied.status()).toBe(403);
});

test('具体组织由集团审核，省分不能因集成省分而取得权限', async ({ page, request }, testInfo) => {
  const row = {
    ...source('ORG-' + randomUUID()),
    省份名称: '具体组织',
    '地市/组织名称': '测试组织全称',
  };
  const entry = await api<Entry>(request, ids.admin, '', { source: row });
  await page.goto('/revenue');
  await switchActor(page, reviewer);
  await page.goto('/revenue/' + entry.id);
  await page.getByRole('button', { name: '首次认定', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '首次认定', exact: true });
  await selectAntdOption(page, '审核人', '验收集团用户', { scope: dialog });
  await dialog.getByLabel('认定金额（元）', { exact: true }).fill('0');
  await dialog.getByLabel('通报项目名称', { exact: true }).fill('组织通报');
  await selectAntdOption(page, '对应省分（集成）', '本地演示省', { scope: dialog });
  await dialog.getByRole('button', { name: '提交认定申请', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('认定金额须大于零');
  await dialog.getByLabel('认定金额（元）', { exact: true }).fill('101');
  await submitRecognition(dialog);
  await expect(dialog).toHaveCount(0);
  const pending = await api<Entry>(request, reviewer, '/' + entry.id);
  expect(pending.recognition).toBeNull();
  const [approval] = await api<Approval[]>(request, reviewer, `/${entry.id}/requests`);
  const saved = await api<Entry>(request, group, `/requests/${approval.id}/decision`, {
    entryVersion: pending.version,
    requestVersion: approval.version,
    decision: 'APPROVED',
  });
  expect(Number(saved.recognition!.amount)).toBe(101);
  const denied = await request.get(root + '/' + entry.id, {
    headers: { 'X-NDI-Actor-Id': ids.reporter },
  });
  expect(denied.status()).toBe(403);
  await switchActor(page, ids.reporter);
  await page.goto('/notifications?source=REVENUE');
  await expect(page.getByTestId('notifications-filter-source').getByText('计收通知')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('revenue-notifications.png'), fullPage: true });
});

test('创建和导入统一按七字段查重，费用账期不同可共存', async ({ page, request }, testInfo) => {
  const contract = 'SEVEN-KEY-' + randomUUID();
  const first = source(contract);
  await api<Entry>(request, ids.admin, '', { source: first });
  await page.goto('/revenue/new');
  await switchActor(page, ids.admin);
  await fillSource(page, { ...first, 费用账期: '2026-08' });
  await page.getByRole('button', { name: '创建计收明细', exact: true }).click();
  await expect(page).toHaveURL(/\/revenue\/[0-9a-f-]+$/);
  const repeated = await request.post(root, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: { source: { ...first, 费用账期: '2026-08' } },
  });
  expect(repeated.status()).toBe(409);
  await page.goto('/revenue/import');
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '七字段.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([
      { ...first, 产品编码: '' },
      { ...first, '业务号码/项目编号': '000011' },
      { ...first, 自然客户名称: '新增自然客户' },
      { ...first, 产品编码: '000012' },
      { ...first, 费用账期: '202607' },
      { ...first, 费用账期: '2026-07' },
      { ...first, '业务号码/项目编号': '000011' },
    ]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expect(page.getByText('系统内已存在相同业务唯一键的记录', { exact: true })).toBeVisible();
  await expect(
    page.getByText('与文件内前序记录重复：业务唯一键相同', { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
  const locationDialog = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
  const province = locationDialog.getByRole('combobox', { name: '省份名称', exact: true });
  const city = locationDialog.getByRole('combobox', { name: '地市/组织名称', exact: true });
  await chooseImportOption(page, province, '--');
  await expect(importSelection(city)).toHaveAttribute('data-import-value', '');
  await province.click();
  await province.fill('本地演示');
  const popup = page.locator('.ant-select-dropdown:visible');
  await popup.getByRole('option', { name: '本地演示省', exact: true }).click();
  await expect(popup).toHaveCount(0);
  await chooseImportOption(page, city, '本地演示市');
  await page.keyboard.press('Escape');
  await expect(locationDialog).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出预检失败原始数据' }).click();
  expect((await download).suggestedFilename()).toMatch(/预检失败原始数据\.xlsx$/);
  await page.screenshot({ path: testInfo.outputPath('seven-key-preview.png'), fullPage: true });
  await page.getByRole('button', { name: '确认导入 4 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  await page.goto('/revenue?search=' + contract);
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '计收明细清单', exact: true })),
  ).toHaveCount(6);
});

test('数科固定组织、无审签日期与导入修正使用一致选项', async ({ page, request }, testInfo) => {
  const contract = 'DS-OPTIONS-' + randomUUID();
  await page.goto('/revenue/new');
  await switchActor(page, ids.admin);
  const scope = page.getByTestId('create-revenue-page');
  await expect(scope.locator('form')).toBeVisible({ timeout: 10000 });
  await selectAntdOption(page, '省份名称', '数科', { scope });
  const organization = scope
    .locator('.ant-select')
    .filter({ has: page.getByRole('combobox', { name: '地市/组织名称', exact: true }) });
  await expect(organization).toContainText('联通数字科技有限公司本部');
  await organization.click();
  await expect(
    page.locator('.ant-select-dropdown:visible .ant-select-item-option-content'),
  ).toHaveText(['联通数字科技有限公司本部']);
  await organization.getByRole('combobox').press('Escape');
  await scope.getByText(/^其他来源字段（共 \d+ 项）$/).click();
  const fillMonth = async (label: string, value: string) => {
    const input = scope.getByLabel(label, { exact: true });
    const openPicker = scope
      .locator('.ant-picker-open')
      .filter({ has: page.getByLabel(label, { exact: true }) });
    const panel = page.locator('.ant-picker-dropdown:visible .ant-picker-month-panel');
    await input.click();
    await expect(panel).toBeVisible();
    await input.fill(value);
    await input.press('Enter');
    // 退出动画期间面板仍可见，向已关闭的控件发 Escape 会触发抽屉的放弃修改确认。
    if (await openPicker.isVisible()) await input.blur();
    await expect(panel).toBeHidden();
    await expect(input).toHaveValue(value);
    await expect(page.getByRole('dialog', { name: '放弃未保存的修改？' })).toHaveCount(0);
  };
  await fillMonth('月账期', '2026-11');
  await scope.getByLabel('合同编号', { exact: true }).fill(contract);
  await fillMonth('费用账期', '2026-10');
  await scope.getByLabel('业务号码/项目编号', { exact: true }).fill('000042');
  await scope.getByLabel('产品名称', { exact: true }).fill('数科产品');
  await scope.getByLabel('条款编号', { exact: true }).fill('001');
  await scope.getByLabel('自然客户名称', { exact: true }).fill('数科自然客户');
  await selectAntdOption(page, '三化分类', '数字化', { scope });
  await scope.getByLabel('条款金额', { exact: true }).fill('100');
  await scope.getByLabel('产品本月计收不含税额/标品含税收入', { exact: true }).fill('10');
  await scope.getByLabel('审签日期', { exact: true }).fill('--');
  await page.getByRole('button', { name: '创建计收明细', exact: true }).click();
  await expect(page).toHaveURL(/\/revenue\/[0-9a-f-]+$/);
  const entry = await api<Entry>(request, ids.admin, '/' + page.url().split('/').pop()!);
  expect(entry.source).toMatchObject({
    省份名称: '数科',
    '地市/组织名称': '联通数字科技有限公司本部',
    审签日期: '',
  });
  await page.goto('/revenue?province=DS_TECH&search=' + contract);
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '计收明细清单', exact: true })),
  ).toHaveCount(1);
  await page.goto('/revenue?province=ORGANIZATION&search=' + contract);
  await expect(
    page.getByRole('heading', { name: '计收明细 共 0 条 · 元', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('table', { name: '计收明细清单', exact: true })
      .locator('tbody tr.ant-table-row'),
  ).toHaveCount(0);
  await page.goto('/revenue/import');
  const record = {
    ...requiredRevenueFields,
    月账期: '202611',
    省份名称: '数科',
    '地市/组织名称': '其他组织',
    合同编号: contract + '-IMPORT',
    自然客户名称: '数科自然客户',
    条款编号: '001',
    三化分类: '数字化',
    条款金额: '100',
    '产品本月计收不含税额/标品含税收入': '10',
    审签日期: '--',
  };
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '数科.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([record]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await page
    .getByRole('group', { name: '预检状态筛选', exact: true })
    .getByRole('tab', { name: /^失败/ })
    .click();
  await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
  await chooseImportOption(
    page,
    dialog.getByRole('combobox', { name: '地市/组织名称', exact: true }),
    '联通数字科技有限公司本部',
  );
  await dialog.getByRole('button', { name: '保存并重新校验', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('暂无符合筛选条件的数据', { exact: true })).toBeVisible();
  await page
    .getByRole('group', { name: '预检状态筛选', exact: true })
    .getByRole('tab', { name: /^预检通过/ })
    .click();
  await page.screenshot({ path: testInfo.outputPath('digital-tech-options.png'), fullPage: true });
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
});

test('数字条款归一后四字段查重，创建与导入支持常见审签日期时间', async ({
  page,
  request,
}, testInfo) => {
  const contract = 'NORMALIZE-' + randomUUID();
  const first = { ...source(contract), 条款编号: '002', 审签日期: '2026-07-20 00:00:00' };
  await page.goto('/revenue/new');
  await switchActor(page, ids.admin);
  await fillSource(page, first);
  await page.getByRole('button', { name: '创建计收明细', exact: true }).click();
  await expect(page).toHaveURL(/\/revenue\/[0-9a-f-]+$/);
  const saved = await api<Entry>(request, ids.admin, '/' + page.url().split('/').pop()!);
  expect(saved.clauseNo).toBe('2');
  expect(saved.source).toMatchObject({
    条款编号: '2',
    审签日期: '2026-07-20',
    合同编号: contract,
    '业务号码/项目编号': '000009',
  });
  const duplicate = await request.post(root, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: { source: { ...first, 条款编号: '2' } },
  });
  expect(duplicate.status()).toBe(409);
  const noClause = await api<Entry>(request, ids.admin, '', {
    source: { ...first, 条款编号: '--', 审签日期: '--' },
  });
  expect(noClause.clauseNo).toBe('');
  expect(noClause.source['审签日期']).toBe('');
  await page.goto('/revenue/import');
  const imported = { ...first, 合同编号: contract + '-IMPORT', 审签日期: '2026/7/20 0:00:00' };
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '条款与日期.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([
      imported,
      { ...imported, 条款编号: '2' },
      { ...first, 条款编号: '0002' },
    ]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expect(
    page.getByText('与文件内前序记录重复：业务唯一键相同', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('系统内已存在相同业务唯一键的记录', { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('clause-date-normalization.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const list = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + contract + '-IMPORT');
  expect(list.items).toHaveLength(1);
  expect(list.items[0].clauseNo).toBe('2');
  expect(list.items[0].source['审签日期']).toBe('2026-07-20');
});

test('计收新增校验必填及条件必填来源字段，导入可修正缺失的产品名称', async ({ page, request }) => {
  const contract = 'REQUIRED-' + randomUUID();
  await page.goto('/revenue/new');
  await switchActor(page, ids.admin);
  for (const field of ['费用账期', '省份名称', '三化分类', '产品名称']) {
    const form = page.getByTestId('create-revenue-page');
    await expect(
      form
        .locator('label.ant-form-item-required')
        .filter({ hasText: new RegExp('^' + field + '$') }),
    ).toBeVisible();
    if (field === '产品名称')
      await expect(form.getByLabel(field, { exact: true })).toHaveAttribute('required', '');
    const invalid = await request.post(root, {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: { source: { ...source(contract), [field]: '   ' } },
    });
    expect(invalid.status()).toBe(400);
    expect(await invalid.text()).toContain(field + '必填');
  }
  const scope = page.getByTestId('create-revenue-page');
  const categorySelect = scope.getByRole('combobox', { name: '三化分类', exact: true });
  await expect(
    scope
      .locator('.ant-select')
      .filter({ has: page.getByRole('combobox', { name: '三化分类', exact: true }) }),
  ).toHaveText('请选择三化分类');
  await categorySelect.click();
  await expect(
    page.locator('.ant-select-dropdown:visible .ant-select-item-option-content'),
  ).toHaveText(['网络化', '数字化', '智能化']);
  await categorySelect.press('Escape');
  for (const category of ['数字化', '智能化']) {
    await selectAntdOption(page, '三化分类', category, { scope });
    const contractInput = scope.getByLabel('合同编号', { exact: true });
    await expect(contractInput).toHaveAttribute('required', '');
    const response = await request.post(root, {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: {
        source: {
          ...source(contract),
          三化分类: category,
          合同编号: '',
          '地市/组织名称': '',
          '业务号码/项目编号': '',
          月账期: '',
          条款金额: '',
          '产品本月计收不含税额/标品含税收入': '',
        },
      },
    });
    expect(response.status()).toBe(400);
    expect(await response.text()).toContain('合同编号必填');
  }
  await selectAntdOption(page, '三化分类', '网络化', { scope });
  const number = scope.getByTestId('revenue-business-number-input');
  await expect(number).toHaveAttribute('required', '');
  await expect(scope.getByLabel('合同编号', { exact: true })).not.toHaveAttribute('required', '');
  await number.fill('   ');
  await expect(scope.getByText('业务号码/项目编号必填（网络化）')).toBeVisible();
  await number.fill('000042');
  await expect(number).not.toHaveAttribute('aria-invalid', 'true');
  const networkManual = await request.post(root, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: {
      source: {
        ...source(contract),
        三化分类: '网络化',
        '业务号码/项目编号': '   ',
        合同编号: '',
      },
    },
  });
  expect(networkManual.status()).toBe(400);
  expect(await networkManual.text()).toContain('业务号码/项目编号必填（网络化）');
  await page.goto('/revenue/import');
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '必填来源字段.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([{ ...source(contract), 产品名称: '--' }]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  const field = page.getByRole('combobox', { name: '映射：产品名称', exact: true });
  await chooseImportOption(page, field, '不映射');
  const preview = page.getByRole('button', { name: '下一步：开始预检', exact: true });
  await expect(preview).toBeDisabled();
  await chooseImportOption(page, field, '产品名称');
  await preview.click();
  await expect(
    page
      .getByRole('row')
      .filter({ has: page.getByRole('button', { name: '查看／修正第 3 行', exact: true }) }),
  ).toContainText('产品名称必填');
  await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
  await expect(editor.getByRole('textbox', { name: '产品名称', exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(editor.getByRole('alert').filter({ hasText: '产品名称必填' })).toBeVisible();
  await editor.getByRole('textbox', { name: '产品名称', exact: true }).fill('修正产品');
  await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const listing = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + contract);
  expect(listing.items[0].source).toMatchObject({ 产品名称: '修正产品', 费用账期: '2026-09' });
});

test('计收工作簿有同名项目列时自动识别表头并可分别映射', async ({ page, request }) => {
  const contract = 'DUP-HEADER-' + randomUUID();
  await page.goto('/revenue/import');
  await switchActor(page, ids.admin);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '同名表头.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(
      [
        {
          ...source(contract),
          省份名称: '广东',
          '地市/组织名称': '广州',
          认定金额: '50',
          项目状态: '已上线',
          第二项目名称: '通报验收项目',
          三化分类: '网络化',
          '对应省分（集成）': '数智',
        },
      ],
      { 第二项目名称: '项目名称' },
    ),
  });
  await expect(
    importSelection(page.getByRole('combobox', { name: '工作表', exact: true })),
  ).toHaveAttribute('data-import-value', '验收工作表');
  await expect(
    importSelection(page.getByRole('combobox', { name: '表头行', exact: true })),
  ).toHaveAttribute('data-import-value', '2');
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await expect(
    importSelection(page.getByRole('combobox', { name: '映射：项目名称', exact: true })),
  ).toHaveAttribute('data-import-value', /^项目名称（.+列）$/);
  await expect(
    importSelection(page.getByRole('combobox', { name: '映射：项目状态', exact: true })),
  ).toHaveAttribute('data-import-value', '项目状态');
  const reported = page.getByRole('combobox', { name: '映射：通报项目名称', exact: true });
  await expect(importSelection(reported)).toHaveAttribute('data-import-value', '');
  await reported.click();
  const duplicate = page
    .locator('.ant-select-dropdown:visible')
    .getByRole('option', { name: /^项目名称（.+列）$/ })
    .last();
  await expect(duplicate).toBeVisible();
  await duplicate.click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const result = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + contract);
  expect(result.items[0].source).toMatchObject({
    项目名称: '来源同名项目',
    省份名称: '广东省',
    '地市/组织名称': '广州市',
  });
  expect(result.items[0].recognition?.projectStatus).toBe('已上线');
  expect(result.items[0].recognition?.integratedOrganization).toBe('数智');
  expect(result.items[0].recognition?.reportedProjectName).toBe('通报验收项目');
});

test('集团导入数字化和智能化时四项认定信息直接生效', async ({ page, request }) => {
  const prefix = 'IMPORT-RECOGNIZED-' + randomUUID();
  const rows = ['数字化', '智能化'].map((category) => ({
    ...source(prefix + '-' + category),
    三化分类: category,
    认定金额: '23.50',
    通报项目名称: category + '导入验收',
    项目状态: '已上线',
    '对应省分（集成）': '数智',
  }));
  await page.goto('/revenue/import');
  await switchActor(page, group);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '直接认定.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(rows),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const { items } = await api<{ items: Entry[] }>(request, group, '?search=' + prefix);
  expect(items).toHaveLength(2);
  for (const item of items) {
    expect(item.state).toBe('RECOGNIZED');
    expect(Number(item.recognition?.amount)).toBe(23.5);
    expect(item.recognition).toMatchObject({
      reportedProjectName: item.source['三化分类'] + '导入验收',
      projectStatus: '已上线',
      integratedOrganization: '数智',
    });
  }
});

test('网络化导入允许取消合同编号映射，其他分类预检报错', async ({ page, request }) => {
  const prefix = 'IMPORT-NO-CONTRACT-' + randomUUID();
  const rows = ['网络化', '数字化', '智能化'].map((category) => ({
    ...source(prefix + '-' + category),
    '业务号码/项目编号': prefix + '-' + category,
    三化分类: category,
    认定金额: '23.50',
    '对应省分（集成）': '数智',
  }));
  await page.goto('/revenue/import');
  await switchActor(page, ids.admin);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '分类合同编号.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(rows),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await expect(
    importSelection(page.getByRole('combobox', { name: '映射：通报项目名称', exact: true })),
  ).toHaveAttribute('data-import-value', '');
  const contract = page.getByRole('combobox', { name: '映射：合同编号', exact: true });
  await expect(page.getByText('网络化必填，去除首尾空白')).toBeVisible();
  await expect(page.getByText('网络化可留空，数字化、智能化必填')).toBeVisible();
  await chooseImportOption(page, contract, '不映射');
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expect(page.getByRole('cell', { name: /合同编号必填/ })).toHaveCount(2);
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const { items } = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + prefix);
  expect(items).toHaveLength(1);
  expect(items[0].source['三化分类']).toBe('网络化');
  expect(items[0].state).toBe('RECOGNIZED');
  expect(items[0].contractNo).toBe('');
  expect(items[0].recognition?.reportedProjectName).toBe('');
  expect(Number(items[0].recognition?.amount)).toBe(23.5);
});

test('混合工作簿预检按归属和分类校验地市，并导入负金额冲减', async ({ page, request }, info) => {
  // 负数冲减断言覆盖完整年度，合同号隔离不足以防止跨浏览器累计。
  const year = ({ desktop: '2097', chrome: '2094', firefox: '2095', edge: '2096' } as const)[
    info.project.name as 'desktop' | 'chrome' | 'firefox' | 'edge'
  ];
  expect(year, '每个浏览器使用独立统计年度').toBeTruthy();
  const feeMonth = year + '-02';
  const prefix = 'IMPORT-OFFSET-' + randomUUID();
  const row = (index: number, category: string, province: string, city: string) => ({
    ...source(prefix + '-' + index),
    费用账期: feeMonth,
    省份名称: province,
    '地市/组织名称': city,
    三化分类: category,
    条款金额: '-12.345',
    '产品本月计收不含税额/标品含税收入': '12.345',
    认定金额: '-123450.345',
    通报项目名称: category === '网络化' ? '' : '冲减验收',
    项目状态: category === '网络化' ? '' : '已上线',
    // 数智是集成组织，标准省份可从来源归属，未配置归属的组织须显式指定省分。
    '对应省分（集成）': province === '本地演示省' ? '数智' : '本地演示省',
  });
  await page.goto('/revenue/import');
  await switchActor(page, ids.admin);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '计收冲减及归属.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([
      row(1, '网络化', '本地演示省', ''),
      row(2, '网络化', '本地演示省', '--'),
      row(3, '数字化', '本地演示省', '  '),
      row(4, '智能化', '本地演示省', '--'),
      row(5, '网络化', '具体组织', '--'),
      row(6, '智能化', '数科', ''),
    ]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  const city = page.getByRole('combobox', { name: '映射：地市/组织名称', exact: true });
  await expect(page.getByRole('row').filter({ has: city })).toContainText('条件必填');
  await page.screenshot({ path: info.outputPath('revenue-offset-mapping.png') });
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expect(page.getByRole('cell', { name: /具体组织须填写组织全称/ })).toHaveCount(1);
  await page.getByRole('button', { name: '查看／修正第 7 行', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '修正第 7 行', exact: true });
  await editor.getByLabel('地市/组织名称', { exact: true }).fill('测试冲减组织');
  await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('cell', { name: /具体组织须填写组织全称/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('revenue-offset-preview.png') });
  await page.getByRole('button', { name: '确认导入 6 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const { items, summary } = await api<{ items: Entry[]; summary: { recognizedAmount: string } }>(
    request,
    ids.admin,
    '?search=' + prefix + '&feeMonth=' + feeMonth,
  );
  expect(items).toHaveLength(6);
  expect(summary.recognizedAmount).toBe('-740702.07');
  for (const item of items) {
    expect(item.state).toBe('RECOGNIZED');
    expect(item.source['条款金额']).toBe('-12.345');
    expect(item.source['产品本月计收不含税额/标品含税收入']).toBe('12.345');
    expect(item.recognition?.amount).toBe('-123450.345');
    if (item.source['省份名称'] === '本地演示省') expect(item.source['地市/组织名称']).toBe('');
    if (item.source['省份名称'] === '具体组织')
      expect(item.source['地市/组织名称']).toBe('测试冲减组织');
    if (item.source['省份名称'] === '数科')
      expect(item.source['地市/组织名称']).toBe('联通数字科技有限公司本部');
  }

  const plan = await request.post('http://127.0.0.1:18080/api/v1/production/plans', {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: {
      reviewerName: '冲减验收',
      planMonth: feeMonth,
      provinceId: ids.province,
      cityId: ids.city,
      projectName: prefix,
      networkOrderAmount: 100,
    },
  });
  expect(plan.ok(), await plan.text()).toBe(true);
  await page.goto('/workbench/scheduling?year=' + year);
  const metrics = page.getByRole('region', { name: '累计指标' });
  await expect(metrics.getByTestId('dashboard-kpi')).toHaveCount(6);
  const recognizedMetric = metrics.getByTestId('dashboard-kpi').filter({ hasText: '累计计收金额' });
  await expect(recognizedMetric).toHaveAttribute('title', '-74.07 万元');
  await expect(recognizedMetric.getByTestId('reading')).toHaveText('-74.07万元');
  const rateMetric = metrics.getByTestId('dashboard-kpi').filter({ hasText: '兑现率' });
  await expect(rateMetric).toContainText('-74.1%');
  await expect(page.getByRole('region', { name: '各省排产与计收', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '月度排产与计收趋势' })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('scheduling-negative-trend.png') });
});

test('标准省份网络化记录无需映射地市即可确认导入', async ({ page, request }) => {
  const contract = 'IMPORT-NO-CITY-' + randomUUID();
  await page.goto('/revenue/import');
  await switchActor(page, ids.admin);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '网络化未映射地市.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([
      {
        ...source(contract),
        三化分类: '网络化',
        认定金额: '-0.005',
        '对应省分（集成）': '数智',
      },
    ]),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await chooseImportOption(
    page,
    page.getByRole('combobox', { name: '映射：地市/组织名称', exact: true }),
    '不映射',
  );
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const { items } = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + contract);
  expect(items).toHaveLength(1);
  expect(items[0].source['地市/组织名称']).toBe('');
  expect(items[0].recognition?.amount).toBe('-0.005');
});

test('计收十五位文本导入、精确合计和 CSV 原值回读', async ({ page, request }, info) => {
  const prefix = 'EXACT-' + randomUUID();
  const rows = ['12.123456789012345', '123.45'].map((value, index) => ({
    ...source(prefix + '-' + index),
    条款金额: value,
    '产品本月计收不含税额/标品含税收入': value,
    认定金额: value,
    通报项目名称: prefix,
    项目状态: '已上线',
    '对应省分（集成）': '数智',
  }));
  await page.goto('/revenue/import');
  await switchActor(page, ids.admin);
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '高精度计收.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(rows),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expect(
    page.getByText('12.123456789012345 / 12.123456789012345 / 12.123456789012345 元', {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true }).click();
  await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  const { items } = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + prefix);
  expect(items).toHaveLength(2);
  for (const row of rows) {
    const entry = items.find((e) => e.contractNo === row.合同编号);
    expect(entry?.recognition?.amount).toBe(row.认定金额);
    expect(entry?.sourceAmount).toBe(row.认定金额);
    expect(entry?.clauseAmount).toBe(row.认定金额);
  }
  await page.goto('/revenue?search=' + prefix);
  await expect(page.getByRole('region', { name: '当前筛选汇总' })).toContainText(
    '135.573456789012345',
  );
  await expect(page.getByRole('table', { name: '计收明细清单' }).locator('tfoot')).toContainText(
    '135.573456789012345',
  );
  await page.getByTestId('ledger-export-csv-btn-revenue').click();
  const exportModal = page.getByTestId('ledger-export-csv-modal-revenue');
  await expect(exportModal).toBeVisible();
  const download = page.waitForEvent('download');
  await exportModal.getByRole('button', { name: '确认导出 CSV', exact: true }).click();
  const path = info.outputPath('计收.csv');
  await (await download).saveAs(path);
  const lines = (await readFile(path, 'utf8')).trim().split(/\r?\n/);
  expect(lines).toHaveLength(3);
  for (const row of rows) {
    const line = lines.find((text) => text.includes(row.合同编号));
    expect(line?.split('"' + row.认定金额 + '"')).toHaveLength(4);
  }
});
