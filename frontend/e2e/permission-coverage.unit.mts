import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ALL_BUSINESS_VIEW_ROUTES,
  ALL_CONFIGURABLE_PERMISSION_KEYS,
  LOCKED_ADMIN_PAGES,
  PERMISSION_MODULE_GROUPS,
  firstAccessibleRoute,
  togglePagePermission,
} from '../src/shared/auth/permissions.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(testDir, '..', '..');

function readRepoFile(relativePath) {
  return readFileSync(resolve(repoRoot, relativePath), 'utf8');
}

function extractBackendConfigurableKeys() {
  const source = readRepoFile('src/main/java/com/pluto/ndi/identity/domain/RolePermissionKey.java');
  const blockMatch = source.match(/CONFIGURABLE\s*=\s*Set\.of\(([\s\S]*?)\);/);
  assert.ok(blockMatch, 'RolePermissionKey.java must define CONFIGURABLE = Set.of(...)');
  const keys = [...blockMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 0, 'RolePermissionKey.java CONFIGURABLE set must not be empty');
  return [...new Set(keys)].sort();
}

function extractSidebarMenuRoutes() {
  const cockpitSource = readRepoFile('frontend/src/app/CockpitLink.tsx');
  const cockpitConstMap = new Map();
  for (const match of cockpitSource.matchAll(/export const (\w+)\s*=\s*'([^']+)';/g)) {
    cockpitConstMap.set(match[1], match[2]);
  }

  const navSource = readRepoFile('frontend/src/app/ModuleNavigation.tsx');
  const routes = new Set();

  for (const match of navSource.matchAll(/<NavLink\s+to="([^"]+)"/g)) {
    routes.add(match[1]);
  }
  for (const match of navSource.matchAll(/<CockpitLink\s+path="([^"]+)"/g)) {
    routes.add(match[1]);
  }
  for (const match of navSource.matchAll(/<CockpitLink\s+path=\{(\w+)\}/g)) {
    const resolved = cockpitConstMap.get(match[1]);
    assert.ok(resolved, `Unknown cockpit path constant in ModuleNavigation.tsx: ${match[1]}`);
    routes.add(resolved);
  }

  return routes;
}

test('前端可配置权限码集合与后端 RolePermissionKey.java 完全一致且无重复', () => {
  const uniqueFrontend = [...new Set(ALL_CONFIGURABLE_PERMISSION_KEYS)].sort();
  assert.equal(
    uniqueFrontend.length,
    ALL_CONFIGURABLE_PERMISSION_KEYS.length,
    'ALL_CONFIGURABLE_PERMISSION_KEYS must not contain duplicates',
  );
  const backendKeys = extractBackendConfigurableKeys();
  assert.deepEqual(uniqueFrontend, backendKeys);
});

test('侧边栏全部业务菜单路由均归属 PERMISSION_MODULE_GROUPS 或 LOCKED_ADMIN_PAGES（/account 除外）', () => {
  const configurableRoutes = PERMISSION_MODULE_GROUPS.flatMap((g) => g.items.map((i) => i.route));
  const lockedRoutes = LOCKED_ADMIN_PAGES.map((p) => p.route);

  assert.equal(new Set(configurableRoutes).size, configurableRoutes.length);
  assert.equal(new Set(lockedRoutes).size, lockedRoutes.length);
  assert.equal(configurableRoutes.length, 20);
  assert.equal(lockedRoutes.length, 13);
  assert.ok(lockedRoutes.includes('/admin/operation-logs'));
  assert.ok(lockedRoutes.includes('/admin/feedback'));

  const configurableSet = new Set(configurableRoutes);
  const lockedSet = new Set(lockedRoutes);
  for (const route of lockedSet) {
    assert.equal(
      configurableSet.has(route),
      false,
      `Route ${route} must not appear in both PERMISSION_MODULE_GROUPS and LOCKED_ADMIN_PAGES`,
    );
  }

  const sidebarRoutes = extractSidebarMenuRoutes();
  assert.ok(sidebarRoutes.has('/account'), 'Sidebar should include /account');

  const uncovered = [...sidebarRoutes]
    .filter((route) => route !== '/account')
    .filter((route) => !configurableSet.has(route) && !lockedSet.has(route));
  assert.deepEqual(uncovered, [], `Uncovered sidebar routes: ${uncovered.join(', ')}`);

  assert.ok(lockedSet.has('/admin/accounts/import'));
  // 消息页和账号导入分别从顶栏与台账进入。
  const nonSidebarRoutes = new Set(['/approvals', '/notifications', '/admin/accounts/import']);
  const missingFromSidebar = [...configurableSet, ...lockedSet].filter(
    (route) => !nonSidebarRoutes.has(route) && !sidebarRoutes.has(route),
  );
  assert.deepEqual(
    missingFromSidebar,
    [],
    `Configured routes missing from sidebar: ${missingFromSidebar.join(', ')}`,
  );
});

test('正式项目合并记录与异常计收治理权限分组、:view 联动与回退路由正确', () => {
  const formalGroup = PERMISSION_MODULE_GROUPS.find((g) => g.id === 'formal-projects');
  assert.ok(formalGroup);
  const mergesItem = formalGroup.items.find((i) => i.route === '/projects/merges');
  const governanceItem = formalGroup.items.find((i) => i.route === '/projects/governance');
  assert.ok(mergesItem);
  assert.ok(governanceItem);
  assert.deepEqual(mergesItem.actions, {
    view: 'projects.merges:view',
    edit: 'projects.merges:edit',
  });
  assert.deepEqual(governanceItem.actions, {
    view: 'projects.governance:view',
    edit: 'projects.governance:edit',
  });

  for (const item of [mergesItem, governanceItem]) {
    const viewKey = item.actions.view;
    const editKey = item.actions.edit;
    assert.ok(ALL_BUSINESS_VIEW_ROUTES.some((r) => r.key === viewKey && r.route === item.route));

    const deniedEdit = togglePagePermission(new Set(), item, 'edit', true);
    assert.equal(deniedEdit.has(editKey), false);

    const withView = togglePagePermission(new Set(), item, 'view', true);
    assert.equal(withView.has(viewKey), true);
    const withBoth = togglePagePermission(withView, item, 'edit', true);
    assert.equal(withBoth.has(editKey), true);
    const cleared = togglePagePermission(withBoth, item, 'view', false);
    assert.equal(cleared.has(viewKey), false);
    assert.equal(cleared.has(editKey), false);
  }

  assert.equal(firstAccessibleRoute(new Set(['projects.merges:view'])), '/projects/merges');
  assert.equal(firstAccessibleRoute(new Set(['projects.governance:view'])), '/projects/governance');
});

test('路由守卫消费新权限码且 /admin/reminder-recipients 使用统一 fallbackRoute', () => {
  const routesSource = readRepoFile('frontend/src/app/routes.tsx');
  assert.match(routesSource, /path="\/projects\/merges"[\s\S]*?can\('projects\.merges:view'\)/);
  assert.match(
    routesSource,
    /path="\/projects\/governance"[\s\S]*?can\('projects\.governance:view'\)/,
  );

  const adminRoutesSource = readRepoFile('frontend/src/app/adminRoutes.tsx');
  const reminderBlock = adminRoutesSource.match(/path="\/admin\/reminder-recipients"[\s\S]*?\/>/);
  assert.ok(reminderBlock);
  assert.equal(
    reminderBlock[0].includes('/workbench'),
    false,
    '/admin/reminder-recipients must not hardcode /workbench fallback',
  );
});

test('旧清单授权不再生成菜单或成为落点，设备与驾驶舱独立可达', () => {
  const snapshot = new Set(['capability.gewu:view']);
  assert.equal(firstAccessibleRoute(snapshot), '/account');
  snapshot.add('cockpit.gewu:view');
  assert.equal(firstAccessibleRoute(snapshot), '/external/gewu/');
  snapshot.add('capability.gewu_devices:view');
  assert.equal(firstAccessibleRoute(snapshot), '/capability/gewu-devices');
});
