import { expandSidebarGroup } from './antd-helpers';
import { assertDesktopLayoutHealth } from './antd-helpers';
import { expect, test } from '@playwright/test';
import { chooseActor, ids } from './support/projects';
test('格物入口复用新窗口并保留独立能力驾驶舱，正常及较窄 PC 操作可用', async ({
  page,
  request,
  context,
}, info) => {
  const access = '/api/v1/auth/gewu-cockpit-access';
  expect(
    (await request.get(access, { headers: { 'X-NDI-Actor-Id': ids.reporter } })).status(),
  ).toBe(204);
  expect([401, 403]).toContain(
    (
      await request.get(access, {
        headers: { 'X-NDI-Actor-Id': '00000000-0000-4000-8000-000000000099' },
      })
    ).status(),
  );
  await page.goto('/workbench/capability');
  await chooseActor(page, ids.reporter);
  await expandSidebarGroup(page, '驾驶舱');
  const link = page.getByRole('link', { name: '格物能力指标驾驶舱', exact: true });
  await expect(link).toHaveAttribute('href', '/external/gewu/');
  const popupEvent = page.waitForEvent('popup');
  await link.click();
  const popup = await popupEvent;
  await expect(popup.getByRole('heading', { name: '格物能力指标驾驶舱暂不可用' })).toBeVisible();
  await popup.getByRole('button', { name: '返回工作台' }).click();
  await expect(popup).toHaveURL('/external/gewu/');
  expect(await popup.evaluate(() => window.name)).toBe('ndi-cockpit-tab');
  const count = context.pages().length;
  await link.click();
  await expect.poll(() => context.pages().length).toBe(count);
  await page.reload();
  await expandSidebarGroup(page, '驾驶舱');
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
  for (const [width, height] of [
    [1440, 1000],
    [1440, 850],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await assertDesktopLayoutHealth(page);
    await expect(link).toBeInViewport();
    await link.click({ trial: true });
    await page.screenshot({ path: info.outputPath('gewu-menu-' + width + '-' + height + '.png') });
  }
  await expect(page.getByRole('link', { name: '能力指标驾驶舱', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '工业三化排产驾驶舱', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '工业三化计收驾驶舱', exact: true })).toBeVisible();
});
