import { requestUuid } from '../util/crypto';

const epochKey = 'ndi.column-order-login';
export const orderChanged = 'ndi:column-order-login-changed';

/** 使用兼容普通 HTTP 的 UUID；显隐和列宽不参与登录代际轮换。 */
export function resetLoginOrder() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('ndi.list-columns:') && key.split(':').length === 4)
      localStorage.removeItem(key);
  }
  localStorage.setItem(epochKey, requestUuid());
  window.dispatchEvent(new Event(orderChanged));
}

export function loginOrderKey(key: string) {
  let epoch = localStorage.getItem(epochKey);
  if (!epoch) {
    epoch = requestUuid();
    localStorage.setItem(epochKey, epoch);
  }
  return key + ':' + epoch;
}
