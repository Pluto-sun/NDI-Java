export function drawerSearch(search: string, flag: 'mode=edit') {
  return search + (search ? '&' : '?') + flag;
}

export function listSearch(path: string, search: string) {
  const flag = path === '/scheduling' ? 'mode' : path === '/projects' ? 'edit' : null;
  if (!flag) return search;
  const query = search
    .slice(1)
    .split('&')
    .filter((part) => part.split('=')[0] !== flag)
    .join('&');
  return query ? '?' + query : '';
}
