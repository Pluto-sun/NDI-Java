import { expect, test, type Page } from '@playwright/test';
import { randomUUID, randomInt } from 'node:crypto';
import { accountAction, selectAntdOption, getAntdFormItem } from './antd-helpers';
import { expectDescription, expectRule } from './support/ledgerLayout';
import { chooseActor, createProject, ids, post, get } from './support/projects';
import { type NotificationCounts } from '../src/shared/projects/types';
import { closeOpenDialogs } from './support/modals';
import { type ApprovalPolicySnapshot } from '../src/features/admin/approvalPoliciesApi';
import { type UnifiedNotificationPage } from '../src/features/approvals/unifiedNotificationsApi';

test.describe('approval-records', () => {
  test('审批记录保留已办结果、支持状态筛选及重试，管理员查看不获得审批权', async ({
    page,
    request,
  }, testInfo) => {
    const name = `记录-${randomUUID()}`;
    const project = await createProject(request, name);
    const approval = await post<{ id: string }>(
      request,
      ids.reporter,
      `/${project.id}/major-changes`,
      {
        changeType: 'PROJECT_NAME',
        initiatorLevel: 'CITY',
        approverId: ids.leader,
        reason: '审批记录复现',
        projectName: `${name}-调整`,
      },
    );
    await post(request, ids.leader, `/approvals/${approval.id}/decision`, {
      approved: false,
      opinion: '记录验收驳回',
    });
    await page.goto('/approvals');
    await chooseActor(page, ids.leader);
    await page.getByRole('tab', { name: '已处理', exact: true }).click();
    await selectAntdOption(page, '审批状态', '已驳回');
    await page.getByTestId('approvals-query-btn').click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('view') === 'processed' &&
        url.searchParams.get('status') === 'REJECTED',
    );
    await page.reload();
    await expect(page.getByRole('tab', { name: '已处理', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toContainText('已驳回');

    await page.route('**/approvals/unified?*', (route) =>
      route.fulfill({ status: 503, body: '{}' }),
    );
    await selectAntdOption(page, '审批状态', '已通过');
    await page.getByTestId('approvals-query-btn').click();
    await expect(page.getByTestId('approvals-retry-btn')).toBeVisible();
    await page.unroute('**/approvals/unified?*');
    await page.getByTestId('approvals-retry-btn').click();
    await selectAntdOption(page, '审批状态', '已驳回');
    await page.getByTestId('approvals-query-btn').click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('view') === 'processed' &&
        url.searchParams.get('status') === 'REJECTED',
    );
    const records = new URL(page.url());
    await page.getByTestId('approval-detail-' + approval.id).click();
    await expect(page.getByTestId('approval-detail-drawer')).toContainText('记录验收驳回');
    await page.getByTestId('approval-full-detail-link').click();
    await expect(page).toHaveURL((url) => url.pathname === `/approvals/${approval.id}`);
    expect(new URL(page.url()).search).toBe(records.search);
    await expect(page.getByRole('heading', { name: '申请详情', exact: true })).toBeVisible();
    const detail = page.getByRole('dialog', { name: '审批详情', exact: true });
    const projectLink = detail.getByRole('link', { name, exact: true });
    await expect(projectLink).toHaveAttribute('href', `/opportunities/${project.id}`);
    await expect(projectLink).toBeVisible();
    await expect(projectLink).toHaveText(name);
    // Inline links have no clientWidth. Measure every text fragment against the cell content box.
    const { lines, bounds } = await projectLink.evaluate((link) => {
      const cell = link.closest('td');
      if (!cell) throw new Error('项目链接缺少详情单元格');
      const rect = cell.getBoundingClientRect();
      const style = getComputedStyle(cell);
      const range = document.createRange();
      range.selectNodeContents(link);
      return {
        lines: Array.from(
          range.getClientRects(),
          ({ left, right, top, bottom, width, height }) => ({
            left,
            right,
            top,
            bottom,
            width,
            height,
          }),
        ),
        bounds: {
          left: rect.left + cell.clientLeft + parseFloat(style.paddingLeft),
          right: rect.left + cell.clientLeft + cell.clientWidth - parseFloat(style.paddingRight),
          top: rect.top + cell.clientTop + parseFloat(style.paddingTop),
          bottom: rect.top + cell.clientTop + cell.clientHeight - parseFloat(style.paddingBottom),
        },
      };
    });
    expect(new Set(lines.map((line) => line.top)).size).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.width).toBeGreaterThan(0);
      expect(line.height).toBeGreaterThan(0);
      expect(line.left).toBeGreaterThanOrEqual(bounds.left - 1);
      expect(line.right).toBeLessThanOrEqual(bounds.right + 1);
      expect(line.top).toBeGreaterThanOrEqual(bounds.top - 1);
      expect(line.bottom).toBeLessThanOrEqual(bounds.bottom + 1);
    }
    await expectDescription(detail, '变更原因', '审批记录复现');
    await expectDescription(detail, '审核意见', '记录验收驳回');
    await expectRule(detail, '审批生效说明', '审批通过前不更改项目正式数据');
    await expect(detail).toBeVisible();
    await expect(detail.getByText('记录验收驳回', { exact: true })).toBeVisible();
    await detail.getByTestId('drawer-cancel-btn').click();
    await expect(detail).toHaveCount(0);
    await expect(page).toHaveURL(records.href);
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.admin);
    await page.goto(`/approvals/${approval.id}`);
    await expect(detail.getByText('记录验收驳回', { exact: true })).toBeVisible();
    const pending = await post<{ id: string }>(
      request,
      ids.reporter,
      `/${project.id}/major-changes`,
      {
        changeType: 'PROJECT_NAME',
        initiatorLevel: 'CITY',
        approverId: ids.leader,
        reason: '验证管理员只读',
        projectName: `${name}-再次调整`,
      },
    );
    await page.goto(`/approvals/${pending.id}`);
    await expect(page.getByRole('heading', { name: '申请详情', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '审批通过', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '驳回申请', exact: true })).toHaveCount(0);
    const denied = await request.post(
      `http://127.0.0.1:18080/api/v1/projects/approvals/${pending.id}/decision`,
      {
        headers: { 'X-NDI-Actor-Id': ids.admin },
        data: { approved: true },
      },
    );
    expect(denied.status()).toBe(403);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await page.screenshot({
      path: testInfo.outputPath('approval-records-readonly.png'),
      fullPage: true,
    });
  });
});

test.describe('drafts-and-decisions', () => {
  async function confirmDialog(page: Page, accept: boolean, action: () => Promise<unknown>) {
    if (/\/approvals\//.test(page.url())) {
      await action();
      await page
        .getByRole('dialog', { name: '撤销审批申请', exact: true })
        .getByRole('button', { name: accept ? '确认撤销' : '保留申请', exact: true })
        .click();
      return;
    }
    await expect(page.locator('.ant-popconfirm:visible')).toHaveCount(0);
    await action();
    await page
      .locator('.ant-popconfirm:visible')
      .getByRole('button', { name: accept ? /^确认(载入|删除)$/ : /^取消$/ })
      .click();
  }

  async function switchActor(page: Page, actor: string) {
    await accountAction(page, '切换测试账号');
    await chooseActor(page, actor);
  }

  test('较晚返回的初始化请求不覆盖驳回校验提示', async ({ page, request }) => {
    const name = `延迟-${randomUUID()}`;
    const project = await createProject(request, name);
    const approval = await post<{ id: string }>(
      request,
      ids.reporter,
      `/${project.id}/major-changes`,
      {
        changeType: 'PROJECT_NAME',
        initiatorLevel: 'CITY',
        approverId: ids.leader,
        reason: '验证过期响应隔离',
        projectName: `修改-${name}`,
      },
    );
    let release: (() => void) | undefined;
    let finished: (() => void) | undefined;
    const released = new Promise<void>((resolve) => {
      finished = resolve;
    });
    let count = 0;
    await page.route(`**/api/v1/projects/approvals/${approval.id}`, async (route) => {
      if (route.request().method() !== 'GET' || ++count !== 1) return route.continue();
      const response = await route.fetch();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      await route.fulfill({ response });
      finished!();
    });
    await page.goto(`/approvals/${approval.id}`);
    await chooseActor(page, ids.leader);
    await expect.poll(() => !!release).toBe(true);
    await page.getByRole('button', { name: '驳回申请', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('驳回必须填写审核意见。');
    release!();
    await released;
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page.getByRole('alert')).toHaveText('驳回必须填写审核意见。');
    expect(
      (await get<{ status: string }>(request, ids.reporter, `/approvals/${approval.id}`)).status,
    ).toBe('PENDING');
  });

  test('未填完整项目保存草稿、刷新载入、更新、本人隔离与确认删除', async ({ page, request }) => {
    const title = `草稿-${randomUUID()}`;
    await page.goto('/opportunities/new');
    await chooseActor(page, ids.reporter);
    const create = page.getByRole('dialog', { name: /^新建商机/ });
    const name = getAntdFormItem(create, '商机名称').getByRole('textbox');
    const need = getAntdFormItem(create, '客户需求').getByRole('textbox');
    await name.fill(title);
    await page.getByRole('button', { name: '保存草稿', exact: true }).click();
    await expect(page.getByText('草稿已保存，不会进入商机统计。', { exact: true })).toBeVisible();
    const mine = await get<{ items: { id: string; title: string }[] }>(
      request,
      ids.reporter,
      '/drafts',
    );
    const saved = mine.items.find((item) => item.title === title)!;
    expect(saved).toBeDefined();
    expect(
      (
        await get<{ totalElements: number }>(
          request,
          ids.reporter,
          `?projectName=${encodeURIComponent(title)}`,
        )
      ).totalElements,
    ).toBe(0);
    const others = await get<{ items: { id: string }[] }>(request, ids.leader, '/drafts');
    expect(others.items.some((item) => item.id === saved.id)).toBe(false);
    await page.reload();
    const row = create
      .getByText(title, { exact: true })
      .locator('xpath=ancestor::div[.//button[normalize-space(.)="继续填写"]][1]');
    await expect(row).toBeVisible();
    await name.fill('尚未保存的内容');
    await confirmDialog(page, false, () =>
      row.getByRole('button', { name: '继续填写', exact: true }).click(),
    );
    await expect(name).toHaveValue('尚未保存的内容');
    await confirmDialog(page, true, () =>
      row.getByRole('button', { name: '继续填写', exact: true }).click(),
    );
    await expect(name).toHaveValue(title);
    await create.getByRole('button', { name: '取消', exact: true }).click();
    await page.getByRole('button', { name: '继续编辑', exact: true }).click();
    await expect(name).toHaveValue(title);
    await need.fill('更新后的草稿需求');
    await page.getByRole('button', { name: '更新草稿', exact: true }).click();
    await expect(page.getByText('草稿已保存，不会进入商机统计。', { exact: true })).toBeVisible();
    await page.reload();
    await confirmDialog(page, true, () =>
      row.getByRole('button', { name: '继续填写', exact: true }).click(),
    );
    await expect(need).toHaveValue('更新后的草稿需求');
    await confirmDialog(page, false, () =>
      row.getByRole('button', { name: '删除', exact: true }).click(),
    );
    await expect(row).toBeVisible();
    await confirmDialog(page, true, () =>
      row.getByRole('button', { name: '删除', exact: true }).click(),
    );
    await expect(row).toHaveCount(0);
    const remaining = await get<{ items: { id: string }[] }>(request, ids.reporter, '/drafts');
    expect(remaining.items.some((item) => item.id === saved.id)).toBe(false);
    const notice = page.getByRole('alert');
    await expect(notice).toHaveCount(1);
    await expect(notice).toHaveClass(/ant-alert-success/);
    await expect(notice).toHaveText(`已载入草稿“${title}”。`);
  });

  test('撤销与驳回均不落主档，驳回意见必填且需新建申请', async ({ page, request }) => {
    const name = `决策-${randomUUID()}`;
    const project = await createProject(request, name);
    const before = await get<{ projectName: string; versionNo: number }>(
      request,
      ids.reporter,
      `/${project.id}`,
    );
    expect(typeof before.versionNo).toBe('number');
    await page.goto(`/opportunities/${project.id}`);
    await chooseActor(page, ids.reporter);
    async function submit() {
      await page.getByRole('button', { name: '发起重大变更', exact: true }).click();
      const form = page.getByRole('form', { name: '重大变更申请', exact: true });
      await getAntdFormItem(form, /^调整后项目名称/)
        .locator('input')
        .fill(`更名-${name}`);
      await selectAntdOption(page, '重大变更审批人', '演示省分负责人', { scope: form });
      await getAntdFormItem(form, '变更原因').locator('textarea').fill('隔离验收撤销和驳回');
      await page
        .getByRole('dialog', { name: '重大变更申请', exact: true })
        .getByRole('button', { name: '提交重大变更申请', exact: true })
        .click();
      await page.getByRole('link', { name: '查看申请', exact: true }).click();
      await expect(page).toHaveURL(/\/approvals\/[0-9a-f-]{36}$/);
      return page.url().split('/').at(-1)!;
    }
    const withdrawnId = await submit();
    await confirmDialog(page, false, () =>
      page.getByRole('button', { name: '撤销申请', exact: true }).click(),
    );
    await expect(page.getByRole('button', { name: '撤销申请', exact: true })).toBeVisible();
    await confirmDialog(page, true, () =>
      page.getByRole('button', { name: '撤销申请', exact: true }).click(),
    );
    await expect(page.getByText('申请已撤销。', { exact: true })).toBeVisible();
    expect(
      (await get<{ status: string }>(request, ids.reporter, `/approvals/${withdrawnId}`)).status,
    ).toBe('WITHDRAWN');
    await page.goto(`/opportunities/${project.id}`);
    const rejectedId = await submit();
    expect(rejectedId).not.toBe(withdrawnId);
    await switchActor(page, ids.leader);
    await page.getByRole('button', { name: '驳回申请', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: '驳回必须填写审核意见。' })).toHaveText(
      '驳回必须填写审核意见。',
    );
    expect(
      (await get<{ status: string }>(request, ids.reporter, `/approvals/${rejectedId}`)).status,
    ).toBe('PENDING');
    await page
      .getByRole('textbox', { name: '审核意见（通过时可选，驳回时必填）', exact: true })
      .fill('客户名称尚未正式确认');
    await page.getByRole('button', { name: '驳回申请', exact: true }).click();
    await expect(page.getByText('申请已驳回，项目正式数据未变化。', { exact: true })).toBeVisible();
    expect(await get(request, ids.reporter, `/approvals/${rejectedId}`)).toMatchObject({
      status: 'REJECTED',
      reviewOpinion: '客户名称尚未正式确认',
    });
    await expect(page.getByRole('button', { name: '审批通过', exact: true })).toHaveCount(0);
    const after = await get<{ projectName: string; versionNo: number }>(
      request,
      ids.reporter,
      `/${project.id}`,
    );
    expect(after.projectName).toBe(before.projectName);
    expect(after.versionNo).toBe(before.versionNo);
    await closeOpenDialogs(page);
    await switchActor(page, ids.reporter);
    await page.goto(`/opportunities/${project.id}`);
    const nextId = await submit();
    expect(nextId).not.toBe(rejectedId);
    await confirmDialog(page, true, () =>
      page.getByRole('button', { name: '撤销申请', exact: true }).click(),
    );
    await expect(page.getByText('申请已撤销。', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('inactivity', () => {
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
    await getAntdFormItem(drawer, '进展内容')
      .locator('textarea')
      .fill('客户确认下一轮方案交流时间');
    await getAntdFormItem(drawer, '下一步动作').locator('textarea').fill('准备交流材料');
    await page.getByRole('button', { name: '追加进展', exact: true }).click();
    await expect(page.getByText('项目进展已保存。', { exact: true })).toBeVisible();
    await page.goto('/notifications?source=INACTIVITY');
    await expect(card.getByText('已读', { exact: true })).toBeVisible();
    expect(await history(reporter)).toMatchObject({ status: 'RESOLVED' });
    expect(JSON.stringify((await history(reporter))?.events)).toContain(
      '项目发生有效更新，督办闭环',
    );
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('inactivity-resolved.png'), fullPage: true });
  });
});

test.describe('major-change', () => {
  test('一份申请修改名称总额与分类金额，由指定省分审批后共同生效', async ({
    page,
    request,
  }, testInfo) => {
    const projectName = `组合变更验收-${randomUUID()}`;
    const newName = `核准-${projectName}`;
    const project = await createProject(request, projectName);
    await page.goto(`/opportunities/${project.id}`);
    await chooseActor(page, ids.reporter);
    await page.getByRole('button', { name: '发起重大变更', exact: true }).click();
    const form = page.getByRole('form', { name: '重大变更申请', exact: true });
    await form.getByRole('checkbox', { name: '变更项目总金额', exact: true }).check();
    await form.getByRole('checkbox', { name: '变更5G工业专网金额', exact: true }).check();
    await form.getByRole('checkbox', { name: '变更格物工业互联网平台金额', exact: true }).check();
    await getAntdFormItem(form, /^调整后项目名称/)
      .locator('input')
      .fill(newName);
    await getAntdFormItem(form, /^调整后项目总金额/)
      .locator('input')
      .fill('150.00');
    await getAntdFormItem(form, /^调整后5G工业专网金额/)
      .locator('input')
      .fill('80.00');
    await getAntdFormItem(form, /^调整后格物工业互联网平台金额/)
      .locator('input')
      .fill('20.00');
    await selectAntdOption(page, '重大变更审批人', '演示省分负责人', { scope: form });
    await getAntdFormItem(form, '变更原因')
      .locator('textarea')
      .fill('客户确认新的项目范围及三化预算');
    await page
      .getByRole('dialog', { name: '重大变更申请', exact: true })
      .getByRole('button', { name: '提交重大变更申请', exact: true })
      .click();
    await page.getByRole('link', { name: '查看申请', exact: true }).click();
    const table = page.getByRole('table', { name: '重大变更字段对照', exact: true });
    await expect(table.getByRole('row')).toHaveCount(5);
    await table
      .getByRole('columnheader', { name: '申请目标值', exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      table.getByRole('columnheader', { name: '申请目标值', exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expect(table.getByRole('row').filter({ hasText: '5G工业专网金额' })).toContainText(
      '50.00 万元',
    );
    await expect(table.getByRole('row').filter({ hasText: '5G工业专网金额' })).toContainText(
      '80.00 万元',
    );
    const before = await get<{ projectName: string; totalAmount: number }>(
      request,
      ids.reporter,
      `/${project.id}`,
    );
    expect(before.projectName).toBe(projectName);
    expect(before.totalAmount).toBe(100);
    await expect(page).toHaveURL(/\/approvals\/[0-9a-f-]{36}$/);
    const approvalUrl = page.url();
    await closeOpenDialogs(page);
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.leader);
    await page.goto(approvalUrl);
    await page.getByRole('button', { name: '审批通过', exact: true }).click();
    await expect(page.getByText('审批已通过，项目正式数据已更新。', { exact: true })).toBeVisible();
    const after = await get<{
      projectName: string;
      totalAmount: number;
      categoryAmounts: { categoryCode: string; expectedAmount: number }[];
    }>(request, ids.reporter, `/${project.id}`);
    expect(after.projectName).toBe(newName);
    expect(after.totalAmount).toBe(150);
    expect(
      after.categoryAmounts.find((item) => item.categoryCode === 'NETWORK')?.expectedAmount,
    ).toBe(80);
    expect(after.categoryAmounts.find((item) => item.categoryCode === 'GEWU')?.expectedAmount).toBe(
      20,
    );
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await page.screenshot({
      path: testInfo.outputPath('major-change-approved.png'),
      fullPage: true,
    });
  });
});

test.describe('message-center', () => {
  test('审批与消息统一列表按来源筛选，当前来源刷新保留且没有多个列表堆叠', async ({
    page,
    request,
  }, testInfo) => {
    const name = `消息排版-${randomUUID()}`;
    const project = await createProject(request, name);
    await post(request, ids.reporter, `/${project.id}/major-changes`, {
      changeType: 'TOTAL_AMOUNT',
      initiatorLevel: 'CITY',
      approverId: ids.leader,
      reason: '布局验收',
      totalAmount: '120.00',
    });
    await page.goto('/approvals');
    await chooseActor(page, ids.leader);
    await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible();
    for (const [domain, label, key, value] of [
      ['approvals', '计收认定（含来源变更）', 'sourceType', 'REVENUE_RECOGNITION'],
      ['notifications', '计收通知', 'source', 'REVENUE'],
    ]) {
      await page.goto('/' + domain);
      const source = page.getByTestId(domain + '-filter-source');
      await selectAntdOption(page, source, label);
      await page.getByTestId(domain + '-query-btn').click();
      await expect(page).toHaveURL((url) => url.searchParams.get(key) === value);
      await page.reload();
      await expect(source).toContainText(label);
      await expect(page.getByTestId(domain + '-page').getByRole('table')).toHaveCount(1);
      await page.screenshot({ path: testInfo.outputPath(domain + '.png'), fullPage: true });
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
  });
});

test.describe('notifications', () => {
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
    const notice = page.getByRole('row').filter({ hasText: '商机审批通知' });
    await notice.getByRole('button', { name: '标记已读' }).click();
    await openCounts(1, 1);
    await closeCounts();
    await expect(notice.getByText('已读', { exact: true })).toBeVisible();
    await notice.getByRole('button', { name: '查看详情' }).click();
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
    await notice.getByRole('button', { name: '查看详情' }).click();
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
    await expect(page.getByRole('button', { name: '消息与审批数量加载失败' })).toBeVisible();
    await page.reload();
    await openCounts(0, 0);
    await expect(menu.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('notification-counts.png'), fullPage: true });
  });
});

test.describe('unified-approval-policy', () => {
  test('审批规则保存、统一消息已读计数与三视图审批闭环', async ({ page, request }) => {
    await page.goto('/admin/permissions');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('heading', { name: '系统角色（10）' })).toBeVisible();
    await page.getByRole('option').filter({ hasText: 'CITY_REPORTER' }).click();
    await expect(page.getByTestId('role-permissions-policy-hint')).toBeVisible();
    await expect(page.getByText('二、审批流转权限')).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: '直接认定' })).toHaveCount(0);
    const path = '/api/v1/admin/approval-policies';
    const headers = { 'X-NDI-Actor-Id': ids.admin };
    const before: ApprovalPolicySnapshot = (
      await (await page.request.get(path, { headers })).json()
    ).data;
    const rule = before.rules.find(
      (r) => r.operationType === 'PROJECT_STAGE' && r.initiatorRoleCode === 'CITY_REPORTER',
    );
    const exempt = rule?.mode === 'REQUIRED';
    await page.goto('/admin/approval-policies');
    await page
      .getByTestId('policy-mode-PROJECT_STAGE-CITY_REPORTER')
      .getByText(exempt ? '免审直通' : '需审批')
      .click();
    const saved = page.waitForResponse(
      (r) => r.url().endsWith(path) && r.request().method() === 'PUT',
    );
    await page.getByTestId('approval-policies-save-btn').click();
    const response = await saved;
    expect(response.ok(), await response.text()).toBeTruthy();
    const after: ApprovalPolicySnapshot = (await response.json()).data;
    try {
      expect(after.rules).toContainEqual(
        expect.objectContaining({
          operationType: 'PROJECT_STAGE',
          initiatorRoleCode: 'CITY_REPORTER',
          mode: exempt ? 'EXEMPT' : 'REQUIRED',
        }),
      );
      await expect(page.getByTestId('approval-policies-save-btn')).toBeDisabled();
    } finally {
      const restored = await page.request.put(path, {
        headers,
        data: { version: after.version, rules: before.rules },
      });
      expect(restored.ok(), await restored.text()).toBeTruthy();
    }

    const name = '统一审批-' + randomUUID();
    const project = await createProject(request, name);
    const approval = await post<{ id: string }>(
      request,
      ids.reporter,
      '/' + project.id + '/major-changes',
      {
        changeType: 'TOTAL_AMOUNT',
        initiatorLevel: 'CITY',
        approverId: ids.leader,
        reason: name,
        totalAmount: '120.00',
      },
    );
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.leader);
    await page.goto('/notifications');
    await selectAntdOption(page, page.getByTestId('notifications-filter-source'), '审批通知');
    await selectAntdOption(page, page.getByTestId('notifications-filter-status'), '仅看未读');
    const filtered = page.waitForResponse(
      (r) =>
        r.url().includes('/notifications/unified?') &&
        r.url().includes('sourceType=APPROVAL') &&
        r.url().includes('read=false'),
    );
    await page.getByTestId('notifications-query-btn').click();
    const messages: UnifiedNotificationPage = (await (await filtered).json()).data;
    const notice = messages.items.find((item) => item.targetRoute === '/approvals/' + approval.id);
    if (!notice) throw new Error('未找到本次商机审批通知');
    const counts = await get<{ count: number; pendingApprovalCount: number }>(
      request,
      ids.leader,
      '/notification-counts',
    );
    const total = counts.count + counts.pendingApprovalCount;
    const bell = (n: number) =>
      page.getByRole('button', { name: `消息与审批，共 ${n} 项待处理或未读`, exact: true });
    await expect(bell(total)).toBeVisible();
    const read = page.getByTestId('notification-read-' + notice.id);
    await read.click();
    await expect(bell(total - 1)).toBeVisible();
    await expect(read).toHaveCount(0);
    await page.goto('/approvals?keyword=' + encodeURIComponent(name));
    await expect(page.getByRole('tab', { name: '待我审批' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.getByTestId('approval-detail-' + approval.id).click();
    await expect(page.getByTestId('approval-full-detail-link')).toHaveAttribute(
      'href',
      new RegExp('/approvals/' + approval.id),
    );
    await page.getByTestId('approval-drawer-reject-btn').click();
    const confirm = page.getByRole('button', { name: '确认驳回' });
    await confirm.click();
    await expect(page.getByText('请填写审核意见')).toBeVisible();
    await page.getByLabel('审核意见（必填）').fill('补充预算依据');
    await confirm.click();
    await expect(page.getByTestId('approval-detail-drawer')).toBeHidden();
    await page.getByRole('tab', { name: '已处理' }).click();
    await expect(page.getByRole('row').filter({ hasText: name })).toContainText('已驳回');
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await page.goto('/approvals?keyword=' + encodeURIComponent(name));
    await page.getByRole('tab', { name: '我发起的' }).click();
    await expect(page.getByTestId('approval-detail-' + approval.id)).toBeVisible();
    await expect(page.getByRole('tab', { name: '我发起的' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

test('统一撤回商机申请，列表确认、抽屉刷新及并发冲突', async ({ page, request }) => {
  const name = '撤回-' + randomUUID();
  const project = await createProject(request, name);
  const submit = () =>
    post<{ id: string }>(request, ids.reporter, `/${project.id}/major-changes`, {
      changeType: 'PROJECT_NAME',
      initiatorLevel: 'CITY',
      approverId: ids.leader,
      reason: '隔离撤回验收',
      projectName: name + '调整',
    });
  const first = await submit();
  const url = '/approvals?view=submitted&keyword=' + encodeURIComponent(name);
  await page.goto(url);
  await chooseActor(page, ids.reporter);
  await page.goto(url);
  const action = page.getByTestId('approval-withdraw-' + first.id);
  const confirm = page.getByTestId('approval-withdraw-submit-btn');
  await action.click();
  await page.getByTestId('approval-withdraw-cancel-btn').click();
  await expect(action).toBeVisible();
  await page.getByTestId('approval-detail-' + first.id).click();
  const drawer = page.getByTestId('approval-detail-drawer');
  const withdraw = page.getByTestId('approval-drawer-withdraw-btn');
  await withdraw.click();
  const endpoint = '**/approvals/unified/' + first.id + '/withdraw';
  await page.route(
    endpoint,
    (route) => route.fulfill({ status: 403, json: { code: 'FORBIDDEN', message: '无权撤回' } }),
    { times: 1 },
  );
  await confirm.click();
  await expect(page.getByTestId('approval-withdraw-modal')).toContainText('当前账号无权撤回该申请');
  const response = page.waitForResponse(endpoint);
  const counts = page.waitForResponse('**/projects/notification-counts');
  await confirm.click();
  const saved = await response;
  expect(saved.status()).toBe(200);
  expect(saved.request().postDataJSON()).toEqual({ sourceType: 'PROJECT_CITY_CHANGE' });
  expect((await counts).ok()).toBeTruthy();
  await expect(drawer).toContainText('已撤销');
  await expect(withdraw).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(action).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: name })).toContainText('已撤销');
  const next = await submit();
  await page.goto(url);
  await page.getByTestId('approval-withdraw-' + next.id).click();
  await post(request, ids.leader, `/approvals/${next.id}/decision`, {
    approved: false,
    opinion: '并发驳回',
  });
  const conflict = page.waitForResponse('**/approvals/unified/' + next.id + '/withdraw');
  await confirm.click();
  expect((await conflict).status()).toBe(409);
  await expect(
    page.getByRole('row').filter({ has: page.getByTestId('approval-detail-' + next.id) }),
  ).toContainText('已驳回');
  await expect(page.getByTestId('approval-withdraw-' + next.id)).toHaveCount(0);
});
