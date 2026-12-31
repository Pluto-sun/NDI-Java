import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CONFIGURABLE_PERMISSION_KEYS,
  LOCKED_ADMIN_PAGES,
  firstAccessibleRoute,
} from '../src/shared/auth/permissions.ts';
import { projectStageLabel, PROJECT_STAGE_TABS } from '../src/shared/projects/stageMeta.ts';
import { build } from './support/unitBuild.mts';
test('商机权限、阶段、查询、导出与拒绝响应', async () => {
  assert.equal(
    firstAccessibleRoute(new Set(['opportunities:view', 'production:view'])),
    '/opportunities',
  );
  assert.equal(firstAccessibleRoute(new Set(['projects:view', 'opportunities:view'])), '/projects');
  assert.equal(firstAccessibleRoute(new Set(['cockpit.projects:view'])), '/workbench');
  assert.deepEqual(
    ALL_CONFIGURABLE_PERMISSION_KEYS.filter((k) => k.startsWith('opportunities:')).sort(),
    [
      'opportunities:create',
      'opportunities:delete',
      'opportunities:edit',
      'opportunities:export',
      'opportunities:import',
      'opportunities:view',
    ],
  );
  assert.equal(ALL_CONFIGURABLE_PERMISSION_KEYS.filter((k) => k.startsWith('projects:')).length, 6);
  assert.equal(projectStageLabel('LEGACY_SIGNED'), '已签约（旧）');
  assert.equal(projectStageLabel('CONVERTED'), '已转签约');
  assert.equal(
    PROJECT_STAGE_TABS.some((s) => s.code === 'COLLECTION'),
    false,
  );

  const compiled = await build({
    entryPoints: ['src/shared/projects/api.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const { projectsApi } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
  );
  globalThis.sessionStorage = { getItem: () => null };
  const calls = [];
  globalThis.fetch = async (path, init) => {
    calls.push({ path, init });
    return Response.json({ code: 'OK', data: {} });
  };
  const filters = {
    industryProduct: '汽车版',
    stageMode: 'all',
    stages: ['TERMINATED', 'LEGACY_SIGNED'],
    coCreationBenchmark: 'false',
  };
  await projectsApi.list({ ...filters, page: 2 }, 50);
  const url = new URL(calls[0].path, 'http://localhost');
  assert.equal(url.pathname, '/api/v1/opportunities');
  assert.deepEqual(url.searchParams.getAll('stage'), filters.stages);
  for (const [key, value] of Object.entries({
    page: '2',
    size: '50',
    stageMode: 'all',
    industryProduct: '汽车版',
    coCreationBenchmark: 'false',
  }))
    assert.equal(url.searchParams.get(key), value);
  await projectsApi.exportProjects(filters, ['industryProduct'], 'csv');
  assert.equal(calls[1].path, '/api/v1/opportunities/exports');
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    ...filters,
    format: 'csv',
    fields: ['industryProduct'],
  });
  await projectsApi.localActors();
  assert.equal(calls[2].path, '/api/v1/projects/dev/actors');
  globalThis.fetch = async () =>
    Response.json({ code: 'FORBIDDEN', message: '无权限' }, { status: 403 });
  await assert.rejects(
    () => projectsApi.detail('example'),
    (err) => err.status === 403,
  );

  for (const action of ['initiate', 'approve'])
    assert.equal(
      ALL_CONFIGURABLE_PERMISSION_KEYS.includes('approval.formal_project:' + action),
      false,
    );
  assert.ok(LOCKED_ADMIN_PAGES.some((page) => page.route === '/admin/approval-policies'));
});
