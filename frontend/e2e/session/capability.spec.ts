import { setAntdUploadFiles, accountAction } from '../antd-helpers';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { entries, startEntries, closeEntries } from './fileEntries';

test.describe('agent-promote', () => {
  test('SESSION 开发中智能体从列表和详情转为已上线', async ({ page }) => {
    await page.goto('/capability/agents-development');
    await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/capability/agents-development');
    await expect(page.getByRole('button', { name: /^(?:plus )?新增开发中智能体$/ })).toBeVisible();
    const reference = await page.request.get(
      '/api/v1/capability/agents-development/reference-data',
    );
    expect(reference.ok()).toBeTruthy();
    const provinceId = (await reference.json()).data.provinces[0].id as string;
    for (const fromDetail of [false, true]) {
      const name = '转化验收-' + randomUUID();
      const token = (await (await page.request.get('/api/v1/auth/csrf')).json()).data.token;
      const created = await page.request.post('/api/v1/capability/agents-development', {
        headers: { 'X-XSRF-TOKEN': token },
        data: {
          provinceId,
          fields: {
            接口人: name,
            智能体名称: name,
            状态: '已完成',
            环节: '生产制造',
            省分智能化接口人: '省分接口',
            应用项目名称: name,
            最终客户名称: '客户',
            智能体功能简述: '功能',
            是否为三方生态迁移: '否',
            是否计收: '未计收',
            开发进度: '100',
          },
        },
      });
      expect(created.ok()).toBeTruthy();
      const source = (await created.json()).data;
      await page.goto(
        fromDetail
          ? '/capability/agents-development/' + source.id
          : '/capability/agents-development?reviewer=' + encodeURIComponent(name),
      );
      if (fromDetail) await page.getByRole('button', { name: '转为已上线', exact: true }).click();
      else
        await page
          .getByRole('row')
          .filter({ hasText: name })
          .getByRole('button', { name: '转为已上线', exact: true })
          .click();
      const modal = page.getByRole('dialog', { name: '转为已上线', exact: true });
      await expect(modal.getByLabel('智能体名称', { exact: true })).toHaveValue(name);
      await expect(modal.getByLabel('上线月份', { exact: true })).toHaveValue(
        /^[0-9]{4}-[0-9]{2}$/,
      );
      await expect(
        modal.getByRole('button', { name: '确认转为已上线', exact: true }),
      ).toBeEnabled();
      await expect(modal).not.toContainText(
        /是否计收|是否在计收表中出现|是否在子辉的计收表出现|是否同步到计收表/,
      );
      await expect(modal).toContainText('计收月份');
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith('/' + source.id + '/promote-live') && r.request().method() === 'POST',
      );
      await modal.getByRole('button', { name: '确认转为已上线', exact: true }).click();
      const promoted = await response;
      expect(promoted.status()).toBe(200);
      expect(promoted.request().postDataJSON().entry.fields).toHaveProperty('计收月份');
      expect(promoted.request().postData()).not.toMatch(
        /是否计收|是否在计收表中出现|是否在子辉的计收表出现|是否同步到计收表/,
      );
      await expect(modal).toBeHidden();
      await expect(page.getByRole('link', { name: '查看已上线记录', exact: true })).toBeVisible();
      await page.getByRole('link', { name: '查看已上线记录', exact: true }).click();
      await expect(page).toHaveURL(/\/capability\/agents-live\/[0-9a-f-]+$/);
      await expect(
        page
          .getByTestId('capability-detail')
          .locator('.ant-descriptions-item-content')
          .filter({ hasText: name })
          .first(),
      ).toBeVisible();
      expect(
        (await page.request.get('/api/v1/capability/agents-development/' + source.id)).status(),
      ).toBe(404);
    }
  });
});

test.describe('gewu-archives', () => {
  test.use({ baseURL: entries[0] });
  test.beforeAll(startEntries);
  test.afterAll(closeEntries);

  test('退出并重新登录后待上传文件清空，退出期间无法读取上传区', async ({ page }) => {
    await page.goto('/capability/gewu-devices');
    await page.getByLabel('账号', { exact: true }).fill('local_city');
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page).toHaveURL(/\/capability\/gewu-devices$/);
    await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
    const modal = page.getByRole('dialog', {
      name: '待解密压缩包上传（不解析 Excel 条目）',
      exact: true,
    });
    await setAntdUploadFiles(modal, {
      name: '待退出清空.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
    });
    await expect(modal.getByText('待退出清空.zip', { exact: true })).toBeVisible();
    await modal.getByRole('button', { name: '关闭待解密压缩包上传（不解析 Excel 条目）' }).click();
    await page
      .getByRole('dialog', { name: '放弃未保存的修改？', exact: true })
      .getByRole('button', { name: '放弃修改', exact: true })
      .click();
    await expect(modal).toBeHidden();
    await expect(
      page.getByRole('button', { name: /^(?:upload )?上传压缩包（待上传 1）$/ }),
    ).toBeVisible();
    await accountAction(page, '退出登录');
    await page.getByRole('button', { name: '确认退出', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.request.get('/api/v1/capability/gewu-archives')).status()).toBe(401);
    await page.getByLabel('账号', { exact: true }).fill('local_city');
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page).toHaveURL(/\/capability\/gewu-devices$/);
    await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
    await expect(modal.getByRole('region', { name: '待上传文件（0）', exact: true })).toBeVisible();
    await expect(
      modal.getByRole('region', { name: '待上传文件（0）', exact: true }).locator('li'),
    ).toHaveCount(0);
    await setAntdUploadFiles(modal, {
      name: '会话保留.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
    });
    await modal.getByRole('button', { name: '正式上传', exact: true }).click();
    await expect(modal.getByRole('table').getByText('会话保留.zip', { exact: true })).toBeVisible();
    await modal.getByRole('button', { name: '关闭待解密压缩包上传（不解析 Excel 条目）' }).click();
    await accountAction(page, '退出登录');
    await page.getByRole('button', { name: '确认退出', exact: true }).click();
    await page.getByLabel('账号', { exact: true }).fill('local_city');
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
    const row = modal.getByRole('row').filter({ hasText: '会话保留.zip' });
    await expect(row).toBeVisible();
    const download = page.waitForEvent('download');
    await row.getByRole('button', { name: '下载', exact: true }).click();
    expect((await download).suggestedFilename()).toMatch(/^\d{8}_\d{6}_会话保留.zip$/);
    await row.getByRole('button', { name: '删除', exact: true }).click();
    await page
      .getByRole('dialog', { name: '确认删除压缩包', exact: true })
      .getByRole('button', { name: '确认删除', exact: true })
      .click();
    await expect(row).toHaveCount(0);
  });
});
