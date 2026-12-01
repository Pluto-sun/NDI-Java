const epochKey = 'ndi.column-order-login';
export const orderChanged = 'ndi:column-order-login-changed';

/** 显隐和列宽不参与会话轮换，旧账号的临时顺序通过代际键失效。 */
export function resetLoginOrder() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('ndi.list-columns:') && key.split(':').length === 4)
      localStorage.removeItem(key);
  }
  localStorage.setItem(epochKey, crypto.randomUUID());
  window.dispatchEvent(new Event(orderChanged));
}

export function loginOrderKey(key: string) {
  let epoch = localStorage.getItem(epochKey);
  if (!epoch) {
    epoch = crypto.randomUUID();
    localStorage.setItem(epochKey, epoch);
  }
  return key + ':' + epoch;
}
