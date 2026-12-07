import { expect, test } from '@playwright/test';
import { chooseActor, ids } from './support/projects';
test('格物入口复用新窗口并保留原能力视图，正常及较窄 PC 操作可用', async ({
  page,
  context,
}, info) => {
  await page.goto('/workbench/capability');
  await chooseActor(page, ids.reporter);
  const link = page.getByRole('link', { name: '格物能力指标驾驶舱', exact: true });
  await expect(link).toHaveAttribute('href', '/external/gewu/');
  const popupEvent = page.waitForEvent('popup');
  await link.click();
  const popup = await popupEvent;
  await expect(popup.getByRole('heading', { name: '格物能力指标驾驶舱暂不可用' })).toBeVisible();
  const count = context.pages().length;
  await link.click();
  await expect.poll(() => context.pages().length).toBe(count);
  await page.reload();
  await link.click();
  await expect.poll(() => context.pages().length).toBe(count);
  await popup.close();
  await page.evaluate(() => {
    window.open = () => null;
  });
  await link.click();
  await expect(page.getByText('浏览器阻止了新标签页。')).toBeVisible();
  await expect(page.getByRole('link', { name: '打开格物能力指标驾驶舱' })).toHaveAttribute(
    'href',
    '/external/gewu/',
  );
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(link).toBeInViewport();
    await link.click({ trial: true });
    await page.screenshot({ path: info.outputPath('gewu-menu-' + width + '.png') });
  }
  await expect(page.getByRole('link', { name: '能力指标驾驶舱', exact: true })).toHaveAttribute(
    'href',
    '/workbench/capability',
  );
  await expect(page.getByRole('link', { name: '排产驾驶舱', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '计收驾驶舱', exact: true })).toBeVisible();
});
