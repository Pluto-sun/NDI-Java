import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from './support/unitBuild.mts';

const { outputFiles } = await build({
  entryPoints: ['src/features/admin/agentPromotionPermissions.ts'],
  bundle: true,
  format: 'esm',
  write: false,
});
const { selectAgentPromotionPermissions } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

test('shortcut adds exactly the four required permissions and preserves unrelated draft changes', () => {
  const current = new Set(['projects:view', 'approval.agent_review:approve']);
  const result = selectAgentPromotionPermissions(current);
  assert.deepEqual(
    [...result].sort(),
    [
      'projects:view',
      'approval.agent_review:approve',
      'capability.agents_development:view',
      'capability.agents_development:edit',
      'capability.agents_live:view',
      'capability.agents_live:create',
    ].sort(),
  );
  assert.deepEqual([...current], ['projects:view', 'approval.agent_review:approve']);
  assert.deepEqual(selectAgentPromotionPermissions(result), result);
});

test('partial selection is completed without granting delete, import, or live edit', () => {
  const current = new Set(['capability.agents_development:view', 'capability.agents_live:create']);
  assert.deepEqual(
    [...selectAgentPromotionPermissions(current)].sort(),
    [
      'capability.agents_development:view',
      'capability.agents_development:edit',
      'capability.agents_live:view',
      'capability.agents_live:create',
    ].sort(),
  );
});
