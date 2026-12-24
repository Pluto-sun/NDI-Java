import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { fillAntdDatePicker, getAntdFormItem, selectAntdOption } from '../antd-helpers';
import type {
  ApprovalPolicySnapshot,
  ApprovalPolicyRule,
} from '../../src/features/admin/approvalPoliciesApi';
import { requiredRevenueFields } from '../support/revenue';

async function login(page: Page, path: string, account: string) {
  await page.goto(path);
  await page.getByLabel('账号', { exact: true }).fill(account);
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path + '$'));
}

async function enableSelfReview(
  admin: Page,
  operation: ApprovalPolicyRule['operationType'],
  role: string,
) {
  await login(admin, '/admin/approval-policies', 'e2e_admin');
  const path = '/api/v1/admin/approval-policies';
  const token = (await (await admin.request.get('/api/v1/auth/csrf')).json()).data.token;
  const snapshot: ApprovalPolicySnapshot = (await (await admin.request.get(path)).json()).data;
  const save = async (version: number, rules: ApprovalPolicyRule[]) => {
    const result = await admin.request.put(path, {
      headers: { 'X-XSRF-TOKEN': token },
      data: { version, rules },
    });
    expect(result.ok(), await result.text()).toBeTruthy();
    return (await result.json()).data.version as number;
  };
  const rules = snapshot.rules.map((rule): ApprovalPolicyRule =>
    rule.operationType === operation && rule.initiatorRoleCode === role
      ? {
          ...rule,
          mode: 'REQUIRED',
          targetType: 'ROLE',
          targetRoleCodes: [role],
          targetAccountIds: [],
        }
      : rule,
  );
  const version = await save(snapshot.version, rules);
  return () => save(version, snapshot.rules);
}

test('真实会话动态授权后选本人推进项目并从本人待办审批', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const adminContext = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  const admin = await adminContext.newPage();
  const restore = await enableSelfReview(admin, 'PROJECT_STAGE', 'CITY_REPORTER');
  try {
    await login(page, '/opportunities/new', 'local_city');
    const me = (await (await page.request.get('/api/v1/auth/me')).json()).data;
    const name = '本人审批-' + randomUUID();
    const project = page.getByRole('dialog', { name: /^新建商机/ });
    const projectName = project.getByPlaceholder('请输入商机名称（至少 2 个字符）');
    await projectName.fill(name);
    await getAntdFormItem(project, '客户名称').locator('input').fill(name);
    await selectAntdOption(
      page,
      getAntdFormItem(project, '所属行业').locator('.ant-select'),
      '装备',
    );
    await getAntdFormItem(project, '预计总金额（万元）').locator('input').fill('100');
    await getAntdFormItem(project, '客户需求').locator('textarea').fill('自审全链路验收');
    await getAntdFormItem(project, '商机负责人').locator('textarea').fill('验收经理');
    await project.getByRole('checkbox', { name: '5G工业专网', exact: true }).check();
    await getAntdFormItem(project, '预计金额（万元）').locator('input').fill('50');
    await getAntdFormItem(project, '商机进展').locator('textarea').fill('已确认需求');
    await getAntdFormItem(project, '下一步动作').locator('textarea').fill('开展招标');
    await expect(projectName).toHaveValue(name);
    await expect(getAntdFormItem(project, '客户名称').locator('input')).toHaveValue(name);
    await project.getByRole('button', { name: '创建商机', exact: true }).click();
    await expect(page).toHaveURL(/\/opportunities\/[0-9a-f-]{36}$/);
    const projectId = page.url().split('/').at(-1)!;
    await page.getByRole('button', { name: '发起阶段推进', exact: true }).click();
    await selectAntdOption(
      page,
      getAntdFormItem(page, '指定审批人').locator('.ant-select'),
      me.displayName,
    );
    await fillAntdDatePicker(page, page.getByLabel('拟招标月份', { exact: true }), '2026-12');
    await page.screenshot({ path: testInfo.outputPath('self-selected.png') });
    const submission = page.waitForResponse(
      (r) => r.url().endsWith('/stage-advancements') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '提交阶段推进申请', exact: true }).click();
    const response = await submission;
    expect(response.request().postDataJSON().approverId).toBe(me.id);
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
    const detail = (await (await page.request.get('/api/v1/opportunities/' + projectId)).json())
      .data;
    expect(detail.currentStageCode).toBe('BIDDING');
    const inbox = (await (await page.request.get('/api/v1/projects/approvals/inbox')).json()).data;
    expect(JSON.stringify(inbox)).not.toContain(application.id);
  } finally {
    try {
      await restore();
    } finally {
      await adminContext.close();
    }
  }
});

test('真实接口人会话选本人认定计收并完成本人待办', async ({ page, browser }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const adminContext = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  const admin = await adminContext.newPage();
  const restore = await enableSelfReview(admin, 'REVENUE_RECOGNITION', 'INTERFACE_REVIEWER');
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
    await selectAntdOption(
      page,
      getAntdFormItem(form, '审核人').locator('.ant-select'),
      me.displayName,
    );
    await form.getByLabel('认定金额（元）', { exact: true }).fill('7.123456789012345');
    await form.getByLabel('通报项目名称', { exact: true }).fill('接口人本人认定');
    await selectAntdOption(
      page,
      getAntdFormItem(form, '项目状态').locator('.ant-select'),
      '已上线',
    );
    await selectAntdOption(
      page,
      getAntdFormItem(form, '对应省分（集成）').locator('.ant-select'),
      '本地演示省',
    );
    await expect(getAntdFormItem(form, '对应省分（集成）')).toContainText('本地演示省');
    await page.screenshot({ path: testInfo.outputPath('revenue-self-selected.png') });
    await form.getByRole('button', { name: '提交认定申请', exact: true }).click();
    const recognition = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/' + entry.id + '/recognition'),
    );
    await form.getByRole('button', { name: '确认提交', exact: true }).click();
    expect((await recognition).postDataJSON().approverId).toBe(me.id);
    await expect(form).toHaveCount(0);
    await page.goto('/approvals?sourceType=REVENUE_RECOGNITION');
    const item = page.getByRole('row').filter({ hasText: '接口人本人认定' }).first();
    await item.getByRole('button', { name: '查看详情' }).click();
    await page.screenshot({ path: testInfo.outputPath('revenue-self-inbox.png') });
    await page.getByTestId('approval-full-detail-link').click();
    await page.getByRole('tab', { name: /审核申请/ }).click();
    await page.getByRole('button', { name: '通过', exact: true }).click();
    await page
      .getByRole('dialog', { name: '通过计收认定申请', exact: true })
      .getByRole('button', { name: '确认', exact: true })
      .click();
    await expect(page.getByText('审批操作已完成', { exact: true })).toBeVisible();
    await page.reload();
    const current = page
      .getByRole('tabpanel', { name: '来源与认定' })
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: '当前生效认定', exact: true }) });
    await expect(current).toContainText('7.123456789012345');
    await expect(current).toContainText('接口人本人认定');
    await page.getByRole('tab', { name: /审核申请/ }).click();
    await expect(page.getByRole('button', { name: '通过', exact: true })).toHaveCount(0);
    const result = (await (await page.request.get('/api/v1/revenue/entries/' + entry.id)).json())
      .data;
    expect(result.recognition.amount).toBe('7.123456789012345');
    await page.screenshot({ path: testInfo.outputPath('revenue-self-approved.png') });
  } finally {
    try {
      await restore();
    } finally {
      await adminContext.close();
    }
  }
});
