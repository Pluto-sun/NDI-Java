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
