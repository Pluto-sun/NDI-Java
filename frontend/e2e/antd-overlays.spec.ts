import { test, expect } from '@playwright/test';
import { closeAllOverlays } from './antd-helpers';

test('关闭助手等待子弹窗退出后仅关闭一次父抽屉', async ({ page }) => {
  await page.setContent(`
    <div class="ant-drawer-open"><div role="dialog">
      <button class="ant-drawer-close" onclick="this.closest('.ant-drawer-open').remove()">关闭父层</button>
    </div></div>
    <div class="ant-modal-wrap"><div role="dialog">
      <button class="ant-modal-close" onclick="this.closest('.ant-modal-wrap').remove()">关闭子层</button>
    </div></div>`);
  await closeAllOverlays(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('关闭助手容忍已退出子层的按钮脱离，仍关闭父层', async ({ page }) => {
  await page.setContent(`
    <div class="ant-drawer-open"><div role="dialog">
      <button class="ant-drawer-close" onclick="this.closest('.ant-drawer-open').remove()">关闭父层</button>
    </div></div>
    <div class="ant-modal-wrap"><div role="dialog">
      <button class="ant-modal-close">关闭子层</button>
    </div></div>`);
  await page.addLocatorHandler(
    page.locator('.ant-modal-close'),
    async () => {
      await page.locator('.ant-modal-wrap').evaluate((el) => el.remove());
    },
    { times: 1 },
  );
  await closeAllOverlays(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
