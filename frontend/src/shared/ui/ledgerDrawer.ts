export function drawerSearch(search: string, flag: 'mode=edit') {
  return search + (search ? '&' : '?') + flag;
}

export function listSearch(path: string, search: string) {
  if (path !== '/scheduling') return search;
  const query = search
    .slice(1)
    .split('&')
    .filter((part) => part.split('=')[0] !== 'mode')
    .join('&');
  return query ? '?' + query : '';
}
