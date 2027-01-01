import { readFile } from 'node:fs/promises';
import {
  getAntdTableRows,
  selectAntdOption,
  fillAntdDatePicker,
  accountAction,
  importSelection,
  chooseImportOption,
  closeAllOverlays,
  resolveAntdSelect,
  selectAntdMultiOptions,
  expandSidebarGroup,
  attachAntdConsoleGuard,
} from './antd-helpers';
import { expectImportRules } from './support/importRules';
import { closeOpenDialogs } from './support/modals';
import { submitRecognition, chooseListOptions } from './support/listFilters';
import { requiredRevenueFields, clearRevenueImportTask } from './support/revenue';
import { randomUUID } from 'node:crypto';
import { test, expect, type APIRequestContext, type Page, type Locator } from '@playwright/test';
import { ids, chooseActor, get } from './support/projects';
import { importWorkbook } from './support/importWorkbook';
import { type Entry, type Approval, type Reference } from '../src/features/revenue/api';
import { assertFrozenCockpit } from './support/workbench';
import { revenueAmount, revenueSmartMoney } from '../src/features/revenue-cockpit/format';
import { type ReferenceData } from '../src/shared/projects/types';
import { type AnnualOverview } from '../src/features/revenue-cockpit/annualOverview';
import { checkLedgerViewport, scrollLedger } from './support/ledgerViewport';

const duplicateReason =
  '数字化、智能化计收的费用账期、合同编号、条款编号、业务号码/项目编号、自然客户名称、产品编码与产品名称七项相同，不能重复录入';
const fileDuplicate = '与文件内前序记录重复：' + duplicateReason;
const existingDuplicate = '系统内已存在相同记录：' + duplicateReason;

test.describe('revenue', () => {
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
  async function switchActor(page: Page, actor: string, destination = page.url()) {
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
    await switchActor(page, ids.reporter, '/revenue/' + id);
    await expect(page.getByRole('heading', { name: '当前生效认定', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '首次认定', exact: true })).toHaveCount(0);
    await switchActor(page, reviewer, '/revenue/' + id);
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
    await switchActor(page, group, '/approvals?sourceType=REVENUE_RECOGNITION');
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
    await switchActor(page, reviewer, '/revenue/' + id);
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
      reference.fields.map((f) => [
        f,
        source(contract)[f as keyof ReturnType<typeof source>] ?? '',
      ]),
    );
    const second = { ...first, 产品名称: '' };
    await page.goto('/revenue');
    await switchActor(page, group);
    await page.getByRole('link', { name: /^(?:upload )?计收导入$/ }).click();
    await expectImportRules(
      page,
      'upload',
      '金额以元填写，最多15位小数，超过15位有效数字请用文本单元格，支持负数冲减。必填费用账期、省份、产品名称和三化分类；合同编号与业务号码/项目编号至少填写一项，同时填写优先合同编号。网络化须有直接认定权限，并填写非零认定金额和对应省分（集成）。填写有效认定金额时，数字化、智能化须同时补齐通报项目名称、项目状态及对应省分（集成）。接口人须选择审核人。',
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
    await expect(
      page.getByRole('button', { name: '下一步：开始预检', exact: true }),
    ).toBeDisabled();
    await chooseImportOption(page, amountMapping, '产品名称');
    const categoryMapping = page.getByRole('combobox', { name: '映射：三化分类', exact: true });
    await chooseImportOption(page, categoryMapping, '不映射');
    await expect(
      page.getByRole('button', { name: '下一步：开始预检', exact: true }),
    ).toBeDisabled();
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
    await expect(row5).not.toContainText('与文件内前序记录重复');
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
    await expect(
      page.getByTestId('notifications-filter-source').getByText('计收通知'),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('revenue-notifications.png'),
      fullPage: true,
    });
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
        { ...first, 产品名称: '另一产品' },
        { ...first, 产品名称: '  另一产品  ' },
        { ...first, 费用账期: '202607' },
        { ...first, 费用账期: '2026-07' },
        { ...first, '业务号码/项目编号': '000011' },
      ]),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(page.getByText(existingDuplicate, { exact: true })).toBeVisible();
    await expect(page.getByText(fileDuplicate, { exact: true })).toHaveCount(3);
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
    await page.getByRole('button', { name: '确认导入 5 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    await page.goto('/revenue?search=' + contract);
    await expect(
      getAntdTableRows(page.getByRole('table', { name: '计收明细清单', exact: true })),
    ).toHaveCount(7);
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
    await page.screenshot({
      path: testInfo.outputPath('digital-tech-options.png'),
      fullPage: true,
    });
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
    await expect(page.getByText(fileDuplicate, { exact: true })).toBeVisible();
    await expect(page.getByText(existingDuplicate, { exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('clause-date-normalization.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    const list = await api<{ items: Entry[] }>(
      request,
      ids.admin,
      '?search=' + contract + '-IMPORT',
    );
    expect(list.items).toHaveLength(1);
    expect(list.items[0].clauseNo).toBe('2');
    expect(list.items[0].source['审签日期']).toBe('2026-07-20');
  });

  test('计收新增校验必填及条件必填来源字段，导入可修正缺失的产品名称', async ({
    page,
    request,
  }) => {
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
      await expect(contractInput).not.toHaveAttribute('required', '');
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
      expect(await response.text()).toContain('至少填写一项');
    }
    await selectAntdOption(page, '三化分类', '网络化', { scope });
    const number = scope.getByTestId('revenue-business-number-input');
    await expect(number).not.toHaveAttribute('required', '');
    await expect(scope.getByLabel('合同编号', { exact: true })).not.toHaveAttribute('required', '');
    await number.fill('   ');
    await expect(scope.getByText(/至少填写一项/).first()).toBeVisible();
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
    expect(await networkManual.text()).toContain('至少填写一项');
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

  test('三类计收均允许取消合同编号映射并使用业务号码', async ({ page, request }) => {
    const prefix = 'IMPORT-NO-CONTRACT-' + randomUUID();
    const rows = ['网络化', '数字化', '智能化'].map((category) => ({
      ...source(prefix + '-' + category),
      '业务号码/项目编号': prefix + '-' + category,
      三化分类: category,
      认定金额: '23.50',
      通报项目名称: category === '网络化' ? '' : category + '导入',
      项目状态: category === '网络化' ? '' : '已上线',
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
    const contract = page.getByRole('combobox', { name: '映射：合同编号', exact: true });
    await expect(page.getByText(/合同编号为空时必填/)).toBeVisible();
    await expect(page.getByText(/同时填写优先合同编号/)).toBeVisible();
    await chooseImportOption(page, contract, '不映射');
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(page.getByRole('cell', { name: /至少填写一项/ })).toHaveCount(0);
    await page.getByRole('button', { name: '确认导入 3 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    const { items } = await api<{ items: Entry[] }>(request, ids.admin, '?search=' + prefix);
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.state).toBe('RECOGNIZED');
      expect(item.contractNo).toBe('');
      expect(item.source['业务号码/项目编号']).toBe(prefix + '-' + item.source['三化分类']);
      expect(Number(item.recognition?.amount)).toBe(23.5);
    }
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
    const recognizedMetric = metrics
      .getByTestId('dashboard-kpi')
      .filter({ hasText: '累计计收金额' });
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
    await exportModal.getByRole('radio', { name: 'CSV (.csv)' }).check();
    await exportModal.getByRole('button', { name: '确认导出', exact: true }).click();
    const path = info.outputPath('计收.csv');
    await (await download).saveAs(path);
    const lines = (await readFile(path, 'utf8')).trim().split(/\r?\n/);
    expect(lines).toHaveLength(3);
    for (const row of rows) {
      const line = lines.find((text) => text.includes(row.合同编号));
      expect(line?.split('"' + row.认定金额 + '"')).toHaveLength(4);
    }
  });
});

test.describe('revenue-category-and-month-filter', () => {
  test('计收分类和现有筛选组合，明细与汇总一致，详情返回恢复', async ({ page, request }) => {
    const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
    const projectName = '分类测试-' + randomUUID();
    for (const [category, accountMonth, feeMonth] of [
      ['数字化', '2026-10', '2026-09'],
      ['智能化', '2026-10', '2026-09'],
      ['智能化', '2026-09', '2026-10'],
    ]) {
      const source = {
        ...requiredRevenueFields,
        月账期: accountMonth,
        费用账期: feeMonth,
        项目名称: projectName + category + feeMonth,
        合同编号: projectName + category + feeMonth,
        三化分类: category,
        条款金额: '100',
        '产品本月计收不含税额/标品含税收入': '20',
      };
      const response = await request.post(root, {
        headers: { 'X-NDI-Actor-Id': ids.admin },
        data: { source },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
    }
    await page.goto(
      '/revenue?' +
        new URLSearchParams({
          month: '2026-09',
          state: 'UNRECOGNIZED',
          province: ids.province,
          search: projectName,
          page: '1',
        }),
    );
    await chooseActor(page, ids.admin);
    const filters = page.getByTestId('revenue-filter-form');
    await selectAntdMultiOptions(page, '三化分类', ['智能化'], { scope: filters });
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('category') === '智能化' &&
        url.searchParams.get('month') === '2026-09' &&
        url.searchParams.get('state') === 'UNRECOGNIZED' &&
        url.searchParams.get('province') === ids.province &&
        url.searchParams.get('search') === projectName &&
        !url.searchParams.has('page'),
    );
    await expect(getAntdTableRows(page)).toHaveCount(1);
    const table = page.locator('.ant-table').first();
    await expect(table).toContainText(projectName + '智能化2026-09');
    await expect(table.getByRole('columnheader', { name: '费用账期' })).toBeVisible();
    await expect(table.locator('td[data-column-id="fee-month"]')).toHaveText('2026-09');
    await expect(table).not.toContainText(projectName + '智能化2026-10');
    await expect(page.locator('[aria-label="当前筛选汇总"]')).toContainText('明细数');
    await expect(page.locator('[aria-label="当前筛选汇总"]')).toContainText('1');

    await table.getByRole('button', { name: '详情', exact: true }).first().click();
    await expect(page.getByTestId('revenue-detail-drawer')).toBeVisible();
    await expect(page.getByText('月账期 2026-10', { exact: true })).toBeVisible();
    await closeAllOverlays(page);
    await expect(resolveAntdSelect(filters, '三化分类')).toContainText('智能化');
    await expect(getAntdTableRows(page)).toHaveCount(1);
  });

  test('管理员按已应用条件预检并确认删除计收', async ({ page, request }, info) => {
    // 全国 KPI 以万元保留两位，样本至少跨过一个显示单位，同时保留十五位小数。
    const name = '删除测试-' + randomUUID();
    const root = 'http://127.0.0.1:18080/api/v1/revenue';
    const headers = { 'X-NDI-Actor-Id': ids.admin };
    const baseline = await request.get(root + '/national-summary', { headers });
    expect(baseline.ok()).toBeTruthy();
    const { year, total } = (await baseline.json()).data;
    await page.goto('/revenue');
    await chooseActor(page, ids.admin);
    const trigger = page.getByTestId('revenue-delete-filtered');
    const kpis = page.getByRole('region', { name: '当年全国计收指标' });
    await expect(kpis).toBeVisible();
    const initial = await kpis.innerText();
    await expect(trigger).toBeDisabled();
    await trigger.locator('..').hover();
    await expect(page.getByRole('tooltip')).toContainText('请至少应用一个有效筛选条件');
    const response = await request.post(root + '/entries', {
      headers,
      data: {
        source: {
          ...requiredRevenueFields,
          费用账期: year + '01',
          合同编号: name,
          项目名称: name,
          三化分类: '数字化',
        },
        recognition: {
          amount: '112.123456789012345',
          reportedProjectName: name,
          projectStatus: '已上线',
          integratedProvinceId: ids.province,
        },
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const url = '/revenue?search=' + encodeURIComponent(name);
    await page.goto(url);
    await expect(kpis).toBeVisible();
    await expect(kpis).not.toHaveText(initial, { useInnerText: true });
    await expect(page.getByRole('region', { name: '当前筛选汇总' })).toContainText(
      '112.123456789012345',
    );
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: '删除筛选结果' });
    await expect(dialog).toContainText(name);
    await expect(dialog).toContainText('共 1 条');
    await expect(dialog).toContainText('数字化 1 条，智能化 0 条，网络化 0 条');
    await expect(dialog).toContainText('不可恢复');
    const confirm = dialog.getByRole('button', { name: '确认删除' });
    await expect(confirm).toBeDisabled();
    const input = dialog.getByLabel('输入确认删除');
    await input.fill('确认删除 ');
    await expect(confirm).toBeDisabled();
    await input.fill('确认删除');
    await expect(confirm).toBeEnabled();
    await page.screenshot({ path: info.outputPath('delete-preview.png') });
    const refresh = page.waitForResponse(
      (r) => r.url().endsWith('/revenue/national-summary') && r.ok(),
    );
    await confirm.click();
    await expect(page.getByText('已删除 1 条计收记录')).toBeVisible();
    expect((await (await refresh).json()).data.total).toEqual(total);
    await expect(kpis).toHaveText(initial, { useInnerText: true });
    await expect(page.getByRole('region', { name: '当前筛选汇总' })).toContainText('明细数：0');
    await page.screenshot({ path: info.outputPath('delete-result.png') });
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await page.goto(url);
    await expect(page.getByRole('region', { name: '当前筛选汇总' })).toBeVisible();
    await expect(trigger).toHaveCount(0);
  });
});

test.describe('revenue-cockpit', () => {
  const path = '/workbench/revenue';
  const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
  const auth = (actor = ids.admin) => ({ headers: { 'X-NDI-Actor-Id': actor } });
  const reviewer = '55555555-5555-4555-8555-555555555555';
  const group = '77777777-7777-4777-8777-777777777777';

  test('计收和排产使用同一具名标签页，刷新主页面后仍复用', async ({ page, context }) => {
    await page.goto('/projects?stage=COLLECTION');
    await chooseActor(page, ids.admin);
    const mainUrl = page.url();
    await expandSidebarGroup(page, '驾驶舱');
    const entry = page.getByRole('link', { name: '工业三化计收驾驶舱', exact: true });
    const opening = context.waitForEvent('page');
    await entry.click();
    const cockpit = await opening;
    await expect(cockpit.getByTestId('revenue-board')).toBeVisible();
    await expect(cockpit.getByRole('navigation', { name: '模块导航' })).toHaveCount(0);
    await entry.click({ clickCount: 2 });
    expect(context.pages()).toHaveLength(2);
    expect(await page.evaluate(() => window.name)).toBe('ndi-workbench-tab');
    await page.evaluate(() => {
      const focus = window.focus.bind(window);
      window.focus = () => {
        document.body.dataset.openerFocused = 'true';
        focus();
      };
    });
    await cockpit.getByRole('link', { name: '返回工作台' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-opener-focused', 'true');
    expect(page.url()).toBe(mainUrl);
    await expect(cockpit.getByTestId('revenue-board')).toBeVisible();
    for (const [label, path] of [
      ['工业三化排产驾驶舱', '/workbench/scheduling'],
      ['格物能力指标驾驶舱', '/external/gewu/'],
      ['万悟能力指标驾驶舱', '/workbench/wangwu'],
      ['商机驾驶舱', '/workbench'],
    ] as const) {
      await page.getByRole('link', { name: label, exact: true }).click();
      await expect(cockpit).toHaveURL(path);
      if (path === '/workbench/scheduling')
        await expect(cockpit.getByTestId('scheduling-board')).toBeVisible();
      if (path === '/external/gewu/')
        await expect(
          cockpit.getByRole('heading', { name: '格物能力指标驾驶舱暂不可用' }),
        ).toBeVisible();
      if (path === '/workbench/wangwu')
        await expect(cockpit.getByTestId('wangwu-board')).toBeVisible();
      if (path === '/workbench') await expect(cockpit.getByTestId('dashboard-kpi')).toHaveCount(4);
      expect(await cockpit.evaluate(() => window.name)).toBe('ndi-cockpit-tab');
      expect(context.pages()).toHaveLength(2);
    }
    await page.reload();
    await expandSidebarGroup(page, '驾驶舱');
    await entry.click();
    await expect(cockpit.getByTestId('revenue-board')).toBeVisible();
    expect(context.pages()).toHaveLength(2);
    expect(page.url()).toBe(mainUrl);
    await cockpit.close();

    const reopening = context.waitForEvent('page');
    await entry.click();
    const reopened = await reopening;
    await expect(reopened.getByTestId('revenue-board')).toBeVisible();
    await reopened.close();
    await page.evaluate(() => {
      window.open = () => null;
    });
    await entry.click();
    await expect(page.getByText('浏览器阻止了新标签页。')).toBeVisible();
    const fallback = context.waitForEvent('page');
    await page.getByRole('link', { name: '打开工业三化计收驾驶舱' }).click();
    const manual = await fallback;
    await expect(manual.getByTestId('revenue-board')).toBeVisible();
    expect(page.url()).toBe(mainUrl);
    await page.close();
    await manual.getByRole('link', { name: '返回工作台' }).click();
    await expect(manual).toHaveURL('/projects');
  });

  async function addRecognition(
    request: APIRequestContext,
    year: number,
    fee: number,
    index: number,
    integratedProvinceId: string | null,
    integratedOrganization?: string,
  ) {
    const amount = String(2_000_000_000 + index * 100_000_000);
    const created = await request.post(root, {
      ...auth(),
      data: {
        source: {
          ...requiredRevenueFields,
          月账期: year + '-12',
          费用账期: year + '-' + String(fee).padStart(2, '0'),
          // 来源使用演示省市，数科、数智仍作为认定组织，保证同步建项有归属省分。
          合同编号: randomUUID(),
          三化分类: index % 2 ? '数字化' : '智能化',
          条款金额: amount,
          '产品本月计收不含税额/标品含税收入': amount,
        },
      },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const { id, version } = (await created.json()).data;
    const pending = await request.post(root + '/' + id + '/recognition', {
      ...auth(reviewer),
      data: {
        version,
        approverId: group,
        recognition: {
          amount,
          reportedProjectName: '年度总览验收',
          integratedProvinceId,
          integratedOrganization,
        },
      },
    });
    expect(pending.ok(), await pending.text()).toBe(true);
    const saved = (await pending.json()).data;
    const approved = await request.post(
      root + '/requests/' + saved.pendingRequestId + '/decision',
      {
        ...auth(group),
        data: {
          entryVersion: saved.version,
          requestVersion: 0,
          decision: 'APPROVED',
          opinion: '',
        },
      },
    );
    expect(approved.ok(), await approved.text()).toBe(true);
  }

  test('年度快照在四种视口完整展示，明细内部滚动与组织行正常', async ({ page, request }, info) => {
    const before = await request.get(root + '/annual-overview', auth());
    expect(before.ok(), await before.text()).toBe(true);
    const prior: AnnualOverview = (await before.json()).data;
    const ref = await get<ReferenceData>(request, ids.admin, '/reference-data');
    const names = [
      '广东',
      '湖北',
      '江苏',
      '四川',
      '山东',
      '河南',
      '浙江',
      '安徽',
      '福建',
      '江西',
      '云南',
      '湖南',
      // 同套件的认定也会写入演示省，固定将它纳入 13 省，避免依赖执行顺序。
      '本地演示省',
    ];
    const provinces = names.map((name) =>
      ref.provinces.find((option) => option.name.startsWith(name))!,
    );
    for (const [index, province] of provinces.entries()) {
      await addRecognition(
        request,
        prior.year,
        Math.min(prior.currentMonth, index + 1),
        index,
        province.id,
      );
    }
    for (const [index, org] of ['数科', '数智'].entries()) {
      await addRecognition(
        request,
        prior.year,
        prior.currentMonth,
        index + names.length,
        null,
        org,
      );
    }

    await page.goto(path);
    await chooseActor(page, ids.admin);
    const board = page.getByTestId('revenue-board');
    const metrics = page.getByRole('region', { name: '年度计收指标' });
    await expect(metrics.getByTestId('dashboard-kpi')).toHaveCount(6);
    await expect(metrics.getByTestId('reading').filter({ hasText: /^13个$/ })).toBeVisible();
    await expect(page.getByRole('group', { name: '三化累计计收省分地图' })).toBeVisible();
    const ranking = page.getByRole('region', { name: '累计计收金额 TOP 10' });
    await expect(ranking.getByTestId('dashboard-ranking').locator('.ndi-ck-rank-item')).toHaveCount(
      10,
    );
    for (const org of ['数科', '数智']) {
      await expect(
        ranking.getByTestId('dashboard-ranking').getByText(org, { exact: true }),
      ).toBeVisible();
    }
    const details = page.getByRole('region', { name: '各省各月份计收及格物差距明细' });
    const scroll = details.getByRole('region', { name: '计收明细滚动区域' });
    for (const province of provinces) {
      await expect(
        details.getByRole('rowheader', { name: province.name, exact: true }),
      ).toHaveCount(1);
    }
    const organization = details
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: '数智', exact: true }) });
    expect((await organization.getByRole('cell').allTextContents()).slice(-6)).toEqual(
      Array(6).fill(''),
    );
    for (const [width, height] of [
      [1440, 1000],
      [1440, 850],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      const guard = attachAntdConsoleGuard(page);
      await assertFrozenCockpit(page, 'revenue-board');
      await expect(page.getByTestId('revenue-board')).toHaveAttribute('data-theme', 'dark');
      await expect(page.getByRole('img', { name: '全国各省计收金额柱状图' })).toHaveAttribute(
        'data-chart-theme',
        'dark',
      );
      await details.scrollIntoViewIfNeeded();
      await expect(details).toBeInViewport();
      await expect(scroll.getByRole('columnheader', { name: '1月', exact: true })).toBeVisible();
      await scroll.and(page.locator('.ndi-ck-table-fill')).evaluate((e) => {
        e.scrollLeft = e.scrollWidth;
      });
      await expect(
        scroll.getByRole('columnheader', { name: '金额差距', exact: true }),
      ).toBeInViewport();
      await expect(organization.getByRole('rowheader')).toHaveCSS('position', 'sticky');
      await expect(organization.getByRole('rowheader')).toBeInViewport();
      guard.assertClean();
      await page.screenshot({ path: info.outputPath('revenue-' + width + '.png') });
    }
    await expect(details.getByRole('button', { name: '下一页' })).toHaveCount(0);
    await expect(metrics.getByText('千万元', { exact: true })).toHaveCount(0);
    await expect(metrics.getByText(/^万元$/)).toHaveCount(5);
    await expect(details.getByText('三化计收（万元）', { exact: true })).toBeVisible();
    await expect(
      details.getByText('格物签约与计收差距（个 / 万元）', { exact: true }),
    ).toBeVisible();
    expect(revenueSmartMoney('12345').value).toBe('12,345.00');
    expect(revenueSmartMoney('-12345.5').value).toBe('-12,345.50');
    expect(revenueSmartMoney('0.000001').value).toBe('0.00');
    expect(revenueAmount('12345')).toBe('12,345.00');
    expect(revenueAmount('9023372036854775807.125')).toBe('9,023,372,036,854,775,807.13');
    const trend = page.getByRole('region', { name: '1–12 月三化计收趋势' });
    await trend.getByTestId('chart-category').first().focus();
    await expect(trend.locator('[aria-live=polite]')).toContainText('1月');
    await expect(trend.locator('[aria-live=polite]')).toContainText('万元');
    await page.reload();
    await expect(metrics.getByTestId('dashboard-kpi')).toHaveCount(6);
    expect([401, 403]).toContain((await request.get(root + '/annual-overview')).status());
  });

  test('计收趋势按零线绘制冲减，混合月份保留正净额', async ({ page, request }, info) => {
    const response = await request.get(root + '/annual-overview', auth());
    expect(response.ok()).toBe(true);
    const result = await response.json();
    const annual: AnnualOverview = result.data;
    const mixed = { network: '-20', digital: '50', intelligent: '0', total: '30' };
    const negative = { network: '-25', digital: '0', intelligent: '0', total: '-25' };
    const empty = { network: '0', digital: '0', intelligent: '0', total: '0' };
    annual.months = annual.months.map(({ month }) => ({
      month,
      occurred: month <= 2,
      money: month === 1 ? mixed : month === 2 ? negative : empty,
    }));
    annual.currentMonth = 2;
    annual.total = { ...mixed, network: '-45', total: '5' };
    annual.regions = [
      {
        key: '440000',
        adcode: '440000',
        name: '广东省',
        geographic: true,
        organization: false,
        hasRevenue: true,
        total: negative,
        months: annual.months.map((month) => ({
          ...month,
          money: month.month === 2 ? negative : empty,
        })),
        gewu: null,
      },
    ];
    annual.nationalProvinces = annual.regions;
    await page.route('**/revenue/entries/annual-overview', (route) =>
      route.fulfill({ json: result }),
    );
    await page.goto(path);
    await chooseActor(page, ids.admin);
    const trend = page.getByRole('region', { name: '1–12 月三化计收趋势' });
    const graph = trend.getByRole('img', { name: '三化计收堆叠柱与合计折线图' });
    await expect(graph.locator('svg')).toBeVisible();
    await trend.getByTestId('chart-category').first().focus();
    await expect(trend.locator('[aria-live=polite]')).toContainText(
      '网络化 -20.00 · 数字化 50.00 · 智能化 0.00 · 合计 30.00 万元',
    );
    await trend.getByTestId('chart-category').nth(1).focus();
    await expect(trend.locator('[aria-live=polite]')).toContainText('合计 -25.00 万元');
    await expect(trend.locator('[aria-live=polite]')).toContainText(
      '网络化 -25.00 · 数字化 0.00 · 智能化 0.00 · 合计 -25.00 万元',
    );
    const detail = page.getByRole('region', { name: '计收明细滚动区域' });
    await expect(
      detail
        .getByRole('row', { name: /^广东省/ })
        .getByText('-25.00', { exact: true })
        .first(),
    ).toBeVisible();
    const bars = page.getByRole('region', { name: '全国各省计收金额', exact: true });
    await expect(
      bars.getByRole('img', { name: '全国各省计收金额柱状图' }).locator('svg'),
    ).toBeVisible();
    const guangdong = bars.getByTestId('chart-category').filter({ hasText: '广东省' });
    await guangdong.focus();
    await expect(guangdong).toBeFocused();
    await expect(bars.locator('[aria-live=polite]')).toHaveText('广东省 · -25.00 万元');
    await page.screenshot({ path: info.outputPath('revenue-negative-trend.png') });
    expect(await page.pageErrors()).toEqual([]);
  });
});

test.describe('revenue-list-design', () => {
  test('计收列表长文本、金额对齐、横向滚动、筛选返回和空状态', async ({
    page,
    request,
  }, testInfo) => {
    const prefix = `计收布局-${randomUUID()}`;
    const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
    for (let index = 0; index < 3; index++) {
      const result = await request.post(root, {
        headers: { 'X-NDI-Actor-Id': ids.admin },
        data: {
          source: {
            ...requiredRevenueFields,
            月账期: '202611',
            省份名称: '本地演示省',
            '地市/组织名称': '工业互联网示范基地运营服务中心',
            项目名称: `${prefix}-${index}智能制造产线设备联网及工业数据采集分析服务`,
            客户名称: '先进制造产业集团股份有限公司',
            合同编号: `${prefix}-${index}`,
            条款编号: '2',
            三化分类: '数字化',
            条款金额: index === 1 ? '9999999999999999.99' : '12345678.90',
            '产品本月计收不含税额/标品含税收入': index === 1 ? '-9999999999999999.99' : '123456.78',
          },
        },
      });
      expect(result.ok(), await result.text()).toBeTruthy();
      const entry = (await result.json()).data as Entry;
      if (index < 2) {
        const recognition = await request.post(`${root}/${entry.id}/recognition`, {
          headers: {
            'X-NDI-Actor-Id': '55555555-5555-4555-8555-555555555555',
          },
          data: {
            version: entry.version,
            approverId: '77777777-7777-4777-8777-777777777777',
            recognition: {
              amount: '12.123456789012345',
              reportedProjectName: '布局验收项目',
              projectStatus: '',
              integratedProvinceId: ids.province,
            },
          },
        });
        expect(recognition.ok(), await recognition.text()).toBeTruthy();
        if (index === 0) {
          const pending = (await recognition.json()).data as Entry;
          const history = await request.get(`${root}/${entry.id}/requests`, {
            headers: { 'X-NDI-Actor-Id': '55555555-5555-4555-8555-555555555555' },
          });
          expect(history.ok(), await history.text()).toBeTruthy();
          const [approval] = (await history.json()).data as Approval[];
          const decision = await request.post(`${root}/requests/${approval.id}/decision`, {
            headers: { 'X-NDI-Actor-Id': '77777777-7777-4777-8777-777777777777' },
            data: {
              entryVersion: pending.version,
              requestVersion: approval.version,
              decision: 'APPROVED',
            },
          });
          expect(decision.ok(), await decision.text()).toBeTruthy();
        }
      }
    }
    const listUrl = `/revenue?month=2026-09&search=${encodeURIComponent(prefix)}`;
    await page.goto(listUrl);
    await chooseActor(page, ids.admin);
    const table = page.getByRole('table', { name: '计收明细清单', exact: true });
    await expect(table.locator('tbody tr.ant-table-row')).toHaveCount(3);
    const summary = page.getByRole('region', { name: '当前筛选汇总', exact: true });
    await expect(summary.locator('strong')).toHaveText(['3', '2', '1', '1', '12.123456789012345']);
    await expect(table.locator('tfoot')).toContainText('本页合计（当前筛选，本页 3 条）');
    await expect(table.locator('tfoot')).toContainText('12.123456789012345');
    const viewName = `计收视图-${testInfo.project.name}`;
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '保存视图', exact: true })
      .click();
    await page.getByRole('textbox', { name: '视图名称' }).fill(viewName);
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.reload();
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('combobox', { name: '保存的视图' })
      .click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(table.locator('tbody tr.ant-table-row')).toHaveCount(3);
    await page
      .getByRole('group', { name: '列表视图工具' })
      .getByRole('button', { name: '删除视图', exact: true })
      .click();
    const amountCells = table.locator('tbody tr.ant-table-row').first().locator('td.numeric');
    await expect(amountCells).toHaveText(['12,345,678.9', '123,456.78', '—']);
    const recognized = table.locator('tbody tr.ant-table-row').filter({ hasText: '已认定' });
    await expect(recognized.locator('td[data-column-id="recognized-amount"]')).toHaveText(
      '12.123456789012345',
    );
    const geometry = (locator: Locator) =>
      locator.evaluateAll((cells) =>
        cells.map((cell) => ({
          id: cell.getAttribute('data-column-id'),
          x: cell.getBoundingClientRect().x,
          width: cell.getBoundingClientRect().width,
          align: getComputedStyle(cell).textAlign,
        })),
      );
    const head = await geometry(table.locator('thead th.numeric'));
    expect(head).toHaveLength(3);
    expect(head.every((cell) => cell.align === 'right')).toBe(true);
    expect(await geometry(amountCells)).toEqual(head);
    // 固定选择列的阴影延伸到相邻列，单独校验复选框本身完整落在单元格内。
    const overflow = await table
      .locator('thead th, tbody tr.ant-table-row td')
      .evaluateAll((cells) =>
        cells
          .filter((cell) => {
            const checkbox = cell.querySelector('input[type=checkbox]');
            if (!checkbox) return cell.scrollWidth > cell.clientWidth;
            const control = checkbox.getBoundingClientRect();
            const bounds = cell.getBoundingClientRect();
            return (
              control.width <= 0 ||
              control.height <= 0 ||
              control.left < bounds.left ||
              control.right > bounds.right ||
              control.top < bounds.top ||
              control.bottom > bounds.bottom
            );
          })
          .map((cell) => [
            cell.getAttribute('data-column-id'),
            cell.textContent,
            cell.scrollWidth,
            cell.clientWidth,
          ]),
      );
    expect.soft(overflow).toEqual([]);

    const scroll = page.getByRole('region', { name: '计收明细横向滚动区域', exact: true });
    const bounds = await scroll.boundingBox();
    const detail = table
      .locator('tbody tr.ant-table-row')
      .first()
      .getByRole('button', { name: '详情', exact: true });
    const detailBounds = await detail.boundingBox();
    expect(detailBounds!.x).toBeGreaterThan(bounds!.x);
    expect(detailBounds!.x + detailBounds!.width).toBeLessThan(bounds!.x + bounds!.width + 1);
    const controls = await page
      .getByRole('form', { name: '计收筛选', exact: true })
      .evaluate((form) =>
        Array.from(form.querySelectorAll('input, select, button, summary'))
          .filter(
            (control) =>
              control.matches('summary') || !control.closest('details:not([open]), [popover]'),
          )
          .map((control) => {
            const box = control.getBoundingClientRect();
            const name = control.getAttribute('aria-label') ?? control.parentElement?.textContent;
            return { x: box.x, right: box.right, y: box.y, bottom: box.bottom, name };
          })
          .filter((control) => control.right > control.x),
      );
    controls.forEach((control, index) => {
      expect(control.x).toBeGreaterThanOrEqual(0);
      expect(control.right).toBeLessThanOrEqual(testInfo.project.use.viewport!.width);
      controls.slice(index + 1).forEach((other) => {
        expect(
          control.right <= other.x ||
            other.right <= control.x ||
            control.bottom <= other.y ||
            other.bottom <= control.y,
          `筛选控件位置重叠：${control.name?.trim()} / ${other.name?.trim()}`,
        ).toBeTruthy();
      });
    });
    await page.screenshot({
      path: testInfo.outputPath('revenue-list-overview.png'),
      fullPage: true,
    });
    await checkLedgerViewport(page, scroll, '计收列表分页');
    await scrollLedger(scroll, detail);
    await page.screenshot({
      path: testInfo.outputPath('revenue-list-amounts.png'),
      fullPage: true,
    });
    await detail.click();
    const drawer = page.getByTestId('revenue-detail-drawer');
    await expect(drawer).toBeVisible();
    await page.getByRole('dialog').filter({ has: drawer }).locator('.ant-drawer-close').click();
    await expect(drawer).toBeHidden();
    const filters = page.getByTestId('revenue-filter-form');
    await filters.getByRole('button', { name: '展开', exact: true }).click();
    await expect(filters.getByLabel('项目／客户／合同', { exact: true })).toHaveValue(prefix);
    await expect(filters.locator('.ant-picker-multiple')).toContainText('2026-09');
    const state = filters.locator('.ant-form-item').filter({ hasText: '办理状态' });
    await chooseListOptions(page, '办理状态', ['已认定']);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(table.locator('tbody tr.ant-table-row')).toHaveCount(1);
    await page.goBack();
    await expect(state).toContainText('全部状态');
    await expect(table.locator('tbody tr.ant-table-row')).toHaveCount(3);
    await filters.getByRole('button', { name: '展开', exact: true }).click();
    await filters
      .getByLabel('项目／客户／合同', { exact: true })
      .fill('无匹配记录-' + randomUUID());
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.getByText('当前筛选无匹配', { exact: true })).toBeVisible();
    await filters.getByRole('button', { name: '重置', exact: true }).click();
    await expect(page).toHaveURL('/revenue');
    await expect(table.locator('tbody tr.ant-table-row').first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
  });
});

test.describe('revenue-network-duplicates', () => {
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
    const result = await request.get(
      'http://127.0.0.1:18080/api/v1/revenue/entries?search=' + key,
      {
        headers: { 'X-NDI-Actor-Id': ids.admin },
      },
    );
    expect(result.ok()).toBeTruthy();
    const data = (await result.json()).data;
    expect(data.items).toHaveLength(2);
    expect(
      data.items.every((entry: { state: string }) => entry.state === 'RECOGNIZED'),
    ).toBeTruthy();
    expect(data.items[0].id).not.toBe(data.items[1].id);
  });
});

test.describe('revenue-source-search', () => {
  const api = 'http://127.0.0.1:18080/api/v1';
  const group = '77777777-7777-4777-8777-777777777777';
  async function post(request: APIRequestContext, path: string, data: unknown) {
    const r = await request.post(api + path, { headers: { 'X-NDI-Actor-Id': ids.admin }, data });
    expect(r.ok(), await r.text()).toBeTruthy();
    return (await r.json()).data;
  }
  test('已认定来源修改由省市提交集团审核，原金额保留，未认定可直接改', async ({
    page,
    request,
  }, info) => {
    const name = '旧来源-' + randomUUID();
    const source = {
      费用账期: '2026-12',
      省份名称: '本地演示省',
      '地市/组织名称': '本地演示市',
      项目名称: name,
      合同编号: randomUUID(),
      产品名称: '验收产品',
      三化分类: '数字化',
    };
    const e = await post(request, '/revenue/entries', {
      source,
      recognition: {
        amount: '10',
        reportedProjectName: '原通报名',
        projectStatus: '实施中',
        integratedProvinceId: ids.province,
      },
    });
    await page.goto('/revenue/' + e.id);
    await chooseActor(page, ids.reporter);
    await page.getByRole('button', { name: '修改来源信息', exact: true }).click();
    const detail = page
      .getByRole('dialog')
      .filter({ has: page.getByTestId('revenue-detail-drawer') });
    const form = detail.getByRole('form', { name: '修改来源信息', exact: true });
    await expect(form).toContainText('审核通过前保留原来源信息');
    await selectAntdOption(page, '审核人', '验收集团用户', { scope: form });
    await detail.getByRole('button', { name: '提交来源修改申请', exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByText('来源信息未发生变化', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '修改来源信息', exact: true }).click();
    await form.getByLabel('项目名称', { exact: true }).fill('来源修改待审');
    await selectAntdOption(page, '审核人', '验收集团用户', { scope: form });
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      const submit = detail.getByRole('button', { name: '提交来源修改申请', exact: true });
      await submit.scrollIntoViewIfNeeded();
      await expect(submit).toBeInViewport();
      await submit.click({ trial: true });
      const bounds = await form.boundingBox();
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      await detail.locator('.ant-drawer-body').evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.screenshot({ path: info.outputPath('source-editor-' + width + '.png') });
    }
    await detail.getByRole('button', { name: '提交来源修改申请', exact: true }).click();
    await expect(form).toHaveCount(0);
    const current = detail.getByRole('region', { name: '来源信息', exact: true });
    await expect(current).toContainText(name);
    await detail.getByRole('tab', { name: /^审核申请/ }).click();
    await expect(page.getByRole('table', { name: '来源字段修改对照' })).toContainText(
      '来源修改待审',
    );
    await closeOpenDialogs(page);
    await accountAction(page, '切换测试账号');
    await chooseActor(page, group);
    await page.goto('/revenue/' + e.id);
    await detail.getByRole('tab', { name: /^审核申请/ }).click();
    await page.getByRole('button', { name: '通过', exact: true }).click();
    const decision = page.getByRole('dialog', { name: '通过计收来源修改申请', exact: true });
    await decision.getByRole('button', { name: '确认', exact: true }).click();
    await expect(decision).toHaveCount(0);
    await detail.getByRole('tab', { name: '来源与认定' }).click();
    await expect(current).toContainText('来源修改待审');
    const response = await request.get(api + '/revenue/entries/' + e.id, {
      headers: { 'X-NDI-Actor-Id': ids.admin },
    });
    const data = (await response.json()).data;
    expect(data.recognition.reportedProjectName).toBe('原通报名');
    expect(Number(data.recognition.amount)).toBe(10);
    await page.screenshot({ path: info.outputPath('source-approved.png'), fullPage: true });
    const unrecognized = await post(request, '/revenue/entries', {
      source: { ...source, 合同编号: randomUUID(), 项目名称: '未认定原值' },
    });
    await closeOpenDialogs(page);
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await page.goto('/revenue/' + unrecognized.id);
    await page.getByRole('button', { name: '修改来源信息', exact: true }).click();
    await form.getByLabel('项目名称', { exact: true }).fill('未认定直接生效');
    await detail.getByRole('button', { name: '保存来源信息', exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(current.getByText('未认定直接生效', { exact: true })).toBeVisible();
    await closeOpenDialogs(page);
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.admin);
    await page.goto('/revenue');
    await expect(page.getByRole('button', { name: '批量删除', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '删除所有筛选后条目' })).toHaveCount(0);
    await expect(page.getByTestId('revenue-delete-filtered')).toBeDisabled();
    await page.getByRole('checkbox', { name: '选择记录 1', exact: true }).check();
    await expect(page.getByRole('button', { name: '批量删除（1）' })).toBeEnabled();
    await page.goto('/workbench/revenue');
    await expect(
      page.getByRole('heading', { name: '工业三化计收驾驶舱', exact: true }),
    ).toBeVisible();
  });
});

test.describe('november-requirements', () => {
  const group = '77777777-7777-4777-8777-777777777777';

  async function upload(page: Page, rows: Record<string, string>[]) {
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '隔离验收.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook(rows),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  }

  test('数字化导入空值和零保持未认定、完整正负金额认定，可独立按地市或组织筛选', async ({
    page,
  }, testInfo) => {
    await page.goto('/revenue/import');
    await chooseActor(page, group);
    const organization = `部署服务中心-${randomUUID().slice(0, 8)}`;
    const row = {
      ...requiredRevenueFields,
      月账期: '202611',
      省份名称: '具体组织',
      '地市/组织名称': organization,
      合同编号: `CN-${randomUUID()}`,
      项目名称: '来源计收验收',
      三化分类: '数字化',
      条款金额: '100',
      '产品本月计收不含税额/标品含税收入': '20',
      认定金额: '',
      通报项目名称: '生效通报项目',
      '对应省分（集成）': '本地演示省',
    };
    await upload(page, [
      { ...row, 认定金额: '50', 项目状态: '已上线' },
      { ...row, 合同编号: row.合同编号 + '-partial', 通报项目名称: '' },
      { ...row, 合同编号: row.合同编号 + '-zero', 认定金额: '0' },
      { ...row, 合同编号: row.合同编号 + '-negative', 认定金额: '-1', 项目状态: '已上线' },
      { ...row, 合同编号: row.合同编号 + '-missing', 认定金额: '50', 通报项目名称: '' },
    ]);
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    const failure = page.getByRole('row').filter({ hasText: '-missing' });
    await expect(failure).toContainText('通报项目名称必填');
    await expect(failure).toContainText('项目状态必填');
    await expect(failure.getByRole('checkbox')).toBeDisabled();
    await page.getByRole('button', { name: '确认导入 4 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    await page.goto('/revenue');
    const filters = page.getByRole('form', { name: '计收筛选', exact: true });
    await filters.getByRole('button', { name: '展开', exact: true }).click();
    await filters.getByPlaceholder('输入地市或组织名称').fill(organization);
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(
      resolveAntdSelect(
        page,
        filters.getByRole('combobox', { name: '省份／具体组织', exact: true }),
      ),
    ).toHaveText('全部省份／组织');
    const table = page.getByRole('table', { name: '计收明细清单', exact: true });
    await expect(getAntdTableRows(table)).toHaveCount(4);
    await expect(getAntdTableRows(table).filter({ hasText: '未认定' })).toHaveCount(2);
    const positive = getAntdTableRows(table).filter({
      has: page.getByRole('cell', { name: row.合同编号, exact: true }),
    });
    await expect(positive.getByRole('cell', { name: '50', exact: true })).toBeVisible();
    await expect(positive).toContainText('已认定');
    await expect(
      getAntdTableRows(table).filter({
        has: page.getByRole('cell', { name: row.合同编号 + '-missing', exact: true }),
      }),
    ).toHaveCount(0);
    const negative = getAntdTableRows(table).filter({
      has: page.getByRole('cell', { name: row.合同编号 + '-negative', exact: true }),
    });
    await expect(negative).toContainText('已认定');
    await expect(negative.getByRole('cell', { name: '-1', exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('revenue-organization-filter.png'),
      fullPage: true,
    });
  });
});

test.describe('import-revenue-device-dec07', () => {
  const group = '77777777-7777-4777-8777-777777777777';
  test('计收新建显示新的必填与认定区，未填来源金额可保存', async ({ page }, info) => {
    await page.goto('/revenue/new');
    await chooseActor(page, group);
    const form = page.getByRole('dialog', { name: /^新增计收/ });
    await expect(form.getByText('认定信息', { exact: true })).toBeVisible();
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({
        path: info.outputPath(`revenue-create-${width}.png`),
        fullPage: true,
      });
    }
    await expect(form.getByLabel('产品名称', { exact: true })).toHaveAttribute('required', '');
    await expect(form.getByLabel('业务号码/项目编号', { exact: true })).not.toHaveAttribute(
      'required',
      '',
    );
    const month = form.getByLabel('费用账期', { exact: true });
    await fillAntdDatePicker(page, month, '2099-12');
    await expect(month).toHaveValue('2099-12');
    await selectAntdOption(page, '省份名称', '本地演示省', { scope: form });
    await selectAntdOption(page, '三化分类', '数字化', { scope: form });
    await form.getByLabel('合同编号', { exact: true }).fill('minimal-' + randomUUID());
    await form.getByLabel('产品名称', { exact: true }).fill('最小来源字段');
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/revenue/entries') && r.request().method() === 'POST',
    );
    await form.getByRole('button', { name: '创建计收明细' }).click();
    const response = await saved;
    expect(response.ok(), await response.text()).toBeTruthy();
    const entry = (await response.json()).data;
    expect(entry.sourceAmount).toBeNull();
    expect(entry.clauseAmount).toBeNull();
    expect(entry.recognition).toBeNull();
    await expect(page).toHaveURL(new RegExp('/revenue/' + entry.id));
  });
});

test.describe('draft-deletion-network-import', () => {
  const api = 'http://127.0.0.1:18080/api/v1';
  const as = (actor: string) => ({ 'X-NDI-Actor-Id': actor });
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
      '金额依次显示条款金额、来源计收金额和认定金额，最多15位小数，超限报错。',
    );
    await expect(
      page.getByText(
        '网络化不参与重复校验；数字化、智能化按费用账期、合同编号、条款编号、业务号码/项目编号、自然客户名称、产品编码、产品名称七字段判重，选填键为空仍参与判重。',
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
});

test('统一撤回计收认定后保留未认定明细', async ({ page, request }) => {
  const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
  const actor = '55555555-5555-4555-8555-555555555555';
  const headers = { 'X-NDI-Actor-Id': actor };
  const name = '计收撤回-' + randomUUID();
  const created = await request.post(root, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: {
      source: { ...requiredRevenueFields, 合同编号: name, 项目名称: name, 三化分类: '数字化' },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id, version } = (await created.json()).data;
  const pending = await request.post(root + '/' + id + '/recognition', {
    headers,
    data: {
      version,
      approverId: '77777777-7777-4777-8777-777777777777',
      recognition: {
        amount: '18',
        reportedProjectName: name,
        projectStatus: '已上线',
        integratedProvinceId: ids.province,
      },
    },
  });
  expect(pending.ok(), await pending.text()).toBeTruthy();
  const { pendingRequestId } = (await pending.json()).data;
  await page.goto('/approvals');
  await chooseActor(page, actor);
  await page.goto(
    '/approvals?view=submitted&sourceType=REVENUE_RECOGNITION&keyword=' + encodeURIComponent(name),
  );
  await page.getByTestId('approval-detail-' + pendingRequestId).click();
  await page.getByTestId('approval-drawer-withdraw-btn').click();
  await page.getByTestId('approval-withdraw-submit-btn').click();
  await expect(page.getByTestId('approval-detail-drawer')).toContainText('已撤销');
  const detail = await request.get(root + '/' + id, { headers });
  expect((await detail.json()).data).toMatchObject({ recognition: null, pendingRequestId: null });
});
