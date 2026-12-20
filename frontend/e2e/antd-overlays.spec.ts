import { test, expect } from '@playwright/test';
import { closeAllOverlays, selectAntdOption } from './antd-helpers';

test('关闭助手等待子弹窗退出后仅关闭一次父抽屉', async ({ page }) => {
  await page.setContent(`
    <script>window.closedLayers = [];</script>
    <div class="ant-drawer-open"><div role="dialog">
      <button class="ant-drawer-close" onclick="window.closedLayers.push('父层');this.closest('.ant-drawer-open').remove()">关闭父层</button>
    </div></div>
    <div class="ant-modal-wrap"><div role="dialog">
      <button class="ant-modal-close" onclick="window.closedLayers.push('子层');this.closest('.ant-modal-wrap').remove()">关闭子层</button>
    </div></div>`);
  await closeAllOverlays(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, 'closedLayers'))).toEqual(['子层', '父层']);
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

for (const searchable of [true, false]) {
  test(`Select 助手仅操作关联浮层并验证选择（搜索=${searchable}）`, async ({ page }) => {
    await page.setContent(`
      <div class="ant-select"><span class="ant-select-content"><input role="combobox" aria-label="目标" aria-expanded="false"
        aria-controls="current_list" ${searchable ? '' : 'readonly'}
        onclick="this.setAttribute('aria-expanded','true');document.querySelector('#current').hidden=false"
        oninput="document.querySelector('#target').hidden=false"
        onkeydown="if(event.key==='ArrowDown')document.querySelector('#target').hidden=false" /></span></div>
      <div class="ant-select-dropdown"><div id="stale_list"></div>
        <div class="ant-select-item-option-content">目标账号</div></div>
      <div id="current" class="ant-select-dropdown" hidden><div id="current_list">请选择账号</div>
        <div id="target" class="ant-select-item-option ant-select-item-option-content" hidden
          onclick="document.querySelector('.ant-select-content').prepend(document.createTextNode('目标账号'));document.querySelector('input').setAttribute('aria-expanded','false');document.querySelector('#current').hidden=true">目标账号</div>
      </div>`);
    await selectAntdOption(page, '目标', '目标账号');
    await expect(page.locator('#current')).toBeHidden();
    await expect(page.locator('.ant-select-dropdown').first()).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveValue(searchable ? '目标账号' : '');
    await expect(page.locator('.ant-select-content')).toHaveText('目标账号');
  });
}
