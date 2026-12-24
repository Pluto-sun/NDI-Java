import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { ApprovalPolicySnapshot } from '../src/features/admin/approvalPoliciesApi';
import type { UnifiedNotificationPage } from '../src/features/approvals/unifiedNotificationsApi';
import { accountAction, selectAntdOption } from './antd-helpers';
import { chooseActor, createProject, get, ids, post } from './support/projects';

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
  const before: ApprovalPolicySnapshot = (await (await page.request.get(path, { headers })).json())
    .data;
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
