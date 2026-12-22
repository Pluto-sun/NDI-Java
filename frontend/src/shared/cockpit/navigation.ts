export const cockpitTab = 'ndi-cockpit-tab';

export function openCockpit(url: string) {
  const win = window.open(url, cockpitTab);
  win?.focus();
  return Boolean(win);
}

export function returnToWorkbench(navigate: (path: string) => void) {
  if (window.opener && !window.opener.closed) {
    window.opener.focus();
    return;
  }
  navigate('/projects');
}
