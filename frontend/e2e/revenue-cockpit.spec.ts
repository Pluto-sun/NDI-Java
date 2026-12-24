import { expandSidebarGroup } from './antd-helpers';
import { assertFrozenCockpit } from './support/workbench';
import { attachAntdConsoleGuard } from './antd-helpers';
import { revenueAmount, revenueSmartMoney } from '../src/features/revenue-cockpit/format';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, get, ids } from './support/projects';
import { requiredRevenueFields } from './support/revenue';
import type { ReferenceData } from '../src/shared/projects/types';
import type { AnnualOverview } from '../src/features/revenue-cockpit/annualOverview';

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
        省份名称: '具体组织',
        '地市/组织名称': '年度总览验收组织',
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
  const approved = await request.post(root + '/requests/' + saved.pendingRequestId + '/decision', {
    ...auth(group),
    data: {
      entryVersion: saved.version,
      requestVersion: 0,
      decision: 'APPROVED',
      opinion: '',
    },
  });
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
    await addRecognition(request, prior.year, prior.currentMonth, index + names.length, null, org);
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
    await expect(details.getByRole('rowheader', { name: province.name, exact: true })).toHaveCount(
      1,
    );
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
  await expect(details.getByText('格物签约与计收差距（个 / 万元）', { exact: true })).toBeVisible();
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
  await page.screenshot({ path: info.outputPath('revenue-negative-trend.png') });
});
