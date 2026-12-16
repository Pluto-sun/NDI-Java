import { requiredRevenueFields } from '../support/revenue';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, path: string, account: string) {
  await page.goto(path);
  await page.getByLabel('账号', { exact: true }).fill(account);
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path + '$'));
}

test('真实会话动态授权后选本人推进项目并从本人待办审批', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const adminContext = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  const admin = await adminContext.newPage();
  await login(admin, '/admin/permissions', 'e2e_admin');
  await admin.getByRole('option').filter({ hasText: 'CITY_REPORTER' }).click();
  await admin
    .getByRole('checkbox', { name: '项目管理 - 阶段推进 - 允许审批', exact: true })
    .check();
  await admin.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(
    admin.getByText('已保存；在线用户重新登录后更新菜单，后端接口校验即时生效'),
  ).toBeVisible();
  try {
    await login(page, '/projects/new', 'local_city');
    const me = (await (await page.request.get('/api/v1/auth/me')).json()).data;
    const name = '本人审批-' + randomUUID();
    await page.getByRole('textbox', { name: '项目名称', exact: true }).fill(name);
    await page.getByRole('textbox', { name: '客户名称', exact: true }).fill(name);
    await page.getByRole('combobox', { name: '客户所属行业', exact: true }).selectOption('C25');
    await page.getByRole('spinbutton', { name: '项目总金额（万元）', exact: true }).fill('100');
    await page.getByRole('textbox', { name: '客户需求', exact: true }).fill('自审全链路验收');
    await page.getByRole('textbox', { name: '项目负责人', exact: true }).fill('验收经理');
    await page.getByRole('checkbox', { name: '5G工业专网', exact: true }).check();
    await page.getByRole('spinbutton', { name: '预计金额（万元）', exact: true }).fill('50');
    await page.getByRole('textbox', { name: '项目进展', exact: true }).fill('已确认需求');
    await page.getByRole('textbox', { name: '下一步动作', exact: true }).fill('开展招标');
    await page.getByRole('button', { name: '创建项目', exact: true }).click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    const projectId = page.url().split('/').at(-1)!;
    await page.getByRole('button', { name: '发起阶段推进', exact: true }).click();
    await page.getByRole('combobox', { name: '指定审批人', exact: true }).selectOption(me.id);
    await page.getByLabel('拟招标月份', { exact: true }).fill('2026-12');
    await page.screenshot({ path: testInfo.outputPath('self-selected.png') });
    const submission = page.waitForResponse(
      (r) => r.url().endsWith('/stage-advancements') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '提交阶段推进申请', exact: true }).click();
    const response = await submission;
    expect(response.ok(), await response.text()).toBeTruthy();
    const application = (await response.json()).data;
    await page.goto('/approvals');
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('self-inbox.png') });
    await page.goto('/approvals/' + application.id);
    await page.getByRole('button', { name: '审批通过', exact: true }).click();
    await expect(page.getByText('审批已通过，项目正式数据已更新。', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('self-approved.png') });
    await page.reload();
    await expect(page.getByRole('button', { name: '审批通过', exact: true })).toHaveCount(0);
    const detail = (await (await page.request.get('/api/v1/projects/' + projectId)).json()).data;
    expect(detail.currentStageCode).toBe('BIDDING');
    const inbox = (await (await page.request.get('/api/v1/projects/approvals/inbox')).json()).data;
    expect(JSON.stringify(inbox)).not.toContain(application.id);
  } finally {
    await admin.getByRole('button', { name: '恢复默认', exact: true }).click();
    await admin.getByRole('button', { name: '确认恢复默认', exact: true }).click();
    await expect(
      admin.getByRole('checkbox', { name: '项目管理 - 阶段推进 - 允许审批', exact: true }),
    ).not.toBeChecked();
    await adminContext.close();
  }
});

test('真实接口人会话选本人认定计收并完成本人待办', async ({ page, browser }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const adminContext = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  const admin = await adminContext.newPage();
  await login(admin, '/admin/permissions', 'e2e_admin');
  await admin.getByRole('option').filter({ hasText: 'INTERFACE_REVIEWER' }).click();
  await admin
    .getByRole('checkbox', { name: '计收管理 - 计收认定 - 允许审批', exact: true })
    .check();
  await admin.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(
    admin.getByText('已保存；在线用户重新登录后更新菜单，后端接口校验即时生效'),
  ).toBeVisible();
  try {
    const token = (await (await adminContext.request.get('/api/v1/auth/csrf')).json()).data.token;
    const created = await adminContext.request.post('/api/v1/revenue/entries', {
      headers: { 'X-XSRF-TOKEN': token },
      data: {
        source: {
          ...requiredRevenueFields,
          三化分类: '数字化',
          合同编号: randomUUID(),
          条款编号: '01',
          自然客户名称: '本人认定验收',
          条款金额: '100',
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const entry = (await created.json()).data;
    await login(page, '/revenue/' + entry.id, 'local_reviewer');
    const me = (await (await page.request.get('/api/v1/auth/me')).json()).data;
    await page.getByRole('button', { name: '首次认定', exact: true }).click();
    const form = page.getByRole('dialog', { name: '首次认定', exact: true });
    await form.getByRole('combobox', { name: '审核人', exact: true }).selectOption(me.id);
    await form.getByLabel('认定金额（元）', { exact: true }).fill('7');
    await form.getByLabel('通报项目名称', { exact: true }).fill('接口人本人认定');
    await form.getByRole('combobox', { name: '项目状态', exact: true }).selectOption('已上线');
    await form
      .getByRole('combobox', { name: '对应省分（集成）', exact: true })
      .selectOption({ label: '本地演示省' });
    await page.screenshot({ path: testInfo.outputPath('revenue-self-selected.png') });
    await form.getByRole('button', { name: '提交认定申请', exact: true }).click();
    await form.getByRole('button', { name: '确认提交', exact: true }).click();
    await expect(form).toHaveCount(0);
    await page.goto('/approvals?business=revenue');
    const item = page
      .locator('.message-item')
      .filter({ has: page.locator(`a[href="/revenue/${entry.id}"]`) });
    await expect(item).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath('revenue-self-inbox.png') });
    await item.getByRole('link', { name: '查看并处理' }).click();
    await page.getByRole('button', { name: '通过', exact: true }).click();
    await page
      .getByRole('dialog', { name: '通过计收认定申请', exact: true })
      .getByRole('button', { name: '确认', exact: true })
      .click();
    await expect(page.getByText('审批操作已完成', { exact: true })).toBeVisible();
    await page.reload();
    const current = page.getByRole('heading', { name: '当前生效认定', exact: true }).locator('..');
    await expect(current).toContainText('7.00');
    await expect(current).toContainText('接口人本人认定');
    await expect(page.getByRole('button', { name: '通过', exact: true })).toHaveCount(0);
    const result = (await (await page.request.get('/api/v1/revenue/entries/' + entry.id)).json())
      .data;
    expect(result.recognition.amount).toBe('7.00');
    await page.screenshot({ path: testInfo.outputPath('revenue-self-approved.png') });
  } finally {
    await admin.getByRole('button', { name: '恢复默认', exact: true }).click();
    await admin.getByRole('button', { name: '确认恢复默认', exact: true }).click();
    await expect(
      admin.getByRole('checkbox', { name: '计收管理 - 计收认定 - 允许审批', exact: true }),
    ).not.toBeChecked();
    await adminContext.close();
  }
});
