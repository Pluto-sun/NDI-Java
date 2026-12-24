import { expect, test } from '@playwright/test';
import {
  assertDesktopLayoutHealth,
  attachAntdConsoleGuard,
  waitForAntdDrawer,
} from './antd-helpers';
import { chooseActor, ids } from './support/projects';

const domains = [
  'gewu',
  'gewu-devices',
  'wangwu',
  'agents-live',
  'agents-development',
  'agent-reviews',
];
const imports = [
  '/projects',
  '/revenue',
  '/scheduling',
  ...domains.map((domain) => '/capability/' + domain),
  '/admin/historical-snapshots',
];

for (const [width, height] of [
  [1440, 1000],
  [1440, 850],
  [1280, 720],
]) {
  test(`包 2 列表、弹层及十路导入 ${width}x${height}`, async ({ page }) => {
    test.setTimeout(180000);
    const guard = attachAntdConsoleGuard(page);
    await page.setViewportSize({ width, height });
    await page.goto('/admin/accounts');
    await chooseActor(page, ids.admin);
    await expect(page.locator('.ant-table').first()).toBeVisible();
    await assertDesktopLayoutHealth(page);
    const roleFilter = page
      .locator('label')
      .filter({ has: page.getByRole('combobox', { name: '管理角色', exact: true }) });
    await expect(roleFilter).toBeVisible();
    expect(
      await roleFilter.evaluate((label) => {
        const text = Array.from(label.childNodes).find(
          (node) => node.textContent?.trim() === '角色',
        );
        if (!text) return 0;
        const range = document.createRange();
        range.selectNodeContents(text);
        return range.getClientRects().length;
      }),
    ).toBe(1);
    await page.getByRole('button', { name: /^(?:plus )?新建账号$/ }).click();
    const drawer = await waitForAntdDrawer(page, '创建账号');
    await drawer.getByRole('button', { name: '创建账号', exact: true }).click({ trial: true });
    await drawer.getByRole('button', { name: '取消', exact: true }).click();
    await expect(drawer).toBeHidden();

    await page.goto('/admin/permissions');
    const code = page.getByRole('option').getByText('PROVINCE_INTELLIGENT_LEADER', { exact: true });
    await expect(code).toBeVisible();
    expect(
      await code.evaluate((el) => {
        const card = el.closest('[role=option]')!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects()).every(
          (rect) =>
            rect.left >= card.left && rect.right <= card.right && rect.bottom <= card.bottom,
        );
      }),
    ).toBe(true);
    await page.getByRole('option').filter({ hasText: 'CITY_REPORTER' }).click();
    await page.getByRole('button', { name: '恢复默认', exact: true }).click();
    const modal = page.getByRole('dialog', { name: '确认恢复默认权限' });
    await modal.getByRole('button', { name: '确认恢复默认', exact: true }).click({ trial: true });
    await modal.getByRole('button', { name: '取消', exact: true }).click();
    await expect(modal).toBeHidden();
    await assertDesktopLayoutHealth(page);
    const search = page.getByLabel('筛选角色');
    await search.fill('no-such-role-999');
    await expect(page.locator('.ant-empty').filter({ hasText: '未找到匹配的角色' })).toBeVisible();
    await page.getByRole('button', { name: '清空筛选条件' }).click();
    await expect(search).toHaveValue('');

    for (const [route, ready] of [
      ['backups', page.getByRole('button', { name: /^(?:plus )?创建备份$/ })],
      ['inactivity', page.getByRole('form', { name: '查询督办项目' })],
      ['reminder-recipients', page.getByRole('heading', { name: /集团督办人/ })],
      ['reviewer-provinces', page.getByLabel('账号或姓名', { exact: true })],
      ['list-columns', page.getByTestId('list-columns-config-table')],
      ['historical-snapshots', page.getByRole('heading', { name: '旧规则修订排查' })],
    ] as const) {
      await page.goto('/admin/' + route);
      await expect(ready).toBeVisible();
      await assertDesktopLayoutHealth(page);
    }

    for (const domain of domains) {
      await page.goto('/capability/' + domain);
      const list = page.getByTestId('capability-list');
      await expect(list.locator('.ant-table').first()).toBeVisible();
      await expect(list.locator('.ant-card .ant-card')).toHaveCount(0);
      await expect(
        list
          .getByRole('group', { name: '列表视图工具' })
          .getByRole('button', { name: '保存视图', exact: true }),
      ).toBeVisible();
      await expect(
        list
          .getByRole('group', { name: '列表视图工具' })
          .getByRole('button', { name: '刷新列表', exact: true }),
      ).toBeVisible();
      if (domain === 'agent-reviews') {
        await expect(
          list
            .getByRole('group', { name: '评审记录视图' })
            .getByRole('tab', { name: '正式评审结果' }),
        ).toBeVisible();
      }
      await assertDesktopLayoutHealth(page);
    }
    for (const [path, title] of [
      ['/approvals', '审批待办'],
      ['/notifications', '消息通知'],
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await assertDesktopLayoutHealth(page);
    }
    for (const path of imports) {
      await page.goto(path + '/import');
      const wizard = page.getByTestId('import-wizard');
      await expect(wizard).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await expect(wizard.locator('.ant-steps-item-title')).toHaveText(
        path === '/projects'
          ? ['上传文件', '校验修正', '导入结果']
          : ['上传文件', '字段映射', '预检与导入'],
      );
      await expect(wizard.getByTestId('import-upload-prompt')).toBeVisible();
      await assertDesktopLayoutHealth(page);
      await page.getByRole('button', { name: /^关闭Excel / }).click();
      await expect(wizard).toBeHidden();
    }
    guard.assertClean();
  });
}

test('包 2 过渡期间四个驾驶舱可用', async ({ page }) => {
  const guard = attachAntdConsoleGuard(page);
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('group', { name: '省分商机分布地图' })).toBeVisible();
  for (const domain of ['revenue', 'scheduling', 'wangwu']) {
    await page.goto('/workbench/' + domain);
    await expect(page.getByTestId(domain + '-board')).toBeVisible();
  }
  guard.assertClean();
});

test('1280×720 新建项目校验后底栏完整可操作', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  await page.getByTestId('opportunities-create-link').click();
  const dialog = page.getByRole('dialog', { name: /^新建商机/ });
  const submit = dialog.getByRole('button', { name: '创建商机', exact: true });
  await dialog.getByPlaceholder('请输入商机名称（至少 2 个字符）').fill('短');
  await submit.click();
  await expect(
    dialog.getByRole('alert').filter({ hasText: '项目名称至少需要 2 个字符。' }),
  ).toBeVisible();
  for (const action of [
    dialog.getByRole('button', { name: '取消', exact: true }),
    dialog.getByRole('button', { name: /^(保存|更新)草稿$/ }),
    submit,
  ]) {
    await expect(action).toBeInViewport({ ratio: 1 });
    await action.click({ trial: true });
  }
});
