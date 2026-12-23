import { accountAction } from './antd-helpers';
import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import {
  assertDesktopLayoutHealth,
  closeAllOverlays,
  fillAntdDatePicker,
  getAntdFormItem,
  getAntdTableRows,
  selectAntdOption,
  setAntdUploadFiles,
} from './antd-helpers';
import { closeOpenDialogs } from './support/modals';
import { ids, get, chooseActor } from './support/projects';

const timelines = new WeakMap<Page, object[]>();
test.afterEach(async ({ page }, info) => {
  await info.attach('local-actor-timeline', {
    body: JSON.stringify(timelines.get(page) ?? [], null, 2),
    contentType: 'application/json',
  });
});

const reviewer = '55555555-5555-4555-8555-555555555555';
const submittedLink = (page: Page) => page.getByRole('link', { name: '查看申请', exact: true });

async function switchActor(page: Page, actor: string) {
  const destination = page.url();
  await closeOpenDialogs(page);
  if (await page.getByTestId('app-account-menu').isVisible())
    await accountAction(page, '切换测试账号');
  const belongsToActor = (response: import('@playwright/test').Response) =>
    response.request().headers()['x-ndi-actor-id'] === actor;
  const meReady = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/projects/me' && belongsToActor(response),
  );
  const referenceReady = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/projects/reference-data' &&
      belongsToActor(response),
  );
  const [me, reference] = await Promise.all([meReady, referenceReady, chooseActor(page, actor)]);
  expect(me.ok()).toBeTruthy();
  expect(reference.ok()).toBeTruthy();
  const current: { data: { id: string; displayName: string } } = await me.json();
  expect(current.data.id).toBe(actor);
  await expect(page.getByTestId('app-account-menu')).toHaveAttribute(
    'aria-label',
    `账号菜单 ${current.data.displayName}`,
  );
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('ndi.local.actor')))
    .toBe(actor);
  await page.goto(destination);
  await expect(page.getByTestId('app-account-menu')).toHaveAttribute(
    'aria-label',
    `账号菜单 ${current.data.displayName}`,
  );
  await expect(page.getByRole('heading', { name: '选择账号', exact: true })).toHaveCount(0);
}

async function approve(page: Page, actor: string) {
  await submittedLink(page).click();
  await expect(page).toHaveURL(/\/approvals\/[0-9a-f-]{36}$/);
  await switchActor(page, actor);
  await page.getByRole('button', { name: '审批通过', exact: true }).click();
  await expect(page.getByText('审批已通过，项目正式数据已更新。', { exact: true })).toBeVisible();
  await switchActor(page, ids.reporter);
}

test('浏览器创建、材料上传、推进、转签、多合同及回退与终止只读', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const timeline: object[] = [];
  const started = Date.now();
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/(me|reference-data)$/.test(path))
      timeline.push({
        ms: Date.now() - started,
        event: 'request',
        path,
        actor: request.headers()['x-ndi-actor-id'],
      });
  });
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname;
    if (/\/(me|reference-data)$/.test(path) || response.status() === 401)
      timeline.push({
        ms: Date.now() - started,
        event: 'response',
        path,
        status: response.status(),
        actor: response.request().headers()['x-ndi-actor-id'],
      });
  });
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame())
      timeline.push({
        ms: Date.now() - started,
        event: 'navigation',
        path: new URL(frame.url()).pathname,
      });
  });
  await page.exposeFunction('recordLocalDrawerMount', (mounted: boolean, path: string) => {
    timeline.push({ ms: Date.now() - started, event: 'drawer-mount', mounted, path });
  });
  await page.addInitScript(() => {
    let previous = false;
    new MutationObserver(() => {
      const mounted = document.querySelector('[data-testid="project-detail-drawer"]') !== null;
      if (mounted === previous) return;
      previous = mounted;
      const record: unknown = Reflect.get(window, 'recordLocalDrawerMount');
      if (typeof record === 'function') void record(mounted, location.pathname);
    }).observe(document, { childList: true, subtree: true });
  });
  timelines.set(page, timeline);
  const name = `闭环-${randomUUID()}`;
  await page.goto('/opportunities/new');
  await chooseActor(page, ids.reporter);

  const createPage = page.getByTestId('create-project-page');
  await expect(createPage).toBeVisible();
  await getAntdFormItem(createPage, '商机名称').locator('input').fill(name);
  await getAntdFormItem(createPage, '客户名称').locator('input').fill(name);
  await selectAntdOption(
    page,
    getAntdFormItem(createPage, '所属行业').locator('.ant-select'),
    '装备',
  );
  await getAntdFormItem(createPage, '预计总金额（万元）').locator('input').fill('100');
  await getAntdFormItem(createPage, '客户需求').locator('textarea').fill('验证完整项目生命周期');
  await getAntdFormItem(createPage, '商机负责人')
    .locator('textarea')
    .fill('闭环验收经理；演示省分负责人');
  await createPage.getByRole('checkbox', { name: '5G工业专网', exact: true }).check();
  await getAntdFormItem(createPage, '预计金额（万元）').locator('input').fill('50');
  await getAntdFormItem(createPage, '商机进展').locator('textarea').fill('客户需求已明确');
  await getAntdFormItem(createPage, '下一步动作').locator('textarea').fill('提交客户交流方案');
  await page
    .getByRole('dialog', { name: /^新建商机/ })
    .getByRole('button', { name: '创建商机', exact: true })
    .click();

  await expect(page).toHaveURL(/\/opportunities\/[0-9a-f-]{36}$/);
  const drawer = page.getByTestId('project-detail-drawer');
  await expect(drawer).toBeVisible();
  await expect(
    drawer
      .locator('.ant-descriptions-item-label')
      .filter({ hasText: '协作省份' })
      .locator('xpath=following-sibling::*[1]'),
  ).toContainText(/—|-/);

  const projectId = page.url().split('/').at(-1)!;
  const detail = () =>
    get<{
      currentStageCode: string;
      contractNo: string | null;
      signedAmount: number | null;
      linkedProjects: { refNo: string; contractAmount: number }[];
    }>(request, ids.reporter, `/${projectId}`);

  async function advance(target: string, purpose: string, upload = true) {
    const activeDrawer = page.getByTestId('project-detail-drawer');
    await expect(activeDrawer).toBeVisible();
    await expect(activeDrawer).toContainText(name);
    timeline.push({
      ms: Date.now() - started,
      event: 'drawer-ready',
      target,
      path: new URL(page.url()).pathname,
      actor: await page.evaluate(() => sessionStorage.getItem('ndi.local.actor')),
    });

    if (purpose && upload) {
      await activeDrawer.getByRole('tab', { name: '商机资料', exact: true }).click();
      const purposeLabel = purpose === 'CUSTOMER_SOLUTION' ? '客户侧交流方案' : '中标通知书';
      await selectAntdOption(page, '资料用途', purposeLabel, { scope: activeDrawer });
      await setAntdUploadFiles(activeDrawer, {
        name: `${purpose}.pdf`,
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.7\n隔离验收材料\n%%EOF'),
      });
      await activeDrawer.getByRole('button', { name: '上传资料', exact: true }).click();
      await expect(activeDrawer.getByText('资料上传完成，可用于阶段推进。').first()).toBeVisible();
    }

    const converting = target === 'CONVERTED';
    await page
      .getByRole('dialog', { name: '商机详情', exact: true })
      .getByRole('button', { name: converting ? '转正式项目' : '发起阶段推进', exact: true })
      .click();
    const stageModal = page.locator('.ant-modal-wrap:visible [role="dialog"]').last();
    await expect(stageModal).toBeVisible();

    // Select first available reviewer in 指定审批人
    const approverSelect = getAntdFormItem(stageModal, '指定审批人').locator('.ant-select');
    await approverSelect.click();
    const firstOption = page
      .locator('.ant-select-dropdown:visible .ant-select-item-option')
      .first();
    await expect(firstOption).toBeVisible();
    await firstOption.click();

    if (target === 'BIDDING') {
      await fillAntdDatePicker(
        page,
        stageModal.getByLabel('拟招标月份', { exact: true }),
        '2026-01',
      );
    }
    if (purpose && (upload || converting)) {
      const label = purpose === 'CUSTOMER_SOLUTION' ? '客户侧交流方案' : '中标通知书';
      await selectAntdOption(
        page,
        getAntdFormItem(stageModal, label).locator('.ant-select'),
        `${purpose}.pdf`,
      );
    }
    if (converting) {
      await getAntdFormItem(stageModal, '合同编号 / 业务编号')
        .locator('input')
        .fill(`YW-${randomUUID()}`);
      await getAntdFormItem(stageModal, '签约项目来源组织').locator('input').fill('商机验收来源');
      await getAntdFormItem(stageModal, /^合同签约总金额/)
        .locator('input')
        .fill('80');
    }

    const before = await detail();
    const submitted = page.waitForResponse(
      (response) =>
        response.url().endsWith(converting ? '/convert-to-project' : '/stage-advancements') &&
        response.request().method() === 'POST',
    );
    await stageModal
      .getByRole('button', {
        name: converting ? '提交转正式项目审批' : '提交阶段推进申请',
        exact: true,
      })
      .click();
    const response = await submitted;
    expect(response.ok(), await response.text()).toBeTruthy();
    const application = (await response.json()).data;
    await expect(submittedLink(page)).toHaveAttribute(
      'href',
      `/approvals/${converting ? application.approvalId : application.id}`,
    );
    expect((await detail()).currentStageCode).toBe(before.currentStageCode);
    await approve(page, reviewer);
    expect((await detail()).currentStageCode).toBe(target);
    await page.goto(`/opportunities/${projectId}`);
  }

  await advance('BIDDING', 'CUSTOMER_SOLUTION', false);
  await advance('CONVERTED', 'AWARD_NOTICE');

  async function changeStage(targetLabel: string) {
    await page.getByRole('button', { name: '发起重大变更', exact: true }).click();
    const form = page.getByRole('form', { name: '重大变更申请', exact: true });
    await expect(form).toBeVisible();
    await form.getByRole('checkbox', { name: '变更项目名称', exact: true }).uncheck();
    await form.getByRole('checkbox', { name: '变更项目阶段', exact: true }).check();
    await selectAntdOption(
      page,
      getAntdFormItem(form, /^调整后项目阶段/).locator('.ant-select'),
      targetLabel,
    );
    await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
    const approverSelect = getAntdFormItem(form, '重大变更审批人').locator('.ant-select');
    await approverSelect.click();
    const approverOption = page
      .locator('.ant-select-dropdown:visible')
      .last()
      .locator('.ant-select-item-option')
      .first();
    await expect(approverOption).toBeVisible();
    await approverOption.click();
    await getAntdFormItem(form, '变更原因').locator('textarea').fill('隔离验收阶段边界');
    await page
      .getByRole('dialog', { name: '重大变更申请', exact: true })
      .getByRole('button', { name: '提交重大变更申请', exact: true })
      .click();
    await approve(page, ids.leader);
    await page.goto(`/opportunities/${projectId}`);
  }

  expect((await detail()).linkedProjects).toMatchObject([{ contractAmount: 80 }]);
  await changeStage('招投标');
  expect(await detail()).toMatchObject({
    currentStageCode: 'BIDDING',
    contractNo: null,
    signedAmount: null,
  });
  await advance('CONVERTED', 'AWARD_NOTICE', false);

  const contracted = await detail();
  expect(new Set(contracted.linkedProjects.map((row) => row.refNo)).size).toBe(2);
  await expect(drawer.getByRole('link', { name: /业务编号/ })).toHaveCount(2);
  await changeStage('已终止');
  expect(await detail()).toMatchObject({
    currentStageCode: 'TERMINATED',
    contractNo: contracted.contractNo,
    signedAmount: null,
    linkedProjects: contracted.linkedProjects,
  });

  const termDrawer = page.getByTestId('project-detail-drawer');
  await expect(termDrawer.getByText('项目已终止，历史进展只读。', { exact: true })).toBeVisible();
  await expect(termDrawer.getByRole('button', { name: '追加进展', exact: true })).toHaveCount(0);
  await expect(termDrawer.getByRole('button', { name: '上传资料', exact: true })).toHaveCount(0);
  await expect(termDrawer.getByRole('form', { name: '重大变更申请', exact: true })).toHaveCount(0);

  await termDrawer.getByRole('tab', { name: '审批与意见', exact: true }).click();
  await expect(getAntdTableRows(termDrawer).first()).toBeVisible();
  await expect(termDrawer).toContainText('已通过');
  await assertDesktopLayoutHealth(page, { checkPagination: false, checkFixedRightActions: false });
  await page.screenshot({ path: testInfo.outputPath('lifecycle-terminated.png'), fullPage: true });
});

test('五类导入深链接只有一个浮窗且关闭回对应列表', async ({ page }) => {
  await page.goto('/opportunities');
  await chooseActor(page, ids.admin);
  for (const list of [
    '/opportunities',
    '/projects',
    '/revenue',
    '/scheduling',
    '/capability/gewu',
    '/capability/gewu-devices',
  ]) {
    await page.goto(list + '/import');
    const modal = page.locator('.ant-modal-wrap:visible [role="dialog"]');
    await expect(modal).toHaveCount(1);
    await expect(modal.locator('[aria-busy="true"]')).toHaveCount(0);
    await closeAllOverlays(page);
    await expect(page).toHaveURL(new RegExp(list + '$'));
    await expect(page.locator('.ant-modal-wrap:visible')).toHaveCount(0);
  }
});
