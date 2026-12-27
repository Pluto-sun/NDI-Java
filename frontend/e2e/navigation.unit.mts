import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstAccessibleRoute } from '../src/shared/auth/permissions.ts';
test('驾驶舱复用窗口、焦点和回退', async () => {
  const permissions = new Set(['cockpit.projects:view', 'production:view', 'projects:view']);
  assert.equal(firstAccessibleRoute(permissions), '/projects');
  permissions.delete('projects:view');
  assert.equal(firstAccessibleRoute(permissions), '/scheduling');

  const { openCockpit, returnToWorkbench } = await import('../src/shared/cockpit/navigation.ts');
  const calls = [];
  const opener = { closed: false, focus: () => calls.push('workbench') };
  globalThis.window = {
    opener,
    open: (...args) => {
      calls.push(args);
      return { focus: () => calls.push('cockpit') };
    },
  };
  openCockpit('/workbench');
  openCockpit('/external/gewu/');
  const navigate = (path) => calls.push(path);
  returnToWorkbench(navigate);
  opener.closed = true;
  returnToWorkbench(navigate);
  window.opener = null;
  returnToWorkbench(navigate);
  assert.deepEqual(calls, [
    ['/workbench', 'ndi-cockpit-tab'],
    'cockpit',
    ['/external/gewu/', 'ndi-cockpit-tab'],
    'cockpit',
    'workbench',
    '/projects',
    '/projects',
  ]);
  window.open = () => null;
  assert.equal(openCockpit('/workbench'), false);
});
