export function drawerSearch(search: string, flag: 'mode=edit' | 'device=new') {
  return search + (search ? '&' : '?') + flag;
}

export function listSearch(path: string, search: string) {
  const flags =
    path === '/scheduling'
      ? ['mode']
      : path === '/capability/gewu'
        ? ['device', 'deviceMonth', 'devicePage']
        : null;
  if (!flags) return search;
  const query = search
    .slice(1)
    .split('&')
    .filter((part) => !flags.includes(part.split('=')[0]))
    .join('&');
  return query ? '?' + query : '';
}
