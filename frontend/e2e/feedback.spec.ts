import { transferImage } from './support/imageInput';
import { test, expect } from '@playwright/test';
import { selectAntdOption } from './antd-helpers';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';

const root = 'http://127.0.0.1:18080/api/v1';
const owner = { 'X-NDI-Actor-Id': ids.reporter };
const admin = { 'X-NDI-Actor-Id': ids.admin };

test('意见收集箱上传、隔离、行内处理、回复复查及删除后拒绝下载', async ({
  page,
  context,
  request,
}) => {
  const content = '意见验收-' + randomUUID();
  const reply = '已核实并修复-' + randomUUID();
  await page.goto('/admin/feedback');
  await chooseActor(page, ids.reporter);
  await expect(page).not.toHaveURL(/\/admin\/feedback/);
  await expect(page.getByTestId('feedback-admin-link')).toHaveCount(0);
  expect((await request.get(root + '/admin/feedback', { headers: owner })).status()).toBe(403);
  await page.goto('/account?source=' + 'a'.repeat(300));
  await expect(page.getByTestId('feedback-box-open')).toHaveText('意见箱');
  await page.getByTestId('feedback-box-open').click();
  await expect(page.getByTestId('feedback-manage-open')).toHaveCount(0);
  await page.getByTestId('feedback-content-input').fill(content);
  await page.mouse.click(8, 100);
  await expect(page.getByTestId('feedback-content-input')).toHaveValue(content);
  await expect(page.getByRole('button', { name: '放弃修改' })).toHaveCount(0);
  const input = page.getByTestId('feedback-images-upload').locator('input[type=file]');
  const png = {
    name: 'feedback.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  };
  await input.setInputFiles(png);
  await page.getByTestId('feedback-image-remove').click();
  await expect(page.getByTestId('feedback-image-remove')).toHaveCount(0);
  await input.setInputFiles(png);
  await expect(page.getByTestId('feedback-image-remove')).toBeVisible();
  const zone = page.getByTestId('feedback-images-upload');
  const contentInput = page.getByTestId('feedback-content-input');
  await contentInput.focus();
  expect(
    await contentInput.evaluate((el) =>
      el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true })),
    ),
  ).toBe(true);
  await transferImage(zone, 'drop', 'mixed.png', true);
  await expect(page.getByText(/仅支持 PNG、JPG/)).toBeVisible();
  await expect(page.getByTestId('feedback-image-remove')).toHaveCount(1);
  await transferImage(zone, 'paste', 'paste.png');
  await expect(page.getByTestId('feedback-image-remove')).toHaveCount(2);
  await transferImage(zone, 'drop', 'drop.png');
  await expect(page.getByTestId('feedback-image-remove')).toHaveCount(3);
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/feedback') && r.request().method() === 'POST',
  );
  await page.getByTestId('feedback-submit-btn').click();
  const { data } = await (await created).json();
  const path = '/feedback/' + data.id;

  const mine = page.getByTestId('feedback-mine-item').filter({ hasText: content });
  try {
    expect(data.images).toHaveLength(3);
    const download = path + '/images/' + data.images[0].id + '/download';
    await expect(mine).toContainText('待处理');
    await expect(mine.getByRole('img', { name: png.name })).toBeVisible();
    for (const name of ['paste.png', 'drop.png'])
      await expect(mine.getByRole('img', { name, exact: true })).toBeVisible();
    for (const url of [path, download]) {
      expect((await request.get(root + url, { headers: owner })).ok()).toBeTruthy();
      expect([403, 404]).toContain((await request.get(root + url, { headers: admin })).status());
    }
    const manager = await context.newPage();
    await manager.goto('/admin/feedback');
    await chooseActor(manager, ids.admin);
    await manager.getByTestId('feedback-field-keyword').fill(content);
    await manager.getByTestId('feedback-query-btn').click();
    const row = manager.getByRole('row').filter({ hasText: content });
    const select = row.getByTestId('feedback-inline-status');
    await expect(row).toContainText('请选择');

    const saved = manager.waitForResponse(
      (r) => r.url().endsWith('/admin' + path) && r.request().method() === 'PATCH',
    );
    await selectAntdOption(manager, select, '评估中');
    const response = await saved;
    expect(response.ok()).toBeTruthy();
    expect(response.request().postDataJSON()).not.toHaveProperty('adminReply');
    const updated = (await response.json()).data;
    expect(updated.pagePath).toHaveLength(255);
    await expect(row).toContainText('评估中');
    await row.getByTestId('feedback-detail-open').click();
    await manager.getByTestId('feedback-reply-input').fill(reply);
    // 第二个管理员会话在抽屉打开后更新，首次保存必须冲突并保留编辑内容。
    const concurrent = await request.patch(root + '/admin' + path, {
      headers: admin,
      data: { status: 'ADOPTED', versionNo: updated.versionNo },
    });
    expect(concurrent.ok()).toBeTruthy();
    const conflict = manager.waitForResponse(
      (r) => r.url().endsWith('/admin' + path) && r.request().method() === 'PATCH',
    );
    await manager.getByTestId('feedback-reply-save').click();
    expect((await conflict).status()).toBe(409);
    await expect(manager.getByText(/已保留您的修改/)).toBeVisible();
    await expect(manager.getByTestId('feedback-reply-input')).toHaveValue(reply);
    await manager.getByTestId('feedback-reply-save').click();
    await expect(manager.getByTestId('feedback-reply-input')).toHaveCount(0);
    await mine.getByTestId('feedback-item-refresh').click();
    await expect(mine).toContainText(reply);
    await expect(mine).toContainText('已采纳');
    await row.getByTestId('feedback-delete-open').click();
    await manager.getByTestId('feedback-delete-confirm').click();
    await expect(manager.getByTestId('feedback-delete-confirm')).toHaveCount(0);
    await expect(row).toHaveCount(0);
    await page.getByTestId('feedback-mine-refresh').click();
    await expect(mine).toHaveCount(0);
    for (const [prefix, headers] of [
      ['', owner],
      ['/admin', admin],
    ] as const) {
      expect([403, 404]).toContain(
        (await request.get(root + prefix + download, { headers })).status(),
      );
    }
  } finally {
    const url = root + '/admin' + path;
    const result = await request.get(url, { headers: admin });
    if (result.ok()) {
      const latest = (await result.json()).data;
      if (latest.content === content)
        expect(
          (
            await request.delete(url + '?versionNo=' + latest.versionNo, { headers: admin })
          ).status(),
        ).toBe(204);
    }
  }
});

test('意见摘要双视口省略、聚焦全文、拖宽持久化与恢复默认', async ({ page, request }) => {
  const token = randomUUID();
  const contents = [token + '长中文'.repeat(120), token + 'Z'.repeat(480)];
  const idsToDelete: string[] = [];
  try {
    for (const content of contents) {
      const response = await request.post(root + '/feedback', {
        headers: owner,
        data: { content, category: 'SUGGESTION', pagePath: '/projects' },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      idsToDelete.push((await response.json()).data.id);
    }
    await page.goto('/admin/feedback');
    await chooseActor(page, ids.admin);
    const filter = async () => {
      await page.getByTestId('feedback-field-keyword').fill(token);
      await page.getByTestId('feedback-query-btn').click();
      await expect(page.getByTestId('feedback-summary-text')).toHaveCount(2);
    };
    await filter();
    for (const [width, height] of [
      [1920, 1080],
      [1440, 850],
    ]) {
      await page.setViewportSize({ width, height });
      for (const content of contents) {
        const summary = page.getByTestId('feedback-summary-text').filter({ hasText: content });
        await expect(summary).toHaveAttribute('tabindex', '0');
        await expect(summary).toHaveCSS('text-overflow', 'ellipsis');
        await expect(summary).toHaveCSS('white-space', 'nowrap');
        expect(await summary.evaluate((el) => el.scrollWidth > el.clientWidth)).toBeTruthy();
        if (width === 1440) await summary.focus();
        else await summary.hover();
        await expect(page.getByRole('tooltip').filter({ hasText: content })).toBeVisible();
        await page.mouse.move(0, 0);
        await summary.blur();
        const detail = page
          .getByRole('row')
          .filter({ hasText: content })
          .getByTestId('feedback-detail-open');
        await expect(detail).toBeInViewport();
        await detail.click();
        await expect(page.getByTestId('feedback-detail-drawer')).toContainText(content);
        await page.getByTestId('feedback-detail-cancel-btn').click();
        await expect(page.getByTestId('feedback-detail-drawer')).toBeHidden();
      }
      const summary = page.getByTestId('feedback-summary-text').first();
      const summaryWidth = () => summary.evaluate((el) => el.clientWidth);
      const initial = await summaryWidth();
      const grip = page.locator('[data-testid="table-column-resize"][data-field="content"]');
      const box = await grip.boundingBox();
      if (!box) throw new Error('缺少意见摘要调宽手柄');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + 100, box.y + box.height / 2, { steps: 5 });
      await page.mouse.up();
      await expect.poll(summaryWidth).toBeGreaterThan(initial);
      const resized = await summaryWidth();
      await page.reload();
      await filter();
      await expect.poll(summaryWidth).toBe(resized);
      await page.getByTestId('table-width-reset').click();
      await expect.poll(summaryWidth).toBe(initial);
    }
  } finally {
    for (const id of idsToDelete) {
      const url = root + '/admin/feedback/' + id;
      const current = await request.get(url, { headers: admin });
      expect(current.ok()).toBeTruthy();
      expect(
        (
          await request.delete(url + '?versionNo=' + (await current.json()).data.versionNo, {
            headers: admin,
          })
        ).ok(),
      ).toBeTruthy();
    }
  }
});
