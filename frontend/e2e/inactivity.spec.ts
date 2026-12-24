import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { NotificationCounts } from '../src/shared/projects/types';
import { accountAction, getAntdFormItem } from './antd-helpers';
import { chooseActor, createProject, get, ids, post } from './support/projects';

const { leader, reporter, admin } = ids;

test('督办从省分转发地市，追加进展后在历史中闭环', async ({ page, request }, testInfo) => {
  const projectName = `浏览器督办验收-${randomUUID()}`;
  const project = await createProject(request, projectName);
  // 30 天督办按省分配置投递，未配置时会转至接口人。
  const url = 'http://127.0.0.1:18080/api/v1/admin/reminder-recipients/' + ids.province;
  const headers = { 'X-NDI-Actor-Id': admin };
  const config = await request.get(url, { headers });
  expect(config.ok()).toBeTruthy();
  const saved = await request.put(url, {
    headers,
    data: { version: (await config.json()).data.version, recipientIds: [leader] },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  const { caseId, audience } = await post<{ caseId: string; audience: string }>(
    request,
    admin,
    '/admin/inactivity-reminders/trigger',
    {
      projectId: project.id,
      days: 30,
    },
  );
  expect(audience).toBe('PROVINCE');
  await page.goto('/notifications?source=INACTIVITY');
  await chooseActor(page, leader);
  await expect(page.getByRole('heading', { name: '消息通知', exact: true })).toBeVisible();
  const card = page.getByRole('row').filter({ hasText: projectName });
  const countsBefore = await get<NotificationCounts>(request, leader, '/notification-counts');
  await page.route('**/notifications/unified/*/read', (route) =>
    route.fulfill({ status: 503, body: '{}' }),
  );
  await page.getByTestId('notification-read-' + caseId).click();
  await expect(page.getByTestId('notifications-error-alert')).toBeVisible();
  await page.unroute('**/notifications/unified/*/read');
  await page.getByTestId('notification-read-' + caseId).click();
  await expect(card.getByText('已读', { exact: true })).toBeVisible();

  const countsAfter = await get<NotificationCounts>(request, leader, '/notification-counts');
  expect(countsAfter.count).toBe(countsBefore.count - 1);
  expect(countsAfter.inactivityUnreadCount).toBe(countsBefore.inactivityUnreadCount - 1);
  expect(countsAfter.inactivityPendingCount).toBe(countsBefore.inactivityPendingCount);
  await page.reload();
  await expect(card.getByText('已读', { exact: true })).toBeVisible();
  await expect(page.getByTestId('notification-read-' + caseId)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('inactivity-read-pending.png'),
    fullPage: true,
  });
  // 统一消息只提供已读和跳转，转发及历史状态通过督办接口核验。
  const history = async (actor: string) =>
    (
      await get<{ items: { id: string; status: string; events: { summary: string }[] }[] }>(
        request,
        actor,
        '/inactivity-notices?history=true&page=0&size=100',
      )
    ).items.find((item) => item.id === caseId);
  const note = '请更新本周客户交流进展';
  await post(request, leader, '/inactivity-cases/' + caseId + '/forward', {
    recipientId: reporter,
    note,
  });
  expect(await history(leader)).toMatchObject({ status: 'FORWARDED' });
  expect(JSON.stringify((await history(leader))?.events)).toContain(note);
  await accountAction(page, '切换测试账号');
  await chooseActor(page, reporter);
  await page.goto('/notifications?source=INACTIVITY');
  await expect(page.getByTestId('notification-read-' + caseId)).toBeVisible();
  await page.getByTestId('notification-open-' + caseId).click();
  await expect(page).toHaveURL('/opportunities/' + project.id);
  await expect(page.getByRole('heading', { name: projectName, exact: true })).toBeVisible();
  const drawer = page.getByTestId('project-detail-drawer');
  await getAntdFormItem(drawer, '进展内容').locator('textarea').fill('客户确认下一轮方案交流时间');
  await getAntdFormItem(drawer, '下一步动作').locator('textarea').fill('准备交流材料');
  await page.getByRole('button', { name: '追加进展', exact: true }).click();
  await expect(page.getByText('项目进展已保存。', { exact: true })).toBeVisible();
  await page.goto('/notifications?source=INACTIVITY');
  await expect(card.getByText('已读', { exact: true })).toBeVisible();
  expect(await history(reporter)).toMatchObject({ status: 'RESOLVED' });
  expect(JSON.stringify((await history(reporter))?.events)).toContain('项目发生有效更新，督办闭环');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('inactivity-resolved.png'), fullPage: true });
});
