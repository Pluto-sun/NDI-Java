const KEY = 'ndi.sidebar.collapsed';
export function readCollapsed(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    return storage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}
export function writeCollapsed(storage: Pick<Storage, 'setItem'>, collapsed: boolean): void {
  try {
    storage.setItem(KEY, String(collapsed));
  } catch {
    /* Storage may be disabled. */
  }
}
