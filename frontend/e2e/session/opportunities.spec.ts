import { readFile } from 'node:fs/promises';
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { selectAntdOption } from '../antd-helpers';
import { expectRule } from '../support/ledgerLayout';

test.describe('project-export-download', () => {
  for (const hostname of ['127.0.0.1', 'localhost']) {
    test(`项目 CSV 通过当前访问入口下载 (${hostname})`, async ({ page, request, baseURL }) => {
      const entry = new URL(baseURL!);
      entry.hostname = hostname;
      await page.goto(new URL('/opportunities', entry).href);
      await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
      await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
      await page.getByRole('button', { name: '登录', exact: true }).click();

      await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeEnabled();
      await page.getByText('全部阶段', { exact: true }).click();
      await expect(page).toHaveURL((url) => url.searchParams.get('stageMode') === 'all');
      await expect(page.getByRole('radio', { name: '全部阶段', exact: true })).toBeChecked();
      await page.getByRole('textbox', { name: /商机名称/ }).fill('隔离历史项目');
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await expect(page.getByRole('row').filter({ hasText: '隔离历史项目' }).first()).toBeVisible();
      const listUrl = page.url();
      await page.getByRole('button', { name: '导出', exact: true }).click();
      const exportModal = page.getByRole('dialog', { name: /配置商机导出/ });
      await expect(page.getByTestId('projects-export-modal')).toBeVisible();
      await expect(exportModal).toBeVisible();
      await page.getByRole('radio', { name: 'CSV (.csv)', exact: true }).check();
      await exportModal.getByRole('button', { name: '生成导出文件', exact: true }).click();
      await expect(page.getByText(/^导出任务：COMPLETED/)).toBeVisible({ timeout: 20_000 });

      const [downloadResponse, download] = await Promise.all([
        page.waitForResponse((response) => /\/exports\/[^/]+\/download$/.test(response.url())),
        page.waitForEvent('download'),
        page.getByRole('button', { name: '下载 CSV', exact: true }).click(),
      ]);
      expect(new URL(downloadResponse.url()).origin).toBe(entry.origin);
      expect(downloadResponse.status()).toBe(200);
      expect(downloadResponse.headers()['content-type']).toContain('text/csv');
      expect(downloadResponse.headers()['location']).toBeUndefined();
      expect(download.suggestedFilename()).toMatch(/^projects-[0-9a-f-]{36}\.csv$/);
      expect(await download.failure()).toBeNull();
      expect(await readFile((await download.path())!, 'utf8')).toContain('隔离历史项目');
      await expect(page).toHaveURL(listUrl);
      expect(page.context().pages()).toHaveLength(1);

      const anonymous = await request.get(downloadResponse.url(), { maxRedirects: 0 });
      expect(anonymous.status()).toBe(401);
    });
  }
});

test.describe('reviewer-provinces', () => {
  const root = '/api/v1';
  const a = {
    province: '11111111-1111-4111-8111-111111111111',
    city: '22222222-2222-4222-8222-222222222222',
    leader: '33333333-3333-4333-8333-333333333333',
  };
  const b = {
    province: '88888888-8888-4888-8888-888888888888',
    city: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  };
  const c = {
    province: '99999999-9999-4999-8999-999999999999',
    city: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  };
  const password = 'scope-e2e-password';

  async function mutate<T>(
    request: APIRequestContext,
    method: 'POST' | 'PUT',
    path: string,
    data: unknown,
  ): Promise<T> {
    const csrf = await request.get(`${root}/auth/csrf`);
    const token = (await csrf.json()).data.token;
    const response = await request.fetch(`${root}${path}`, {
      method,
      headers: { 'X-XSRF-TOKEN': token },
      data,
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data as T;
  }
  async function login(context: BrowserContext, loginName: string, value = password) {
    await mutate(context.request, 'POST', '/auth/sessions', { loginName, password: value });
  }
  async function createAccount(
    request: APIRequestContext,
    role: string,
    name: string,
    provinceId: string | null,
    cityId: string | null,
  ) {
    return mutate<{ id: string; loginName: string; version: number }>(
      request,
      'POST',
      '/admin/users',
      {
        account: {
          loginName: `137${randomInt(10000000, 99999999)}`,
          displayName: name,
          email: '',
          roleCodes: [role],
          provinceId,
          cityId,
        },
        password,
      },
    );
  }

  test('批量配置两个接口人后只读取负责省份，移除范围撤销会话和既有导出', async ({
    page,
    browser,
  }, testInfo) => {
    const nonce = randomUUID().slice(0, 8);
    const administrator = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
    const reviewer = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
    const creator = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
    try {
      await login(administrator, 'e2e_admin', 'e2e-session-password');
      const reviewerResponse = await administrator.request.get(
        `${root}/admin/users?search=local_reviewer`,
      );
      const existing = (await reviewerResponse.json()).data.items[0] as {
        id: string;
        version: number;
      };
      await mutate(administrator.request, 'PUT', `/admin/users/${existing.id}/reviewer-provinces`, {
        version: existing.version,
        provinceIds: [a.province],
      });
      const owners = (
        await (await administrator.request.get(`${root}/admin/reviewer-province-owners`)).json()
      ).data as { provinceId: string; reviewerId: string; version: number }[];
      const previous = owners.find((owner) => owner.provinceId === b.province);
      if (previous)
        await mutate(
          administrator.request,
          'PUT',
          `/admin/users/${previous.reviewerId}/reviewer-provinces`,
          { version: previous.version, provinceIds: [] },
        );
      const other = await createAccount(
        administrator.request,
        'INTERFACE_REVIEWER',
        `范围验收接口人-${nonce}`,
        null,
        null,
      );
      const leaderB = await createAccount(
        administrator.request,
        'PROVINCE_REPORTER',
        `乙省负责人-${nonce}`,
        b.province,
        null,
      );
      const leaderC = await createAccount(
        administrator.request,
        'PROVINCE_REPORTER',
        `丙省负责人-${nonce}`,
        c.province,
        null,
      );
      const reporterA = await createAccount(
        administrator.request,
        'CITY_REPORTER',
        `甲市负责人-${nonce}`,
        a.province,
        a.city,
      );
      const reporterB = await createAccount(
        administrator.request,
        'CITY_REPORTER',
        `乙市负责人-${nonce}`,
        b.province,
        b.city,
      );
      const reporterC = await createAccount(
        administrator.request,
        'CITY_REPORTER',
        `丙市负责人-${nonce}`,
        c.province,
        c.city,
      );
      const projectIds: string[] = [];
      const names: string[] = [];
      for (const [index, region] of [a, b, c].entries()) {
        const reporter = [reporterA, reporterB, reporterC][index];
        await login(creator, reporter.loginName);
        const name = `范围浏览器验收-${nonce}-${index}`;
        names.push(name);
        const created = await mutate<{ id: string }>(creator.request, 'POST', '/opportunities', {
          provinceId: region.province,
          cityId: region.city,
          projectName: name,
          customerName: '范围验收客户',
          industryCode: 'P07',
          customerNeed: '多省权限验收',
          totalAmount: '100',
          provinceLeaderUserId: [a.leader, leaderB.id, leaderC.id][index],
          cityAccountManagerName: '验收经理',
          categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
          initialProgress: '初次交流',
          nextAction: '继续跟进',
          confirmNew: true,
          duplicateReason: '隔离权限验收项目',
        });
        projectIds.push(created.id);
      }

      await page.goto('/admin/reviewer-provinces');
      await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
      await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: '接口人范围', exact: true, level: 1 }),
      ).toBeVisible();
      await expectRule(page, '接口人范围交接规则', '审批期限保持不变');
      const first = page.getByRole('row').filter({ hasText: '演示省分接口人' });
      const second = page.getByRole('row').filter({ hasText: `范围验收接口人-${nonce}` });
      await first.getByRole('button', { name: '配置', exact: true }).click();
      await page.getByRole('checkbox', { name: /^浙江省/ }).check();
      await page.getByRole('button', { name: '保存配置', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await second.getByRole('button', { name: '配置', exact: true }).click();
      await expect(page.getByRole('checkbox', { name: /^浙江省/ })).toBeDisabled();
      await page
        .getByRole('dialog', { name: '配置接口人范围' })
        .getByRole('button', { name: '关闭', exact: true })
        .click();
      await login(reviewer, 'local_reviewer', 'e2e-session-password');
      const readerPage = await reviewer.newPage();
      await readerPage.goto('/opportunities');
      const projectRow = (index: number) =>
        readerPage.getByRole('row').filter({ hasText: names[index] });
      const detail = (index: number) =>
        projectRow(index).getByRole('button', { name: '详情', exact: true });
      await expect(detail(0)).toBeVisible();
      await expect(detail(1)).toBeVisible();
      await expect(projectRow(2)).toHaveCount(0);
      expect((await reviewer.request.get(`${root}/opportunities/${projectIds[2]}`)).status()).toBe(
        403,
      );
      const exportTask = await mutate<{ id: string }>(
        reviewer.request,
        'POST',
        '/opportunities/exports',
        {},
      );
      await expect
        .poll(
          async () =>
            (await (await reviewer.request.get(`${root}/projects/exports/${exportTask.id}`)).json())
              .data.status,
          { timeout: 15000 },
        )
        .toBe('COMPLETED');
      await first.getByRole('button', { name: '交接', exact: true }).click();
      await page.getByRole('checkbox', { name: /^浙江省/ }).check();
      await selectAntdOption(page, '接任接口人', `范围验收接口人-${nonce}（${other.loginName}）`);
      await page.getByRole('button', { name: '确认交接', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect((await reviewer.request.get(`${root}/auth/me`)).status()).toBe(401);
      await login(reviewer, 'local_reviewer', 'e2e-session-password');
      await readerPage.reload();
      await expect(detail(0)).toBeVisible();
      await expect(projectRow(1)).toHaveCount(0);
      expect((await reviewer.request.get(`${root}/opportunities/${projectIds[1]}`)).status()).toBe(
        403,
      );
      expect(
        (await reviewer.request.get(`${root}/projects/exports/${exportTask.id}/download`)).status(),
      ).toBe(403);
      await login(creator, other.loginName);
      const rows = (await (await creator.request.get(`${root}/opportunities`)).json()).data
        .items as {
        id: string;
      }[];
      expect(rows.some((row) => row.id === projectIds[1])).toBeTruthy();
      expect(rows.some((row) => row.id === projectIds[0])).toBeFalsy();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBeTruthy();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath('reviewer-provinces.png'),
        fullPage: true,
      });
    } finally {
      await administrator.close();
      await reviewer.close();
      await creator.close();
    }
  });
});
