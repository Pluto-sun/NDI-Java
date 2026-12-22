import { expect, test } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { accountAction } from './antd-helpers';
import { closeOpenDialogs } from './support/modals';
import { chooseActor, ids, post } from './support/projects';

test('未读消息与审批待办独立计数，审批后督办闭环并支持错误恢复', async ({
  page,
  request,
}, testInfo) => {
  async function account(role: string) {
    const response = await request.post('http://127.0.0.1:18080/api/v1/admin/users', {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: {
        account: {
          loginName: `138${randomInt(10000000, 99999999)}`,
          displayName: `通知验收-${role}`,
          email: '',
          roleCodes: [role],
          provinceId: ids.province,
          cityId: role === 'CITY_REPORTER' ? ids.city : null,
        },
        password: 'Notification-E2e-2026!',
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data.id as string;
  }
  const leader = await account('PROVINCE_REPORTER');
  const reporter = await account('CITY_REPORTER');
  // 省分督办按管理员配置发送，不再自动选择项目责任人。
  const configurationRoot =
    'http://127.0.0.1:18080/api/v1/admin/reminder-recipients/' + ids.province;
  const configuration = await request.get(configurationRoot, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
  });
  expect(configuration.ok()).toBeTruthy();
  const current = (await configuration.json()).data;
  const saved = await request.put(configurationRoot, {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: { version: current.version, recipientIds: [leader] },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const project = await post<{ id: string }>(request, reporter, '', {
    provinceId: ids.province,
    cityId: ids.city,
    projectName: `通知闭环-${randomUUID()}`,
    customerName: '通知验收客户',
    industryCode: 'P07',
    customerNeed: '验证消息和审批状态独立更新',
    totalAmount: '100.00',
    provinceLeaderUserId: leader,
    cityAccountManagerName: '客户经理',
    categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50.00' }],
    initialProgress: '首次交流',
    nextAction: '跟进需求',
    confirmNew: true,
    duplicateReason: '隔离验收',
  });
  await post(request, reporter, `/${project.id}/major-changes`, {
    changeType: 'TOTAL_AMOUNT',
    initiatorLevel: 'CITY',
    approverId: leader,
    reason: '客户调整预算',
    totalAmount: '120.00',
  });
  await post(request, ids.admin, '/admin/inactivity-reminders/trigger', {
    projectId: project.id,
    days: 30,
  });
  await page.goto('/notifications');
  await chooseActor(page, leader);
  const menu = page.getByRole('menu', { name: '消息与审批入口', exact: true });
  const messages = menu.getByRole('menuitem', { name: /消息通知/ });
  const approvals = menu.getByRole('menuitem', { name: /审批待办/ });
  async function openCounts(unread: number, pending: number) {
    const bell = page.getByRole('button', {
      name: `消息与审批，共 ${unread + pending} 项待处理或未读`,
      exact: true,
    });
    await expect(bell).toHaveAttribute('aria-expanded', 'false');
    await bell.click();
    await expect(menu).toBeVisible();
    await expect(messages).toHaveText(new RegExp('消息通知.*' + unread + '$'));
    await expect(approvals).toHaveText(new RegExp('审批待办.*' + pending + '$'));
  }
  async function closeCounts() {
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  }
  await openCounts(2, 1);
  await closeCounts();
  await page.getByRole('button', { name: '标记已读', exact: true }).click();
  await openCounts(1, 1);
  await closeCounts();
  await expect(page.getByText('暂无通知', { exact: true })).toBeVisible();
  const unreadOnly = page.getByRole('checkbox', { name: '仅看未读审批通知' });
  await expect(unreadOnly).toBeChecked();
  await unreadOnly.click();
  await expect(unreadOnly).not.toBeChecked();
  await page.getByRole('link', { name: '有新的审批申请', exact: true }).click();
  await page.getByRole('button', { name: '审批通过', exact: true }).click();
  await expect(page.getByText('审批已通过，项目正式数据已更新。', { exact: true })).toBeVisible();
  if (/^\/approvals\/[^/]+$/.test(new URL(page.url()).pathname)) {
    await expect(page.getByRole('dialog', { name: '审批详情', exact: true })).toBeVisible();
  }
  await closeOpenDialogs(page);
  await openCounts(0, 0);
  await closeCounts();

  await accountAction(page, '切换测试账号');
  await chooseActor(page, reporter);
  await openCounts(1, 0);
  await menu.getByRole('menuitem', { name: /消息通知/ }).click();
  await expect(menu).toBeHidden();
  await page.getByRole('link', { name: '申请已通过', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '审批详情', exact: true })).toBeVisible();
  await closeOpenDialogs(page);
  await openCounts(0, 0);
  await closeCounts();

  await page.route('**/api/v1/projects/notification-counts', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }),
  );
  await page.evaluate(() => window.dispatchEvent(new Event('ndi:notification-counts-changed')));
  await page.getByRole('button', { name: '消息与审批数量加载失败', exact: true }).click();
  await expect(menu).toBeVisible();
  await expect(messages).toContainText('!');
  await expect(menu.getByRole('alert')).toContainText('数量暂不可用');
  await closeCounts();
  await page.unroute('**/api/v1/projects/notification-counts');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await openCounts(0, 0);
  await expect(menu.getByRole('alert')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('notification-counts.png'), fullPage: true });
});
