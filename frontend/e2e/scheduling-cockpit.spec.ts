import { expandSidebarGroup } from './antd-helpers';
import { installNationalBoundary, assertStageReachable } from './support/workbench';
import { assertFrozenCockpit } from './support/workbench';
import {
  selectAntdOption,
  resolveAntdSelect,
  attachAntdConsoleGuard,
  getAntdTableRows,
} from './antd-helpers';
import { randomInt } from 'node:crypto';
import { formatMoney } from '../src/features/scheduling-cockpit/overview';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { requiredRevenueFields } from './support/revenue';
import { chooseActor, get, ids } from './support/projects';
import type { ReferenceData } from '../src/shared/projects/types';

const path = '/workbench/scheduling';
const api = 'http://127.0.0.1:18080/api/v1/production/plans';
const title = '工业三化排产驾驶舱';
const headers = { 'X-NDI-Actor-Id': ids.admin };

async function chooseYear(page: Page, year: string) {
  await selectAntdOption(page, '统计年份', year + ' 年');
}

test('同一入口复用独立标签页，拦截后可手动打开', async ({ page, context }) => {
  await page.goto('/projects?stage=EXCHANGE');
  await chooseActor(page, ids.admin);
  const mainUrl = page.url();
  await expandSidebarGroup(page, '驾驶舱');
  const entry = page.getByRole('link', { name: '工业三化排产驾驶舱', exact: true });
  const popupPromise = context.waitForEvent('page');
  await entry.click();
  const popup = await popupPromise;
  await expect(popup.getByRole('heading', { name: title })).toBeVisible();
  await expect(popup.getByRole('navigation', { name: '模块导航' })).toHaveCount(0);
  expect(page.url()).toBe(mainUrl);
  await entry.click({ clickCount: 2 });
  expect(context.pages()).toHaveLength(2);

  const previousYear = String(new Date().getFullYear() - 1);
  await chooseYear(popup, previousYear);
  const chosen = popup.url();
  expect(chosen).toContain('year=' + previousYear);
  await popup.reload();
  await expect(resolveAntdSelect(popup, '统计年份')).toContainText(previousYear + ' 年');
  await expandSidebarGroup(page, '排产管理');
  await page.getByRole('link', { name: '排产计划', exact: true }).click();
  await expect(page).toHaveURL(/\/scheduling$/);
  await entry.click();
  await expect(popup).toHaveURL('/workbench/scheduling');
  await page.reload();
  await expandSidebarGroup(page, '驾驶舱');
  await entry.click();
  await expect(popup.getByRole('heading', { name: title })).toBeVisible();
  expect(context.pages()).toHaveLength(2);
  await popup.close();
  const reopen = context.waitForEvent('page');
  await entry.click();
  const reopened = await reopen;
  await expect(reopened.getByRole('heading', { name: title })).toBeVisible();
  expect(reopened.url()).not.toContain('?');
  await reopened.close();

  await page.evaluate(() => {
    window.open = () => null;
  });
  await entry.click();
  await expect(page.getByText('浏览器阻止了新标签页。')).toBeVisible();
  const fallbackPopup = context.waitForEvent('page');
  await page.getByRole('link', { name: '打开工业三化排产驾驶舱' }).click();
  const fallback = await fallbackPopup;
  await expect(fallback.getByRole('heading', { name: title })).toBeVisible();
  await expect(page).toHaveURL(/\/scheduling$/);
});

async function seedRevenue(
  request: APIRequestContext,
  month: string,
  organization: string,
  provinceId: string,
  amount: number,
  category: string,
) {
  const root = 'http://127.0.0.1:18080/api/v1/revenue';
  const approver = '77777777-7777-4777-8777-777777777777';
  const created = await request.post(root + '/entries', {
    headers,
    data: {
      source: {
        ...requiredRevenueFields,
        月账期: month.slice(0, 4) + '-12',
        费用账期: month,
        省份名称: '具体组织',
        '地市/组织名称': organization,
        合同编号: 'COCKPIT-' + month,
        三化分类: category,
        条款金额: amount.toString(),
        '产品本月计收不含税额/标品含税收入': amount.toString(),
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id, version } = (await created.json()).data;
  const listed = await request.get(root + '/organizations', { headers });
  expect(listed.ok()).toBeTruthy();
  const item = (await listed.json()).data.find(
    (value: { name: string }) => value.name === organization,
  );
  const mapped = await request.put(root + '/organizations/' + item.key, {
    headers,
    data: { provinceId },
  });
  expect(mapped.ok(), await mapped.text()).toBeTruthy();
  const phone = `139${randomInt(10000000, 99999999)}`;
  const account = await request.post('http://127.0.0.1:18080/api/v1/admin/users', {
    headers,
    data: {
      account: {
        loginName: phone,
        displayName: '排产统计验收接口人',
        email: `review-${phone}@example.com`,
        roleCodes: ['INTERFACE_REVIEWER'],
        provinceId: null,
        cityId: null,
      },
      password: 'Cockpit-E2e-2026!',
    },
  });
  expect(account.ok(), await account.text()).toBeTruthy();
  const createdReviewer = (await account.json()).data;
  const assignedReviewer = createdReviewer.id;
  const assignment = await request.put(
    'http://127.0.0.1:18080/api/v1/admin/users/' + assignedReviewer + '/reviewer-provinces',
    { headers, data: { version: createdReviewer.version, provinceIds: [provinceId] } },
  );
  expect(assignment.ok(), await assignment.text()).toBeTruthy();
  try {
    const pending = await request.post(root + '/entries/' + id + '/recognition', {
      headers: { 'X-NDI-Actor-Id': assignedReviewer },
      data: {
        version,
        approverId: approver,
        recognition: {
          amount: amount.toString(),
          integratedProvinceId: provinceId,
          reportedProjectName: '认定去重验收项目',
          projectStatus: '实施中',
        },
      },
    });
    expect(pending.ok(), await pending.text()).toBeTruthy();
    const pendingEntry = (await pending.json()).data;
    const approved = await request.post(
      root + '/entries/requests/' + pendingEntry.pendingRequestId + '/decision',
      {
        headers: { 'X-NDI-Actor-Id': approver },
        data: {
          entryVersion: pendingEntry.version,
          requestVersion: 0,
          decision: 'APPROVED',
          opinion: '',
        },
      },
    );
    expect(approved.ok(), await approved.text()).toBeTruthy();
  } finally {
    // Release only this fixture's ownership before the next browser seeds the same province.
    const current = await request.get(
      'http://127.0.0.1:18080/api/v1/admin/reviewer-province-owners',
      { headers },
    );
    expect(current.ok(), await current.text()).toBeTruthy();
    const owner = (await current.json()).data.find(
      (item: { provinceId: string; reviewerId: string; version: number }) =>
        item.provinceId === provinceId && item.reviewerId === assignedReviewer,
    );
    expect(owner, '本次夹具仍持有其省分归属').toBeTruthy();
    const released = await request.put(
      'http://127.0.0.1:18080/api/v1/admin/users/' + assignedReviewer + '/reviewer-provinces',
      { headers, data: { version: owner.version, provinceIds: [] } },
    );
    expect(released.ok(), await released.text()).toBeTruthy();
  }
}

test('真实年度排产汇总驱动六张卡、地图、TOP10与31省双柱图', async ({
  page,
  request,
  context,
}, info) => {
  await installNationalBoundary(context);
  const year = ({ desktop: '2085', chrome: '2086', firefox: '2087', edge: '2088' } as const)[
    info.project.name as 'desktop' | 'chrome' | 'firefox' | 'edge'
  ];
  expect(year, '每个浏览器使用独立统计年度').toBeTruthy();
  const ref = await get<ReferenceData>(request, ids.admin, '/reference-data');
  const provinces = [
    ...['广东', '浙江', '山东', '江苏', '福建', '湖北', '四川', '河南', '安徽'].map((name) =>
      ref.provinces.find((candidate) => candidate.name.startsWith(name))!,
    ),
  ];
  for (const [index, province] of provinces.entries()) {
    const city = ref.cities.find((candidate) => candidate.provinceId === province.id)!;
    const response = await request.post(api, {
      headers,
      data: {
        reviewerName: '验收接口人',
        planMonth: year + '-' + String(1 + index).padStart(2, '0'),
        provinceId: province.id,
        cityId: city.id,
        projectName: '驾驶舱同名项目',
        customerName: '验收客户',
        networkOrderAmount: 2000 + 110 * index,
        gewuOrderAmount: 7000 + 130 * index,
        wangwuOrderAmount: 4000 + 90 * index,
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const recognized = [
      140_000_000, 85_000_000, 102_000_000, 130_000_000, 91_000_000, 150_000_000, 150_500_000,
      138_000_000, 161_000_000,
    ][index];
    await seedRevenue(
      request,
      year + '-' + String(1 + index).padStart(2, '0'),
      '排产驾驶舱验收组织' + year + province.name,
      province.id,
      recognized,
      index % 2 ? '智能化' : '数字化',
    );
  }
  const range = `?year=${year}`;
  await page.goto(path + range);
  await expect(page.getByRole('banner')).toHaveCount(0);
  await chooseActor(page, ids.admin);
  const board = page.getByTestId('scheduling-board');
  const metrics = page.getByRole('region', { name: '累计指标' });
  await expect(metrics.getByTestId('dashboard-kpi')).toHaveCount(6);
  await expect(
    metrics.getByTestId('reading').filter({ hasText: /^128,880\.00万元$/ }),
  ).toBeVisible();
  await expect(metrics.getByTestId('reading').filter({ hasText: /^1个$/ })).toHaveCount(2);
  await expect(
    metrics.getByTestId('reading').filter({ hasText: /^114,750\.00万元$/ }),
  ).toBeVisible();
  await expect(page.getByRole('group', { name: '全国省分排产计收地图' })).toBeVisible();
  const first = page.getByRole('region', { name: '三化排产／计收概览' });
  const second = page.getByRole('region', { name: '省分排产计收 TOP 10' });
  const third = page.getByRole('region', { name: '各省排产与计收', exact: true });
  await expect(first).toBeVisible();
  await expect(second.getByRole('rowgroup').getByRole('row')).toHaveCount(10);
  await expect(third.getByTestId('chart-category')).toHaveCount(31);
  const fullNames = await third.getByTestId('chart-category').allTextContents();
  expect(fullNames).toContain('广东省');
  expect(fullNames.some((name) => /香港|澳门|台湾/.test(name))).toBe(false);
  const before = await board.boundingBox();
  await page.setViewportSize({ width: 1920, height: 1080 });
  const after = await board.boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width);
  await third.scrollIntoViewIfNeeded();
  await expect(third).toBeInViewport();
  await assertStageReachable(page, 'scheduling-board');
  for (const [width, height] of [
    [1920, 1080],
    [1440, 1000],
    [1440, 850],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    const guard = attachAntdConsoleGuard(page);
    await assertFrozenCockpit(page, 'scheduling-board');
    await expect(page.getByTestId('scheduling-board')).toHaveAttribute('data-theme', 'dark');
    await expect(
      third.getByRole('img', { name: '各省排产与计收双柱折线图', exact: true }),
    ).toHaveCount(1);
    await expect(
      third.getByRole('img', { name: '各省排产与计收双柱折线图', exact: true }),
    ).toHaveAttribute('data-chart-theme', 'dark');
    await expect(page).toHaveURL(new RegExp('year=' + year));
    guard.assertClean();
    await assertStageReachable(page, 'scheduling-board');
    await expect(third.getByTestId('chart-category')).toHaveCount(31);
    await third.scrollIntoViewIfNeeded();
    await expect(third).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`scheduling-${width}x${height}.png`) });
  }
  const snapshot = await request.get(
    'http://127.0.0.1:18080/api/v1/production/cockpit/overview' + range,
    { headers },
  );
  expect(snapshot.ok()).toBeTruthy();
  const data = (await snapshot.json()).data;
  expect(data.provinces).toHaveLength(31);
  const recognized = data.provinces.map((row: { total: { recognized: string } }) =>
    Number(row.total.recognized),
  );
  expect(recognized).toEqual([...recognized].sort((a, b) => b - a));
  await expect(second.getByRole('rowgroup').getByRole('row').first()).toContainText(
    data.provinces[0].name,
  );
  const graphItem = third.getByTestId('chart-category').filter({ hasText: '广东省' });
  await graphItem.focus();
  await expect(third.locator('[aria-live=polite]')).toContainText('广东省');
  expect(formatMoney('150')).toBe('150.00');
  expect(formatMoney('150.125')).toBe('150.13');
  expect(formatMoney('-0.001')).toBe('0.00');
  await expect(third.locator('[aria-live=polite]')).toContainText('万元');
  await chooseYear(page, String(new Date().getFullYear() - 1));
  await expect(page).toHaveURL(/year=\d{4}/);
  await expect(
    page.getByRole('region', { name: '各省排产与计收', exact: true }).getByTestId('chart-category'),
  ).toHaveCount(31);
  await expect(page.getByLabel('结束月份', { exact: true })).toHaveCount(0);
  await page.route('**/production/cockpit/overview?*', (route) =>
    route.fulfill({
      status: 403,
      json: { code: 'PRODUCTION_FORBIDDEN', message: '拒绝访问' },
    }),
  );
  await page.reload();
  await expect(page.getByRole('alert')).toHaveText(/没有查看排产驾驶舱的权限/);
  const unauthorized = await request.get(
    'http://127.0.0.1:18080/api/v1/production/cockpit/overview' + range,
  );
  expect([401, 403]).toContain(unauthorized.status());
});
