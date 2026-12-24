import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { accountAction, selectAntdOption } from './antd-helpers';
import { expectDescription, expectRule } from './support/ledgerLayout';
import { chooseActor, createProject, ids, post } from './support/projects';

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
      url.searchParams.get('view') === 'processed' && url.searchParams.get('status') === 'REJECTED',
  );
  await page.reload();
  await expect(page.getByRole('tab', { name: '已处理', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('已驳回');

  await page.route('**/approvals/unified?*', (route) => route.fulfill({ status: 503, body: '{}' }));
  await selectAntdOption(page, '审批状态', '已通过');
  await page.getByTestId('approvals-query-btn').click();
  await expect(page.getByTestId('approvals-retry-btn')).toBeVisible();
  await page.unroute('**/approvals/unified?*');
  await page.getByTestId('approvals-retry-btn').click();
  await selectAntdOption(page, '审批状态', '已驳回');
  await page.getByTestId('approvals-query-btn').click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get('view') === 'processed' && url.searchParams.get('status') === 'REJECTED',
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
      lines: Array.from(range.getClientRects(), ({ left, right, top, bottom, width, height }) => ({
        left,
        right,
        top,
        bottom,
        width,
        height,
      })),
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
  await detail.getByRole('button', { name: '关闭审批详情', exact: true }).click();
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
