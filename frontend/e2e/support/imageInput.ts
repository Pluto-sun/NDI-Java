import { expect, type Locator } from '@playwright/test';

// Firefox 不支持通过权限 API 写入图片剪贴板。注入同一 paste 事件，不访问宿主剪贴板。
export async function transferImage(
  zone: Locator,
  action: 'paste' | 'drop',
  name: string,
  mixed = false,
) {
  await expect(zone).toHaveAttribute('aria-disabled', 'false');
  if (action === 'paste') await zone.focus();
  const prevented = await zone.evaluate(
    (element, { action, name, mixed }) => {
      const data = new DataTransfer();
      const bytes = Uint8Array.from(
        atob(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        ),
        (c) => c.charCodeAt(0),
      );
      data.items.add(new File([bytes], name, { type: 'image/png' }));
      if (mixed) data.items.add(new File(['text'], 'invalid.txt', { type: 'text/plain' }));
      const event = new Event(action, { bubbles: true, cancelable: true });
      Object.defineProperty(event, action === 'paste' ? 'clipboardData' : 'dataTransfer', {
        value: data,
      });
      return !element.dispatchEvent(event);
    },
    { action, name, mixed },
  );
  expect(prevented).toBe(true);
}

// 在隔离 Chromium 核心旅程使用操作系统对应的粘贴快捷键。Firefox 复用上方文件事件路径。
export async function pasteWithShortcut(zone: Locator) {
  const page = zone.page();
  await page
    .context()
    .grantPermissions(['clipboard-write'], { origin: new URL(page.url()).origin });
  await zone.focus();
  await zone.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error('无法生成截图'))),
        'image/png',
      ),
    );
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  });
  await zone.press('ControlOrMeta+v');
}
